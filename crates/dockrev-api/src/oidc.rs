//! OpenID Connect login: discovery, authorization redirect, code exchange and ID token checking.
//!
//! Only the identity provider's answers are trusted here. Whether the resulting identity may use
//! Dockrev is decided in `authz`, never in this module.
//!
//! Verification is intentionally narrow: RS256 and ES256 signatures over the JWS, then `iss`,
//! `aud`, `exp`/`nbf` and `nonce`. Every other claim is carried as data.
//!
//! The ID token proves the subject; the claims the allowlist compares against (`preferred_username`,
//! `groups`) usually live on the userinfo endpoint, because scopes gate that document rather than
//! the token. Authelia in particular omits them from the token unless a per-client claims policy
//! adds them.

use std::collections::HashMap;
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant};

use anyhow::Context as _;
use base64::Engine as _;
use base64::engine::general_purpose::{STANDARD, URL_SAFE_NO_PAD};
use ring::digest;
use ring::rand::{SecureRandom as _, SystemRandom};
use ring::signature::{
    ECDSA_P256_SHA256_FIXED, RSA_PKCS1_2048_8192_SHA256, RsaPublicKeyComponents, UnparsedPublicKey,
};
use serde::Deserialize;
use serde_json::Value;
use tokio::sync::RwLock;

use crate::config::OidcConfig;

const DISCOVERY_TIMEOUT: Duration = Duration::from_secs(10);
/// How long a failed discovery is remembered. `/api/auth/login` is unauthenticated, so a broken
/// provider must not become one outbound request per attempt.
const DISCOVERY_RETRY_AFTER: Duration = Duration::from_secs(30);
const LOGIN_ATTEMPT_TTL: Duration = Duration::from_secs(10 * 60);
const MAX_LOGIN_ATTEMPTS: usize = 128;
const CLOCK_LEEWAY_SECONDS: i64 = 60;
/// Minimum gap between two signing-key fetches. A token with a bad signature refreshes the cache
/// once, and this bound keeps that from becoming an unauthenticated fetch amplifier.
const SIGNING_KEY_REFRESH_MIN_INTERVAL: Duration = Duration::from_secs(60);

/// The identity an ID token proved, before any allowlist decision.
pub struct LoginIdentity {
    pub subject: String,
    pub user: Option<String>,
    pub groups: Vec<String>,
    pub avatar_url: Option<String>,
}

struct PendingLogin {
    nonce: String,
    pkce_verifier: String,
    created_at: Instant,
}

#[derive(Deserialize)]
struct DiscoveryDocument {
    issuer: String,
    authorization_endpoint: String,
    token_endpoint: String,
    jwks_uri: String,
    /// Absent when the provider states every claim inside the ID token.
    #[serde(default)]
    userinfo_endpoint: Option<String>,
}

#[derive(Clone)]
enum SigningKey {
    Rsa { n: Vec<u8>, e: Vec<u8> },
    EcP256 { x: [u8; 32], y: [u8; 32] },
}

#[derive(Clone)]
struct Jwk {
    kid: Option<String>,
    alg: Option<String>,
    key: SigningKey,
}

#[derive(Deserialize)]
struct JwksDocument {
    keys: Vec<JwkDocument>,
}

#[derive(Deserialize)]
struct JwkDocument {
    kty: String,
    #[serde(default)]
    kid: Option<String>,
    #[serde(default)]
    alg: Option<String>,
    #[serde(default)]
    n: Option<String>,
    #[serde(default)]
    e: Option<String>,
    #[serde(default)]
    crv: Option<String>,
    #[serde(default)]
    x: Option<String>,
    #[serde(default)]
    y: Option<String>,
}

#[derive(Deserialize)]
struct TokenResponseBody {
    #[serde(default)]
    id_token: Option<String>,
    #[serde(default)]
    access_token: Option<String>,
    #[serde(default)]
    error: Option<String>,
    #[serde(default)]
    error_description: Option<String>,
}

pub struct OidcProvider {
    config: OidcConfig,
    http: reqwest::Client,
    discovery: RwLock<Option<Arc<DiscoveryDocument>>>,
    discovery_failed_at: Mutex<Option<Instant>>,
    signing_keys: RwLock<Option<Arc<Vec<Jwk>>>>,
    keys_fetched_at: Mutex<Option<Instant>>,
    attempts: Mutex<HashMap<String, PendingLogin>>,
}

impl OidcProvider {
    pub fn new(config: OidcConfig) -> anyhow::Result<Self> {
        let http = reqwest::ClientBuilder::new()
            // Following redirects during discovery would let a misconfigured issuer reach
            // internal hosts.
            .redirect(reqwest::redirect::Policy::none())
            .timeout(DISCOVERY_TIMEOUT)
            .build()
            .context("build the identity provider HTTP client")?;
        Ok(Self {
            config,
            http,
            discovery: RwLock::new(None),
            discovery_failed_at: Mutex::new(None),
            signing_keys: RwLock::new(None),
            keys_fetched_at: Mutex::new(None),
            attempts: Mutex::new(HashMap::new()),
        })
    }

    pub fn issuer(&self) -> &str {
        &self.config.issuer
    }

    /// Builds the authorization URL and remembers what the callback must prove.
    ///
    /// The state is returned as well so the caller can bind it to the browser: a callback captured
    /// from another browser must not be able to install that browser's identity here.
    ///
    /// `force_reauthentication` makes the provider ask for credentials again. Dockrev can only end
    /// its own session, so switching account has to come from the provider; without this hint it
    /// signs the same subject straight back in.
    pub async fn begin_login(
        &self,
        force_reauthentication: bool,
    ) -> anyhow::Result<(String, String)> {
        let document = self.discovery().await?;
        let state = random_token()?;
        let nonce = random_token()?;
        let pkce_verifier = random_token()?;
        let challenge = URL_SAFE_NO_PAD
            .encode(digest::digest(&digest::SHA256, pkce_verifier.as_bytes()).as_ref());
        let url = self.authorization_url(
            &document,
            &state,
            &nonce,
            &challenge,
            force_reauthentication,
        )?;
        self.remember_attempt(state.clone(), nonce, pkce_verifier)?;
        Ok((url, state))
    }

    fn authorization_url(
        &self,
        document: &DiscoveryDocument,
        state: &str,
        nonce: &str,
        challenge: &str,
        force_reauthentication: bool,
    ) -> anyhow::Result<String> {
        let mut scopes = vec!["openid", "profile", "email"];
        if self.config.request_groups_scope {
            scopes.push("groups");
        }

        let mut url = url::Url::parse(&document.authorization_endpoint)
            .context("authorization endpoint is not a URL")?;
        url.query_pairs_mut()
            .append_pair("response_type", "code")
            .append_pair("client_id", &self.config.client_id)
            .append_pair("redirect_uri", &self.config.redirect_url)
            .append_pair("scope", &scopes.join(" "))
            .append_pair("state", state)
            .append_pair("nonce", nonce)
            .append_pair("code_challenge", challenge)
            .append_pair("code_challenge_method", "S256");
        if force_reauthentication {
            url.query_pairs_mut()
                .append_pair("prompt", "login")
                .append_pair("max_age", "0");
        }

        Ok(url.to_string())
    }

    pub async fn complete_login(&self, code: &str, state: &str) -> anyhow::Result<LoginIdentity> {
        let pending = self.take_attempt(state)?;
        let document = self.discovery().await?;

        let form = [
            ("grant_type", "authorization_code"),
            ("code", code),
            ("redirect_uri", &self.config.redirect_url),
            ("code_verifier", &pending.pkce_verifier),
            ("client_id", &self.config.client_id),
        ];
        let authorization = basic_authorization(&self.config.client_id, &self.config.client_secret);
        let response = self
            .http
            .post(&document.token_endpoint)
            .header(reqwest::header::AUTHORIZATION, authorization)
            .header(reqwest::header::ACCEPT, "application/json")
            .form(&form)
            .send()
            .await
            .context("exchange the authorization code")?;
        let status = response.status();
        let body = response
            .text()
            .await
            .context("read the token endpoint response")?;
        if !status.is_success() {
            // An error body is not a token response, so decoding it strictly would replace the
            // rejection with a parse failure and hide the reason the provider gave.
            let reason = serde_json::from_str::<TokenResponseBody>(&body)
                .ok()
                .and_then(|parsed| parsed.error_description.or(parsed.error))
                .unwrap_or_else(|| status.to_string());
            anyhow::bail!("identity provider rejected the authorization code: {reason}");
        }
        let body: TokenResponseBody =
            serde_json::from_str(&body).context("decode the token endpoint response")?;
        let id_token = body
            .id_token
            .as_deref()
            .ok_or_else(|| anyhow::anyhow!("identity provider returned no ID token"))?;

        let claims = self.verify_id_token(id_token, &pending.nonce).await?;
        let userinfo = self.fetch_userinfo(&document, &body).await?;
        identity_from_claims(&claims, userinfo.as_ref(), &self.config)
    }

    /// Reads the claims the ID token does not carry.
    ///
    /// A provider that advertises no userinfo endpoint states its claims inside the token, so this
    /// returns `None` there. Once an endpoint is advertised, a failed call fails the login on
    /// purpose: the visitor would otherwise be installed without the identity the allowlist
    /// compares against, which reads as "authenticated but not an administrator" for everyone.
    async fn fetch_userinfo(
        &self,
        document: &DiscoveryDocument,
        token: &TokenResponseBody,
    ) -> anyhow::Result<Option<Value>> {
        let Some(endpoint) = document.userinfo_endpoint.as_deref() else {
            return Ok(None);
        };
        let access_token = token
            .access_token
            .as_deref()
            .ok_or_else(|| anyhow::anyhow!("identity provider returned no access token"))?;
        let response = self
            .http
            .get(endpoint)
            .header(
                reqwest::header::AUTHORIZATION,
                format!("Bearer {access_token}"),
            )
            .header(reqwest::header::ACCEPT, "application/json")
            .send()
            .await
            .context("read the userinfo endpoint")?;
        let status = response.status();
        let body = response
            .text()
            .await
            .context("read the userinfo response")?;
        if !status.is_success() {
            anyhow::bail!("identity provider rejected the userinfo request: {status}");
        }
        let claims: Value = serde_json::from_str(&body).context("decode the userinfo response")?;
        Ok(Some(claims))
    }

    async fn discovery(&self) -> anyhow::Result<Arc<DiscoveryDocument>> {
        if let Some(document) = self.discovery.read().await.as_ref() {
            return Ok(Arc::clone(document));
        }
        if let Some(failed_at) = self.failed_discovery_at()
            && failed_at.elapsed() < DISCOVERY_RETRY_AFTER
        {
            anyhow::bail!("identity provider discovery failed moments ago; retry shortly");
        }
        let document = match self.fetch_discovery().await {
            Ok(document) => {
                if let Ok(mut slot) = self.discovery_failed_at.lock() {
                    *slot = None;
                }
                document
            }
            Err(error) => {
                if let Ok(mut slot) = self.discovery_failed_at.lock() {
                    *slot = Some(Instant::now());
                }
                return Err(error);
            }
        };
        let mut guard = self.discovery.write().await;
        Ok(Arc::clone(guard.get_or_insert(Arc::new(document))))
    }

    fn failed_discovery_at(&self) -> Option<Instant> {
        self.discovery_failed_at.lock().ok().and_then(|at| *at)
    }

    async fn fetch_discovery(&self) -> anyhow::Result<DiscoveryDocument> {
        let issuer = self.config.issuer.trim_end_matches('/');
        let url = format!("{issuer}/.well-known/openid-configuration");
        let document: DiscoveryDocument = self
            .http
            .get(&url)
            .header(reqwest::header::ACCEPT, "application/json")
            .send()
            .await
            .with_context(|| format!("fetch {url}"))?
            .error_for_status()
            .with_context(|| format!("fetch {url}"))?
            .json()
            .await
            .with_context(|| format!("decode {url}"))?;
        if document.issuer.trim_end_matches('/') != issuer {
            anyhow::bail!(
                "identity provider reports issuer '{}' but '{}' is configured",
                document.issuer,
                self.config.issuer
            );
        }
        Ok(document)
    }

    async fn signing_keys(&self, refresh: bool) -> anyhow::Result<Arc<Vec<Jwk>>> {
        let cached = self.signing_keys.read().await.clone();
        if let Some(keys) = cached {
            // Refreshing is only worth a request once the cache has aged: callers use it to pick up
            // rotated material, and an unauthenticated caller must not turn that into one fetch
            // per request.
            let stale = self
                .keys_fetched_at
                .lock()
                .ok()
                .and_then(|fetched| *fetched)
                .is_none_or(|fetched| fetched.elapsed() >= SIGNING_KEY_REFRESH_MIN_INTERVAL);
            if !refresh || !stale {
                return Ok(keys);
            }
        }
        let document = self.discovery().await?;
        let published: JwksDocument = self
            .http
            .get(&document.jwks_uri)
            .header(reqwest::header::ACCEPT, "application/json")
            .send()
            .await
            .context("fetch identity provider signing keys")?
            .error_for_status()
            .context("fetch identity provider signing keys")?
            .json()
            .await
            .context("decode identity provider signing keys")?;
        let keys = Arc::new(
            published
                .keys
                .into_iter()
                .filter_map(Jwk::from_document)
                .collect::<Vec<_>>(),
        );
        if keys.is_empty() {
            anyhow::bail!("identity provider published no usable signing key");
        }
        let mut guard = self.signing_keys.write().await;
        *guard = Some(Arc::clone(&keys));
        if let Ok(mut fetched) = self.keys_fetched_at.lock() {
            *fetched = Some(Instant::now());
        }
        Ok(keys)
    }

    async fn verify_id_token(&self, token: &str, nonce: &str) -> anyhow::Result<Value> {
        let parts = JwsParts::parse(token)?;
        let algorithm = parts
            .header
            .get("alg")
            .and_then(Value::as_str)
            .ok_or_else(|| anyhow::anyhow!("ID token header has no algorithm"))?
            .to_string();
        if algorithm != "RS256" && algorithm != "ES256" {
            anyhow::bail!("unsupported ID token algorithm: {algorithm}");
        }
        let kid = parts.header.get("kid").and_then(Value::as_str);

        let mut keys = self.signing_keys(false).await?;
        let mut key = match select_key(&keys, kid, &algorithm) {
            Some(key) => key,
            None => {
                // The identity provider may have rotated its keys since the last fetch.
                keys = self.signing_keys(true).await?;
                select_key(&keys, kid, &algorithm).ok_or_else(|| {
                    anyhow::anyhow!("identity provider has no signing key for this ID token")
                })?
            }
        };
        if key
            .verify(parts.signing_input.as_bytes(), &parts.signature)
            .is_err()
        {
            // A provider may publish rotated material under a `kid` it already used, which shows up
            // as a signature failure rather than a missing key. Re-fetch once and retry.
            keys = self.signing_keys(true).await?;
            key = select_key(&keys, kid, &algorithm).ok_or_else(|| {
                anyhow::anyhow!("identity provider has no signing key for this ID token")
            })?;
            key.verify(parts.signing_input.as_bytes(), &parts.signature)?;
        }

        validate_claims(
            &parts.claims,
            self.config.issuer.trim_end_matches('/'),
            &self.config.client_id,
            nonce,
            time::OffsetDateTime::now_utc().unix_timestamp(),
        )?;
        Ok(parts.claims)
    }

    fn remember_attempt(
        &self,
        state: String,
        nonce: String,
        pkce_verifier: String,
    ) -> anyhow::Result<()> {
        let mut attempts = self
            .attempts
            .lock()
            .map_err(|_| anyhow::anyhow!("login attempt store is poisoned"))?;
        let now = Instant::now();
        attempts.retain(|_, attempt| now.duration_since(attempt.created_at) < LOGIN_ATTEMPT_TTL);
        // This route is unauthenticated, so a full store must not become a way to stop everyone
        // from signing in: make room by dropping the oldest attempt instead of refusing this one.
        while attempts.len() >= MAX_LOGIN_ATTEMPTS {
            let Some(oldest) = attempts
                .iter()
                .min_by_key(|(_, attempt)| attempt.created_at)
                .map(|(state, _)| state.clone())
            else {
                break;
            };
            attempts.remove(&oldest);
        }
        attempts.insert(
            state,
            PendingLogin {
                nonce,
                pkce_verifier,
                created_at: now,
            },
        );
        Ok(())
    }

    fn take_attempt(&self, state: &str) -> anyhow::Result<PendingLogin> {
        let mut attempts = self
            .attempts
            .lock()
            .map_err(|_| anyhow::anyhow!("login attempt store is poisoned"))?;
        let now = Instant::now();
        let attempt = attempts
            .remove(state)
            .ok_or_else(|| anyhow::anyhow!("login state is unknown or already used"))?;
        if now.duration_since(attempt.created_at) >= LOGIN_ATTEMPT_TTL {
            anyhow::bail!("login state expired");
        }
        Ok(attempt)
    }
}

impl Jwk {
    fn from_document(document: JwkDocument) -> Option<Self> {
        let key = match document.kty.as_str() {
            "RSA" => SigningKey::Rsa {
                n: decode_part(document.n.as_deref()?)?,
                e: decode_part(document.e.as_deref()?)?,
            },
            "EC" if document.crv.as_deref() == Some("P-256") => {
                let x = decode_fixed::<32>(document.x.as_deref()?)?;
                let y = decode_fixed::<32>(document.y.as_deref()?)?;
                SigningKey::EcP256 { x, y }
            }
            _ => return None,
        };
        Some(Self {
            kid: document.kid,
            alg: document.alg,
            key,
        })
    }

    fn verify(&self, signing_input: &[u8], signature: &[u8]) -> anyhow::Result<()> {
        match &self.key {
            SigningKey::Rsa { n, e } => RsaPublicKeyComponents { n, e }
                .verify(&RSA_PKCS1_2048_8192_SHA256, signing_input, signature)
                .map_err(|_| anyhow::anyhow!("ID token signature does not match")),
            SigningKey::EcP256 { x, y } => {
                let mut point = Vec::with_capacity(65);
                point.push(4);
                point.extend_from_slice(x);
                point.extend_from_slice(y);
                UnparsedPublicKey::new(&ECDSA_P256_SHA256_FIXED, &point)
                    .verify(signing_input, signature)
                    .map_err(|_| anyhow::anyhow!("ID token signature does not match"))
            }
        }
    }
}

struct JwsParts {
    header: Value,
    claims: Value,
    signing_input: String,
    signature: Vec<u8>,
}

impl JwsParts {
    fn parse(token: &str) -> anyhow::Result<Self> {
        let segments: Vec<&str> = token.split('.').collect();
        let [header, claims, signature] = segments.as_slice() else {
            anyhow::bail!("ID token is not a three-part JWS");
        };
        Ok(Self {
            header: serde_json::from_slice(
                &decode_part(header)
                    .ok_or_else(|| anyhow::anyhow!("ID token header is not base64url"))?,
            )
            .context("ID token header is not JSON")?,
            claims: serde_json::from_slice(
                &decode_part(claims)
                    .ok_or_else(|| anyhow::anyhow!("ID token payload is not base64url"))?,
            )
            .context("ID token payload is not JSON")?,
            signing_input: format!("{header}.{claims}"),
            signature: decode_part(signature)
                .ok_or_else(|| anyhow::anyhow!("ID token signature is not base64url"))?,
        })
    }
}

/// The `Authorization: Basic` value for the token endpoint.
///
/// RFC 7617 carries the client credentials in standard Base64 (RFC 4648 section 4, the `+`/`/`
/// alphabet with padding). The token form only repeats the client id, so this header is the only
/// place a token endpoint learns the secret.
fn basic_authorization(client_id: &str, client_secret: &str) -> String {
    let credentials = format!(
        "{}:{}",
        url::form_urlencoded::byte_serialize(client_id.as_bytes()).collect::<String>(),
        url::form_urlencoded::byte_serialize(client_secret.as_bytes()).collect::<String>(),
    );
    format!("Basic {}", STANDARD.encode(credentials.as_bytes()))
}

fn select_key(keys: &[Jwk], kid: Option<&str>, algorithm: &str) -> Option<Jwk> {
    let matches_algorithm = |key: &Jwk| match (key.alg.as_deref(), algorithm) {
        (Some(published), expected) => published == expected,
        (None, "RS256") => matches!(key.key, SigningKey::Rsa { .. }),
        (None, "ES256") => matches!(key.key, SigningKey::EcP256 { .. }),
        (None, _) => false,
    };
    let candidates = keys.iter().filter(|key| matches_algorithm(key));
    let mut fallback = None;
    for key in candidates {
        match (kid, key.kid.as_deref()) {
            (Some(expected), Some(published)) if expected == published => return Some(key.clone()),
            (Some(_), _) => {}
            (None, _) => {
                if fallback.is_none() {
                    fallback = Some(key.clone());
                }
            }
        }
    }
    fallback
}

fn validate_claims(
    claims: &Value,
    issuer: &str,
    client_id: &str,
    nonce: &str,
    now: i64,
) -> anyhow::Result<()> {
    let claimed_issuer = claims
        .get("iss")
        .and_then(Value::as_str)
        .ok_or_else(|| anyhow::anyhow!("ID token has no issuer"))?;
    if claimed_issuer.trim_end_matches('/') != issuer {
        anyhow::bail!("ID token issuer does not match the configured issuer");
    }

    let audience_matches = match claims.get("aud") {
        Some(Value::String(audience)) => audience == client_id,
        Some(Value::Array(audiences)) => audiences
            .iter()
            .any(|audience| audience.as_str() == Some(client_id)),
        _ => false,
    };
    if !audience_matches {
        anyhow::bail!("ID token audience does not include this client");
    }

    let expires_at = claims
        .get("exp")
        .and_then(Value::as_i64)
        .ok_or_else(|| anyhow::anyhow!("ID token has no expiry"))?;
    if now >= expires_at {
        anyhow::bail!("ID token has expired");
    }
    if let Some(not_before) = claims.get("nbf").and_then(Value::as_i64)
        && now + CLOCK_LEEWAY_SECONDS < not_before
    {
        anyhow::bail!("ID token is not valid yet");
    }

    let claimed_nonce = claims
        .get("nonce")
        .and_then(Value::as_str)
        .ok_or_else(|| anyhow::anyhow!("ID token has no nonce"))?;
    if claimed_nonce != nonce {
        anyhow::bail!("ID token nonce does not match this login");
    }
    Ok(())
}

/// Assembles the identity from the verified ID token and the userinfo document.
///
/// The token is authoritative for the subject; userinfo may only fill what the token left out.
/// OIDC requires both documents to describe the same subject, so a disagreement is rejected
/// instead of resolved: a token issued for another client must not be able to install an identity.
fn identity_from_claims(
    id_token: &Value,
    userinfo: Option<&Value>,
    config: &OidcConfig,
) -> anyhow::Result<LoginIdentity> {
    let subject = string_claim(id_token, "sub")
        .ok_or_else(|| anyhow::anyhow!("identity provider returned no subject"))?;
    if let Some(reported) = userinfo.and_then(|claims| string_claim(claims, "sub"))
        && reported != subject
    {
        anyhow::bail!("userinfo subject {reported} does not match the ID token subject {subject}");
    }
    let claim = |name: &str| {
        string_claim(id_token, name)
            .or_else(|| userinfo.and_then(|claims| string_claim(claims, name)))
    };
    let groups = {
        let from_token = string_list_claim(id_token, &config.groups_claim);
        if from_token.is_empty() {
            userinfo
                .map(|claims| string_list_claim(claims, &config.groups_claim))
                .unwrap_or_default()
        } else {
            from_token
        }
    };
    Ok(LoginIdentity {
        subject,
        user: claim(&config.user_claim),
        groups,
        avatar_url: claim("picture"),
    })
}

fn string_claim(claims: &Value, name: &str) -> Option<String> {
    claims
        .get(name)
        .and_then(Value::as_str)
        .map(str::trim)
        .filter(|value| !value.is_empty())
        .map(ToString::to_string)
}

fn string_list_claim(claims: &Value, name: &str) -> Vec<String> {
    match claims.get(name) {
        Some(Value::Array(items)) => items
            .iter()
            .filter_map(Value::as_str)
            .map(str::trim)
            .filter(|item| !item.is_empty())
            .map(ToString::to_string)
            .collect(),
        Some(Value::String(item)) => item
            .split(',')
            .map(str::trim)
            .filter(|item| !item.is_empty())
            .map(ToString::to_string)
            .collect(),
        _ => Vec::new(),
    }
}

fn random_token() -> anyhow::Result<String> {
    let mut bytes = [0u8; 32];
    SystemRandom::new()
        .fill(&mut bytes)
        .map_err(|_| anyhow::anyhow!("system random source is unavailable"))?;
    Ok(URL_SAFE_NO_PAD.encode(bytes))
}

fn decode_part(raw: &str) -> Option<Vec<u8>> {
    URL_SAFE_NO_PAD
        .decode(raw)
        .ok()
        .or_else(|| base64::engine::general_purpose::URL_SAFE.decode(raw).ok())
}

fn decode_fixed<const N: usize>(raw: &str) -> Option<[u8; N]> {
    let bytes = decode_part(raw)?;
    bytes.try_into().ok()
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    fn test_provider() -> OidcProvider {
        OidcProvider::new(OidcConfig {
            issuer: "https://idp.test".to_string(),
            client_id: "dockrev".to_string(),
            client_secret: "secret".to_string(),
            redirect_url: "https://dockrev.test/api/auth/callback".to_string(),
            user_claim: "preferred_username".to_string(),
            groups_claim: "groups".to_string(),
            request_groups_scope: true,
        })
        .expect("test provider")
    }

    fn test_document() -> DiscoveryDocument {
        DiscoveryDocument {
            issuer: "https://idp.test".to_string(),
            authorization_endpoint: "https://idp.test/authorize".to_string(),
            token_endpoint: "https://idp.test/token".to_string(),
            jwks_uri: "https://idp.test/keys".to_string(),
            userinfo_endpoint: Some("https://idp.test/userinfo".to_string()),
        }
    }

    #[test]
    fn userinfo_supplies_the_claims_the_id_token_omits() {
        let provider = test_provider();
        // Authelia answers exactly this: the token proves the subject and nothing else.
        let id_token = json!({ "iss": "https://idp.test", "sub": "user-1", "aud": "dockrev" });
        let userinfo = json!({
            "sub": "user-1",
            "preferred_username": "ivan",
            "groups": ["admin", "dev"],
            "picture": "https://idp.test/a.png"
        });

        let identity = identity_from_claims(&id_token, Some(&userinfo), &provider.config).unwrap();

        assert_eq!(identity.subject, "user-1");
        assert_eq!(identity.user.as_deref(), Some("ivan"));
        assert_eq!(identity.groups, ["admin".to_string(), "dev".to_string()]);
        assert_eq!(
            identity.avatar_url.as_deref(),
            Some("https://idp.test/a.png")
        );
    }

    #[test]
    fn the_id_token_keeps_the_claims_it_already_carries() {
        let provider = test_provider();
        let id_token = json!({
            "sub": "user-1",
            "preferred_username": "from-token",
            "groups": ["from-token"]
        });
        let userinfo = json!({
            "sub": "user-1",
            "preferred_username": "from-userinfo",
            "groups": ["from-userinfo"]
        });

        let identity = identity_from_claims(&id_token, Some(&userinfo), &provider.config).unwrap();

        assert_eq!(identity.user.as_deref(), Some("from-token"));
        assert_eq!(identity.groups, ["from-token".to_string()]);
    }

    #[test]
    fn a_userinfo_subject_that_disagrees_is_rejected() {
        let provider = test_provider();
        let id_token = json!({ "sub": "user-1" });
        let userinfo = json!({ "sub": "someone-else", "preferred_username": "ivan" });

        let error = identity_from_claims(&id_token, Some(&userinfo), &provider.config)
            .err()
            .expect("a mismatched subject is rejected");

        assert!(error.to_string().contains("does not match"), "{error}");
    }

    #[test]
    fn an_identity_without_a_subject_is_rejected() {
        let provider = test_provider();
        let claims = json!({ "preferred_username": "ivan" });

        let error = identity_from_claims(&claims, None, &provider.config)
            .err()
            .expect("an identity without a subject is rejected");

        assert!(error.to_string().contains("no subject"), "{error}");
    }

    #[test]
    fn the_authorization_url_forces_reauthentication_only_when_asked() {
        let provider = test_provider();
        let document = test_document();
        let pairs = |force: bool| {
            let raw = provider
                .authorization_url(&document, "state-1", "nonce-1", "challenge-1", force)
                .unwrap();
            url::Url::parse(&raw)
                .unwrap()
                .query_pairs()
                .into_owned()
                .collect::<HashMap<String, String>>()
        };

        let plain = pairs(false);
        assert_eq!(plain["state"], "state-1");
        assert_eq!(plain["nonce"], "nonce-1");
        assert_eq!(plain["code_challenge"], "challenge-1");
        assert_eq!(plain["code_challenge_method"], "S256");
        assert_eq!(plain["scope"], "openid profile email groups");
        assert!(!plain.contains_key("prompt"));
        assert!(!plain.contains_key("max_age"));

        let forced = pairs(true);
        assert_eq!(forced["prompt"], "login");
        assert_eq!(forced["max_age"], "0");
    }

    /// Deterministic RS256 vector: the RSA modulus of a throwaway 2048-bit key, and a JWT it signed.
    const TEST_MODULUS_B64: &str = "pH6fsYQ4h1mObt_Sjkh8-jJYHHg4d9DKb7XlC-eoD2Rfvx39sVHZe2BSBu-T3MopgpiCYgx81DtH0t7Ria3ZJs05gs5WCoSf6ACWAnngrIAMXxnS2qo1qjAk7mqm5xyogvVUrZGjXeNyKrJaig18b93QSsRQKmhsFGDIbOAptc_TTM4UYrFmrPXauOq7USDgSXhbKKIZUzo7xozASKta8UBs62st7FlLaLiW6c2iSXqvFAjuaLItK3hYGeOR6WDWZ9GZLFShUShsR0DIQ5jYpdqzfKsUnDkHTgPGB8tlVEDDXWoF1q3szKgClAdQhauECke27BOoBLxbVaUJzC-AEQ";
    const TEST_TOKEN: &str = "eyJhbGciOiJSUzI1NiIsImtpZCI6InRlc3Qta2V5IiwidHlwIjoiSldUIn0.eyJpc3MiOiJodHRwczovL2lkcC50ZXN0Iiwic3ViIjoidXNlci0xIiwiYXVkIjpbImRvY2tyZXYiLCJvdGhlciJdLCJleHAiOjQxMDI0NDQ4MDAsImlhdCI6MTcwMDAwMDAwMCwibm9uY2UiOiJub25jZS12YWx1ZSIsInByZWZlcnJlZF91c2VybmFtZSI6ImFsaWNlIiwiZ3JvdXBzIjpbIm9wcyIsInFhIl0sInBpY3R1cmUiOiJodHRwczovL2lkcC50ZXN0L2EucG5nIn0.enKR4-FlFQthagelICWv4ygzBZfly0C4xADVhRN1FdWrEsuhJqE92yyl0Us9_sjfSS02kwIKvdOwcGPI31eFhts1DBc5EjsjinGkTE4aAgDTACPBX5Fr4jMR08XJH5yViWVv27fYXArRZaiZaBkSzKt-enSD6r1cA7sP9yQPjvIjAb-74Z8p8Gaz73UA-_6VfsxhXUnYFAKXWtIx-SDDNNYAfEMOHtEIBavXtOfC7G44tE739evQ4kGxU0kd6GJNtDBLz4KtLGeOaIQwdE2gw5Uwvd3x-wtTezE98aJRKnzULthkCsq-uPxUyNUtiU_x983FDlCDQ_mr53QwTSDT3A";

    fn test_key() -> Jwk {
        Jwk {
            kid: Some("test-key".to_string()),
            alg: Some("RS256".to_string()),
            key: SigningKey::Rsa {
                n: decode_part(TEST_MODULUS_B64).unwrap(),
                e: vec![1, 0, 1],
            },
        }
    }

    #[test]
    fn verifies_a_genuine_rs256_signature() {
        let parts = JwsParts::parse(TEST_TOKEN).unwrap();
        test_key()
            .verify(parts.signing_input.as_bytes(), &parts.signature)
            .unwrap();
    }

    #[test]
    fn rejects_a_tampered_payload() {
        let parts = JwsParts::parse(TEST_TOKEN).unwrap();
        let mut segments: Vec<&str> = TEST_TOKEN.split('.').collect();
        let forged = URL_SAFE_NO_PAD
            .encode(json!({ "iss": "https://idp.test", "sub": "admin" }).to_string());
        segments[1] = &forged;
        let forged_input = format!("{}.{}", segments[0], segments[1]);
        assert!(
            test_key()
                .verify(forged_input.as_bytes(), &parts.signature)
                .is_err()
        );
    }

    #[test]
    fn rejects_a_signature_from_another_key() {
        let parts = JwsParts::parse(TEST_TOKEN).unwrap();
        let other = Jwk {
            kid: Some("other".to_string()),
            alg: Some("RS256".to_string()),
            key: SigningKey::Rsa {
                n: vec![0xC7; 256],
                e: vec![1, 0, 1],
            },
        };
        assert!(
            other
                .verify(parts.signing_input.as_bytes(), &parts.signature)
                .is_err()
        );
    }

    #[test]
    fn selects_the_key_by_id_and_falls_back_to_the_only_candidate() {
        let key = test_key();
        assert!(select_key(std::slice::from_ref(&key), Some("test-key"), "RS256").is_some());
        assert!(select_key(std::slice::from_ref(&key), Some("missing"), "RS256").is_none());
        assert!(select_key(std::slice::from_ref(&key), None, "RS256").is_some());
        assert!(select_key(std::slice::from_ref(&key), None, "ES256").is_none());
    }

    #[test]
    fn accepts_matching_claims() {
        let claims = json!({
            "iss": "https://idp.test/",
            "aud": ["dockrev", "other"],
            "exp": 4102444800_i64,
            "nonce": "nonce-value",
        });
        validate_claims(
            &claims,
            "https://idp.test",
            "dockrev",
            "nonce-value",
            1_700_000_000,
        )
        .unwrap();
    }

    #[test]
    fn rejects_wrong_audience_nonce_or_expiry() {
        let base = |patch: Value| {
            let mut claims = json!({
                "iss": "https://idp.test",
                "aud": "dockrev",
                "exp": 4_102_444_800_i64,
                "nonce": "nonce-value",
            });
            for (key, value) in patch.as_object().unwrap() {
                claims[key] = value.clone();
            }
            claims
        };

        let now = 1_700_000_000;
        assert!(
            validate_claims(
                &base(json!({})),
                "https://idp.test",
                "dockrev",
                "nonce-value",
                now
            )
            .is_ok()
        );
        assert!(
            validate_claims(
                &base(json!({"aud": "someone-else"})),
                "https://idp.test",
                "dockrev",
                "nonce-value",
                now
            )
            .is_err()
        );
        assert!(
            validate_claims(
                &base(json!({"nonce": "other"})),
                "https://idp.test",
                "dockrev",
                "nonce-value",
                now
            )
            .is_err()
        );
        assert!(
            validate_claims(
                &base(json!({"iss": "https://evil.test"})),
                "https://idp.test",
                "dockrev",
                "nonce-value",
                now
            )
            .is_err()
        );
        assert!(
            validate_claims(
                &base(json!({"exp": now})),
                "https://idp.test",
                "dockrev",
                "nonce-value",
                now
            )
            .is_err()
        );
        assert!(
            validate_claims(
                &base(json!({"exp": now + 30})),
                "https://idp.test",
                "dockrev",
                "nonce-value",
                now
            )
            .is_ok()
        );
    }

    #[test]
    fn pending_login_state_is_single_use() {
        let provider = OidcProvider::new(OidcConfig {
            issuer: "https://idp.test".to_string(),
            client_id: "dockrev".to_string(),
            client_secret: "secret".to_string(),
            redirect_url: "https://dockrev.test/api/auth/callback".to_string(),
            user_claim: "preferred_username".to_string(),
            groups_claim: "groups".to_string(),
            request_groups_scope: false,
        })
        .unwrap();

        provider
            .remember_attempt(
                "state".to_string(),
                "nonce".to_string(),
                "verifier".to_string(),
            )
            .unwrap();
        assert!(provider.take_attempt("state").is_ok());
        assert!(provider.take_attempt("state").is_err());
        assert!(provider.take_attempt("never-issued").is_err());
    }

    #[test]
    fn group_claims_accept_a_single_comma_separated_string() {
        assert_eq!(
            string_list_claim(&json!({"groups": "ops, qa"}), "groups"),
            vec!["ops".to_string(), "qa".to_string()]
        );
        assert!(string_list_claim(&json!({"groups": 42}), "groups").is_empty());
        assert!(string_list_claim(&json!({}), "groups").is_empty());
    }

    #[test]
    fn basic_authorization_uses_standard_base64_with_padding() {
        let header = basic_authorization("dockrev", "secret");
        let encoded = header.strip_prefix("Basic ").expect("basic scheme");
        // Fourteen credential bytes encode to twenty characters including the padding the standard
        // alphabet requires. base64url omits it, and a strict token endpoint rejects that.
        assert_eq!(encoded.len() % 4, 0);
        let decoded = STANDARD.decode(encoded).expect("standard base64");
        assert_eq!(decoded, b"dockrev:secret");
    }
}
