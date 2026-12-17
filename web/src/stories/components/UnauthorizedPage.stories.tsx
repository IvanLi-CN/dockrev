import type { Meta, StoryObj } from '@storybook/react'

import { UnauthorizedPage } from '../../pages/UnauthorizedPage'

const meta = {
  title: 'Components/UnauthorizedPage',
  component: UnauthorizedPage,
  parameters: { layout: 'fullscreen' },
} satisfies Meta<typeof UnauthorizedPage>

export default meta
type Story = StoryObj<typeof meta>

// The blocked screen owns the viewport, so these stories are the only place the full page is
// reviewable without an identity provider.
export const MissingLoginSession: Story = {
  args: {
    status: 401,
    code: 'auth_required',
    details: {
      scheme: 'oidc',
      reason: 'identity_missing',
      loginUrl: '/api/auth/login',
      logoutUrl: '/api/auth/logout',
      identityProviderIssuer: 'https://sso.ivanli.cc',
      allowedUserMasked: 'i**n',
    },
  },
}

export const ConfirmedNonAdministrator: Story = {
  args: {
    status: 403,
    code: 'forbidden',
    details: {
      scheme: 'oidc',
      reason: 'authz_not_administrator',
      loginUrl: '/api/auth/login',
      logoutUrl: '/api/auth/logout',
      identityProviderIssuer: 'https://sso.ivanli.cc',
      allowedUserMasked: 'i**n',
      currentUser: 'czc',
      currentGroups: ['guest'],
    },
  },
}

export const MissingProxyHeaders: Story = {
  args: {
    status: 401,
    code: 'auth_required',
    details: {
      scheme: 'forward',
      reason: 'identity_missing',
      forwardHeaderName: 'Remote-User',
      groupHeaderName: 'Remote-Groups',
      allowedGroupMasked: 'dockrev-users',
    },
  },
}
