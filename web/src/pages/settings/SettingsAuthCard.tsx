import { useState } from 'react'
import type { SettingsResponse } from '../../api'
import { signOutAndReload } from '../../authBoundary'
import type { SettingsSection } from '../../routes'
import {
  authSchemeCardDescription,
  authSchemeCardTitle,
  authSchemeLabel,
  normalizeAuthScheme,
} from '../../authScheme'
import { Button } from '../../ui'

function envNoteFor(scheme: ReturnType<typeof normalizeAuthScheme>): string {
  switch (scheme) {
    case 'forward':
      return '`DOCKREV_AUTH_MODE=forward` / `DOCKREV_AUTH_FORWARD_HEADER_NAME` / `DOCKREV_AUTH_GROUP_HEADER_NAME` / `DOCKREV_AUTH_ALLOWED_USER` / `DOCKREV_AUTH_ALLOWED_GROUP` / `DOCKREV_AUTH_ALLOW_ANONYMOUS_IN_DEV`，修改后需重启服务生效。'
    case 'oidc':
      return '`DOCKREV_AUTH_MODE=oidc` / `DOCKREV_AUTH_OIDC_ISSUER` / `DOCKREV_AUTH_OIDC_CLIENT_ID` / `DOCKREV_AUTH_OIDC_CLIENT_SECRET` / `DOCKREV_AUTH_OIDC_REDIRECT_URL` / `DOCKREV_AUTH_ALLOWED_USER` / `DOCKREV_AUTH_ALLOWED_GROUP`，修改后需重启服务生效。'
    case 'public':
      return '`DOCKREV_AUTH_MODE=public`（公开模式不读取任何身份来源），修改后需重启服务生效。'
    default:
      return '`DOCKREV_AUTH_MODE`（取 `forward`、`oidc` 或 `public`），修改后需重启服务生效。'
  }
}

export function SettingsAuthCard(props: { auth: SettingsResponse['auth']; section?: SettingsSection }) {
  const { auth, section } = props
  const scheme = normalizeAuthScheme(auth.scheme)
  const isForward = scheme === 'forward'
  const isOidc = scheme === 'oidc'
  const isPublic = scheme === 'public'
  const [signingOut, setSigningOut] = useState(false)

  const signOut = async () => {
    if (!auth.logoutUrl || signingOut) return
    setSigningOut(true)
    await signOutAndReload(auth.logoutUrl)
  }

  return (
    <div className="card settingsSectionCard" data-settings-section="account" data-mobile-active={section === 'account' || undefined}>
      <div className="title">{authSchemeCardTitle(scheme)}</div>
      <div className="muted">{authSchemeCardDescription(scheme)}</div>
      <div className="kv">
        <div className="kvRow"><div className="label">认证方案</div><div className="mono">{authSchemeLabel(scheme)}</div></div>
        {isForward ? (
          <div className="kvRow"><div className="label">用户头</div><div className="mono">{auth.forwardHeaderName}</div></div>
        ) : null}
        {isForward ? (
          <div className="kvRow"><div className="label">组头</div><div className="mono">{auth.groupHeaderName}</div></div>
        ) : null}
        {isOidc ? (
          <div className="kvRow"><div className="label">身份提供方</div><div className="mono">{auth.identityProviderIssuer || '-'}</div></div>
        ) : null}
        {isOidc ? (
          <div className="kvRow">
            <div className="label">登录会话</div>
            <div className="mono">
              {auth.logoutUrl ? (
                <Button variant="ghost" loading={signingOut} onClick={() => void signOut()}>登出</Button>
              ) : (
                '-'
              )}
            </div>
          </div>
        ) : null}
        <div className="kvRow"><div className="label">鉴权模式</div><div className="mono">{auth.authorizationMode}</div></div>
        {isPublic ? null : (
          <div className="kvRow"><div className="label">允许用户</div><div className="mono">{auth.allowedUserMasked || '-'}</div></div>
        )}
        {isPublic ? null : (
          <div className="kvRow"><div className="label">允许组</div><div className="mono">{auth.allowedGroupMasked || '-'}</div></div>
        )}
        {isPublic ? null : (
          <div className="kvRow"><div className="label">当前用户</div><div className="mono">{auth.currentUser || '-'}</div></div>
        )}
        {isPublic ? null : (
          <div className="kvRow"><div className="label">当前组</div><div className="mono">{auth.currentGroups.length ? auth.currentGroups.join(', ') : '-'}</div></div>
        )}
        <div className="kvRow"><div className="label">命中方式</div><div className="mono">{auth.matchedBy || '-'}</div></div>
        {isForward ? (
          <div className="kvRow"><div className="label">允许匿名（开发环境）</div><div className="muted">{auth.allowAnonymousInDev ? 'on' : 'off'}</div></div>
        ) : null}
        <div className="muted" style={{ marginTop: 6 }}>
          该区域由启动配置控制：{envNoteFor(scheme)}
        </div>
      </div>
    </div>
  )
}
