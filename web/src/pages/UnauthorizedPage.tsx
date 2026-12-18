import shieldAccountOutline from '@iconify-icons/mdi/shield-account-outline'
import shieldLockOutline from '@iconify-icons/mdi/shield-lock-outline'
import { Icon } from '@iconify/react'
import { Fragment } from 'react'

import { authNavigationUrl, signOutAndReload, type AuthRequiredDetails } from '../authBoundary'
import type { AuthScheme } from '../api/types'
import { authSchemeLabel, normalizeAuthScheme } from '../authScheme'
import { navigate } from '../routes'
import { Button } from '../ui'

function headlineFor(status: number): string {
  return status === 403 ? '已认证，但不是 Dockrev 管理员' : '当前身份未获 Dockrev 授权'
}

function reasonLabel(input: { status: number; reason?: string; scheme: AuthScheme | null }): string {
  const { status, reason, scheme } = input
  switch (reason) {
    case 'identity_missing':
      if (scheme === 'oidc') return '没有有效的登录会话。'
      if (scheme === 'forward') return '入口代理没有传递身份头。'
      return '当前请求没有携带可识别的身份。'
    case 'authz_config_missing':
      return '没有配置允许的用户或组。'
    case 'authz_not_administrator':
      if (scheme === 'oidc') return '身份已由身份提供方确认，但不在允许名单内。'
      if (scheme === 'forward') return '入口代理已确认身份，但不在允许名单内。'
      return '身份已确认，但不在允许名单内。'
    default:
      return status === 403 ? '身份已确认，但不在允许名单内。' : '当前请求未通过 Dockrev 鉴权。'
  }
}

/// The facts a visitor needs to tell a configuration mistake from a wrong account. Empty ones are
/// dropped: a page of dashes hides the one line that matters.
function factsFor(auth: AuthRequiredDetails | null, scheme: AuthScheme | null): Array<[string, string]> {
  const facts: Array<[string, string]> = [['认证方案', authSchemeLabel(scheme)]]
  if (scheme === 'forward') {
    facts.push(['用户头', auth?.forwardHeaderName ?? 'X-Forwarded-User'])
    facts.push(['组头', auth?.groupHeaderName ?? 'Remote-Groups'])
  }
  if (scheme === 'oidc' && auth?.identityProviderIssuer) {
    facts.push(['身份提供方', auth.identityProviderIssuer])
  }
  if (auth?.allowedUserMasked) facts.push(['允许用户', auth.allowedUserMasked])
  if (auth?.allowedGroupMasked) facts.push(['允许组', auth.allowedGroupMasked])
  if (auth?.currentUser) facts.push(['当前用户', auth.currentUser])
  const groups = auth?.currentGroups ?? []
  if (groups.length > 0) facts.push(['当前组', groups.join(', ')])
  return facts
}

export function UnauthorizedPage(props: {
  status: number
  code: string
  details?: AuthRequiredDetails | null
}) {
  const auth = props.details ?? null
  const scheme = normalizeAuthScheme(auth?.scheme)
  const forbidden = props.status === 403
  // A confirmed identity that is not an administrator cannot fix itself by signing in again, and
  // the server sends the login URL with both conclusions, so only the missing-identity case offers
  // the action.
  const loginTarget = forbidden ? null : authNavigationUrl(auth?.loginUrl)
  // A confirmed identity that is not an administrator cannot be fixed by signing in again with
  // the same account, so the only way out is ending the session and starting over.
  const logoutTarget = forbidden ? (auth?.logoutUrl ?? null) : null
  // Ending Dockrev's session leaves the provider's own session intact, so the account switch has to
  // ask the provider for fresh credentials instead of letting it sign the same subject back in.
  const switchTarget = forbidden ? authNavigationUrl(auth?.loginUrl) : null
  const facts = factsFor(auth, scheme)

  return (
    // A blocked visitor has no console, so this screen owns the viewport: no shell, no navigation,
    // and the conclusion is the only thing on the page.
    <div className="authGate" data-conclusion={forbidden ? 'forbidden' : 'unauthorized'}>
      <main
        className="authGateCard"
        data-conclusion={forbidden ? 'forbidden' : 'unauthorized'}
        data-visual-evidence-surface="unauthorized"
      >
        <span className="authGateBadge" aria-hidden="true">
          <Icon
            icon={forbidden ? shieldAccountOutline : shieldLockOutline}
            className="authGateBadgeGlyph"
          />
        </span>

        <p className="authGateCode mono monoPrimary">
          {props.status} · {props.code}
        </p>
        <h1 className="authGateTitle">{headlineFor(props.status)}</h1>
        <p className="authGateReason">
          {reasonLabel({ status: props.status, reason: auth?.reason, scheme })}
        </p>

        <dl className="authGateFacts">
          {facts.map(([label, value]) => (
            <Fragment key={label}>
              <dt>{label}</dt>
              <dd className="mono monoPrimary">{value}</dd>
            </Fragment>
          ))}
        </dl>

        <div className="authGateFooter">
          <Button variant="ghost" onClick={() => navigate({ name: 'public-navigation' })}>
            返回导航页
          </Button>
          <Button variant="ghost" onClick={() => window.location.reload()}>
            重新加载
          </Button>
          {loginTarget ? (
            <Button variant="primary" onClick={() => window.location.assign(loginTarget)}>
              使用身份提供方登录
            </Button>
          ) : null}
          {logoutTarget ? (
            <Button
              variant="primary"
              onClick={() =>
                void signOutAndReload(logoutTarget, switchTarget ? `${switchTarget}?switch=1` : null)
              }
            >
              登出并更换账号
            </Button>
          ) : null}
        </div>
      </main>
    </div>
  )
}
