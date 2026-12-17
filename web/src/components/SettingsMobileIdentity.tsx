import { useState } from 'react'
import { ShieldCheck, UserRound } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar'
import type { SettingsResponse } from '../api'
import { signOutAndReload } from '../authBoundary'
import { buildTopbarAuthIdentityFromSettings } from '../topbarAuthIdentity'
import { Button } from '../ui'

export function SettingsMobileIdentity(props: { auth: SettingsResponse['auth'] }) {
  const authIdentity = buildTopbarAuthIdentityFromSettings(props.auth)
  const displayName = authIdentity.currentUser === '-' ? authIdentity.triggerLabel : authIdentity.currentUser
  const [signingOut, setSigningOut] = useState(false)

  const signOut = async () => {
    if (!authIdentity.logoutUrl || signingOut) return
    setSigningOut(true)
    await signOutAndReload(authIdentity.logoutUrl)
  }

  return (
    <section className="settingsMobileIdentity" aria-labelledby="settingsMobileIdentityTitle">
      <Avatar className="settingsMobileIdentityAvatar">
        {authIdentity.avatarUrl ? (
          <AvatarImage src={authIdentity.avatarUrl} alt="" />
        ) : null}
        <AvatarFallback className="settingsMobileIdentityFallback">
          <UserRound size={20} strokeWidth={2.1} aria-hidden="true" />
        </AvatarFallback>
      </Avatar>

      <div className="settingsMobileIdentityBody">
        <div className="settingsMobileIdentityHeading">
          <div id="settingsMobileIdentityTitle" className="settingsMobileIdentityName">
            {displayName}
          </div>
          <Badge className="settingsMobileIdentityBadge" variant="outline">
            <ShieldCheck size={12} strokeWidth={2.2} aria-hidden="true" />
            {authIdentity.authSource}
          </Badge>
        </div>
        <div className="settingsMobileIdentityMeta">
          {authIdentity.scheme === 'public'
            ? '公开模式不校验身份'
            : authIdentity.currentGroups === '-'
              ? '未识别用户组'
              : authIdentity.currentGroups}
        </div>
        {authIdentity.logoutUrl ? (
          <Button variant="ghost" loading={signingOut} onClick={() => void signOut()}>
            登出
          </Button>
        ) : null}
      </div>
    </section>
  )
}
