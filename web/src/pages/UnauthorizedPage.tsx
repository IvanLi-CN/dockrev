import { authNavigationUrl, signOutAndReload, type AuthRequiredDetails } from '../authBoundary'
import type { AuthScheme } from '../api/types'
import { authSchemeLabel, normalizeAuthScheme } from '../authScheme'
import { Button } from '../ui'

function headlineFor(status: number): string {
  return status === 403 ? '已认证，但不是 Dockrev 管理员' : '当前身份未获 Dockrev 授权'
}

function eyebrowFor(status: number): string {
  return status === 403 ? 'Forbidden' : 'Unauthorized'
}

function subtitleFor(scheme: AuthScheme | null): string {
  switch (scheme) {
    case 'oidc':
      return '认证由身份提供方完成，Dockrev 只根据登录会话中的用户/组做项目侧鉴权。'
    case 'forward':
      return '认证由入口代理完成，Dockrev 只根据 Forward Auth 提供的用户/组做项目侧鉴权。'
    case 'public':
      return '该实例声明为公开模式，不应出现授权阻断；请检查入口代理是否注入了错误的身份结论。'
    default:
      return 'Dockrev 不自行认证身份，只根据当前请求携带的身份做项目侧鉴权。'
  }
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

function joinOrDash(values?: string[] | null): string {
  if (!values || values.length === 0) return '-'
  return values.join(', ')
}

export function UnauthorizedPage(props: {
  status: number
  code: string
  details?: AuthRequiredDetails | null
}) {
  const auth = props.details ?? null
  const scheme = normalizeAuthScheme(auth?.scheme)
  // A confirmed identity that is not an administrator cannot fix itself by signing in again, and
  // the server sends the login URL with both conclusions, so only the missing-identity case offers
  // the action.
  const loginTarget = props.status === 403 ? null : authNavigationUrl(auth?.loginUrl)
  // A confirmed identity that is not an administrator cannot be fixed by signing in again with
  // the same account, so the only way out is ending the session and starting over.
  const logoutTarget = props.status === 403 ? (auth?.logoutUrl ?? null) : null
  // Ending Dockrev's session leaves the provider's own session intact, so the account switch has to
  // ask the provider for fresh credentials instead of letting it sign the same subject back in.
  const switchTarget = props.status === 403 ? authNavigationUrl(auth?.loginUrl) : null

  return (
    <div className="deployWelcomeRoot">
      <main className="deployWelcomeMain">
        <section className="deployWelcomePanel deployWelcomeSummaryPanel is-fail">
          <div className="deployWelcomeSummaryHead">
            <div>
              <p className="deployWelcomeEyebrow">{eyebrowFor(props.status)}</p>
              <h1 className="deployWelcomeTitle">{headlineFor(props.status)}</h1>
              <p className="deployWelcomeSubtitle">{subtitleFor(scheme)}</p>
            </div>
            <div className="deployWelcomeOverall is-fail">
              <span className="deployWelcomeOverallLabel">结论</span>
              <strong>{props.status}</strong>
              <span className="deployWelcomeOverallSummary">
                {reasonLabel({ status: props.status, reason: auth?.reason, scheme })}
              </span>
            </div>
          </div>

          <div className="kv" style={{ marginTop: 16 }}>
            <div className="kvRow">
              <div className="label">认证方案</div>
              <div className="mono">{authSchemeLabel(scheme)}</div>
            </div>
            {scheme === 'forward' ? (
              <div className="kvRow">
                <div className="label">用户头</div>
                <div className="mono">{auth?.forwardHeaderName ?? 'X-Forwarded-User'}</div>
              </div>
            ) : null}
            {scheme === 'forward' ? (
              <div className="kvRow">
                <div className="label">组头</div>
                <div className="mono">{auth?.groupHeaderName ?? 'Remote-Groups'}</div>
              </div>
            ) : null}
            {scheme === 'oidc' && auth?.identityProviderIssuer ? (
              <div className="kvRow">
                <div className="label">身份提供方</div>
                <div className="mono">{auth.identityProviderIssuer}</div>
              </div>
            ) : null}
            <div className="kvRow">
              <div className="label">允许用户</div>
              <div className="mono">{auth?.allowedUserMasked ?? '-'}</div>
            </div>
            <div className="kvRow">
              <div className="label">允许组</div>
              <div className="mono">{auth?.allowedGroupMasked ?? '-'}</div>
            </div>
            <div className="kvRow">
              <div className="label">当前用户</div>
              <div className="mono">{auth?.currentUser ?? '-'}</div>
            </div>
            <div className="kvRow">
              <div className="label">当前组</div>
              <div className="mono">{joinOrDash(auth?.currentGroups)}</div>
            </div>
          </div>

          <div className="deployWelcomeActions" style={{ marginTop: 18 }}>
            {loginTarget ? (
              <Button variant="primary" onClick={() => window.location.assign(loginTarget)}>
                使用身份提供方登录
              </Button>
            ) : null}
            {logoutTarget ? (
              <Button
                variant="primary"
                onClick={() =>
                  void signOutAndReload(
                    logoutTarget,
                    switchTarget ? `${switchTarget}?switch=1` : null,
                  )
                }
              >
                登出并更换账号
              </Button>
            ) : null}
            <Button variant="ghost" onClick={() => window.location.reload()}>
              重新加载
            </Button>
          </div>
        </section>
      </main>
    </div>
  )
}
