import { useEffect, type ReactNode } from 'react'
import type { Meta, StoryObj } from '@storybook/react'
import { AppShell } from '../../Shell'
import { DetailRouteServiceTree } from '../../components/DetailRouteServiceTree'
import type { Route } from '../../routes'
import { Button } from '../../ui'
import { withDockrevMockApi } from '../../mock/withDockrevMockApi'
import { buildTopbarAuthIdentityFromSettings } from '../../topbarAuthIdentity'

function expectStory(condition: unknown, message: string): asserts condition {
  if (!condition) throw new globalThis.Error(message)
}

function expectDesktopActiveNavBaseline(root: ParentNode) {
  const activeLink = root.querySelector<HTMLAnchorElement>('.navItemActive')
  expectStory(activeLink, 'Desktop sidebar should expose one active nav item')

  const view = activeLink.ownerDocument.defaultView
  const activeStyle = view?.getComputedStyle(activeLink)
  expectStory(activeStyle?.backgroundImage !== 'none', 'Active desktop nav item should keep the collapsible-sidebar gradient fill')
  expectStory(
    !!activeStyle?.boxShadow?.includes('inset') && activeStyle.boxShadow.includes('0px 0px 0px 1px'),
    'Active desktop nav item should keep the full inset outline instead of a left accent bar',
  )
  expectStory(
    activeStyle?.borderTopColor !== 'rgba(0, 0, 0, 0)',
    'Active desktop nav item should keep the highlighted border color',
  )

  const activeIcon = activeLink.querySelector<HTMLElement>('.navItemIcon')
  const activeIconStyle = activeIcon ? view?.getComputedStyle(activeIcon) : undefined
  expectStory(
    !!activeIconStyle && activeIconStyle.color !== activeStyle?.color,
    'Active desktop nav icon should keep its dedicated primary accent color',
  )
}

function expectDesktopHeaderAlignment(root: ParentNode, detail = false) {
  const headerWorkspace = root.querySelector<HTMLElement>('.topbarMain')
  const content = root.querySelector<HTMLElement>('.content')
  expectStory(headerWorkspace && content, 'AppShell should render a header workspace and content region')

  const headerLeft = headerWorkspace.getBoundingClientRect().left
  const contentLeft = content.getBoundingClientRect().left
  expectStory(Math.abs(headerLeft - contentLeft) <= 1, 'Header workspace should start on the main route column boundary')

  if (detail) {
    expectStory(!root.querySelector('.detailSidebar'), 'Detail routes should use the single sidebar context slot')
  }
}

const demoAuthIdentity = buildTopbarAuthIdentityFromSettings({
  allowAnonymousInDev: true,
  allowedGroupMasked: 'o**s',
  allowedUserMasked: 'al***ce',
  authorizationMode: 'user_or_group',
  currentGroups: ['o**s'],
  currentUser: 'alice',
  forwardHeaderName: 'X-Forwarded-User',
  groupHeaderName: 'Remote-Groups',
  loginUrl: null,
  logoutUrl: null,
  identityProviderIssuer: null,
  matchedBy: 'user',
  scheme: 'forward',
})

const meta: Meta<typeof AppShell> = {
  title: 'Layouts/AppShell',
  component: AppShell,
  decorators: [withDockrevMockApi],
  parameters: {
    dockrevApiScenario: 'default',
    layout: 'fullscreen',
  },
}

export default meta
type Story = StoryObj<typeof AppShell>

function ShellStory(props: {
  route: Route
  autoOpenMobileDrawer?: boolean
  contextNavigation?: ReactNode
  mobileDrawerTitle?: string
  children?: ReactNode
}) {
  useEffect(() => {
    if (!props.autoOpenMobileDrawer) return undefined
    const frame = window.requestAnimationFrame(() => {
      document.querySelector<HTMLButtonElement>('.mobileMenuButton')?.click()
    })
    return () => window.cancelAnimationFrame(frame)
  }, [props.autoOpenMobileDrawer])

  return (
    <AppShell
      route={props.route}
      title="示例页面"
      pageSubtitle="在 Storybook 中预览 AppShell"
      topActions={<Button variant="primary">Action</Button>}
      contextNavigation={props.contextNavigation}
      mobileDrawerTitle={props.mobileDrawerTitle}
      authIdentity={demoAuthIdentity}
    >
      {props.children ?? (
        <div className="card">
          <div className="title">内容区</div>
          <div className="muted">这里是 page content</div>
        </div>
      )}
    </AppShell>
  )
}

function render(route: Route, options?: { autoOpenMobileDrawer?: boolean }): Story['render'] {
  return () => {
    return (
      <ShellStory
        route={route}
        autoOpenMobileDrawer={options?.autoOpenMobileDrawer}
      />
    )
  }
}

function renderDetailShell(
  route: Extract<Route, { name: 'stack' | 'service' }>,
  options?: { autoOpenMobileDrawer?: boolean },
): Story['render'] {
  return () => (
    <ShellStory
      route={route}
      autoOpenMobileDrawer={options?.autoOpenMobileDrawer}
      contextNavigation={<DetailRouteServiceTree route={route} variant="responsive" lastScanAt={new Date(Date.now() - 5 * 60_000).toISOString()} />}
      mobileDrawerTitle="服务导航"
    />
  )
}

export const Overview: Story = {
  render: render({ name: 'overview' }),
  play: async ({ canvasElement }) => {
    expectDesktopActiveNavBaseline(canvasElement)
    expectDesktopHeaderAlignment(canvasElement)
  },
}

export const UpdateReadyBubble: Story = {
  render: render({ name: 'overview' }),
  parameters: {
    pwaStatus: {
      updatePhase: 'ready',
      updatePromptVisible: true,
    },
  },
  play: async ({ canvasElement }) => {
    const bubble = canvasElement.querySelector<HTMLElement>('.pwaUpdateBubble')
    expectStory(bubble, 'Ready updates should render outside the content scroll area')
    expectStory(!canvasElement.querySelector('.shellStatusBanner-update'), 'Ready updates should not consume content flow')
  },
}

export const UpdateReadyBubbleMobile: Story = {
  render: render({ name: 'overview' }),
  parameters: {
    pwaStatus: {
      updatePhase: 'ready',
      updatePromptVisible: true,
    },
    viewport: { defaultViewport: 'mobile1' },
  },
  play: async ({ canvasElement }) => {
    const bubble = canvasElement.querySelector<HTMLElement>('.pwaUpdateBubble')
    const bottomNav = canvasElement.querySelector<HTMLElement>('.mobileBottomNav')
    expectStory(bubble && bottomNav, 'Mobile shell should render both the update bubble and bottom navigation')
    expectStory(
      bubble.getBoundingClientRect().bottom <= bottomNav.getBoundingClientRect().top,
      'Mobile update bubble should clear the bottom navigation',
    )
    expectStory(
      bubble.scrollWidth <= bubble.clientWidth,
      'Mobile update bubble should not overflow at the story viewport width',
    )
  },
}
export const SingleSidebarContext: Story = {
  render: render({ name: 'services' }),
  play: async ({ canvasElement }) => {
    const shell = canvasElement.querySelector<HTMLElement>('.appShell')
    expectStory(shell && !shell.classList.contains('appShellSidebarCollapsed'), 'AppShell should not expose a collapsed state')
    const navIcons = canvasElement.querySelectorAll('.navItemIcon')
    expectStory(navIcons.length === 5, 'Single sidebar should render one real icon per nav item')
    expectStory(Boolean(canvasElement.querySelector('.topbarIdentity .brandLogo')), 'Logo should render in the page header')
    expectStory(!canvasElement.querySelector('.sidebarBrand'), 'Sidebar should not duplicate the page header Logo')
    const primaryNav = canvasElement.querySelector<HTMLElement>('#appShellPrimaryNav')
    expectStory(primaryNav && getComputedStyle(primaryNav).gridTemplateColumns.split(' ').length === 5, 'Desktop primary navigation should be a five-icon horizontal row')
    expectStory(Boolean(canvasElement.querySelector('.sidebarContextViewport')), 'Single sidebar should expose a context viewport')
    expectStory(!canvasElement.querySelector('.sidebarCollapseButton'), 'Single sidebar should not render a collapse control')
  },
}
export const SidebarToggleInteraction: Story = {
  render: render({ name: 'overview' }),
  play: async ({ canvasElement }) => {
    expectStory(!canvasElement.querySelector('.sidebarCollapseButton'), 'The unified shell should have no toggle interaction')
    expectStory(canvasElement.querySelectorAll('.sidebar').length === 1, 'The unified shell should render one sidebar')
  },
}
export const DetailSidebarDesktop: Story = {
  render: renderDetailShell({ name: 'service', stackId: 'stack-prod', serviceId: 'svc-prod-api', section: 'logs' }),
  play: async ({ canvasElement }) => {
    const context = canvasElement.querySelector<HTMLElement>('.sidebarContextViewport')
    const scrollViewport = context?.querySelector<HTMLElement>('[data-overlayscrollbars-viewport]')
    const intro = context?.querySelector<HTMLElement>('.detailRouteTreeIntro')
    const stackGroups = context ? [...context.querySelectorAll<HTMLElement>('.detailRouteStackGroup')] : []
    const lastStackGroup = stackGroups.at(-1)
    const lastNotificationRegion = context?.querySelector<HTMLElement>('.detailRouteServiceList > div[role="region"][aria-label="Notifications (F8)"]:last-child')
    const sidebarMeta = canvasElement.querySelector<HTMLElement>('.sidebarMeta')
    expectStory(context?.textContent?.includes('prod'), 'Sidebar context should render stack names')
    expectStory(context?.textContent?.includes('api'), 'Sidebar context should render service names')
    expectStory(context?.textContent?.includes('web'), 'Sidebar context should render sibling services')
    expectStory(context && scrollViewport && intro && lastStackGroup && lastNotificationRegion && sidebarMeta, 'Desktop sidebar should expose the context viewport and metadata region')
    expectStory(getComputedStyle(context).marginBottom === '16px', 'Desktop sidebar context should reserve one 16px boundary gap')
    expectStory(getComputedStyle(scrollViewport).paddingBottom === '0px', 'Desktop sidebar scroll viewport should not add a second bottom gap')
    expectStory(getComputedStyle(intro).position === 'sticky', 'Desktop sidebar tree header should remain visible while the directory scrolls')
    expectStory(getComputedStyle(lastStackGroup).paddingBottom === '0px', 'Desktop sidebar directory should not add trailing stack-group padding')
    expectStory(getComputedStyle(lastNotificationRegion).marginTop === '-4px', 'Desktop sidebar directory should cancel the trailing notification wrapper gap')
    expectStory(
      Math.abs(sidebarMeta.getBoundingClientRect().top - context.getBoundingClientRect().bottom - 16) <= 1,
      'Desktop sidebar context and metadata regions should remain 16px apart',
    )
    expectDesktopHeaderAlignment(canvasElement, true)
  },
}
export const MobileBottomNavAndDrawer: Story = {
  render: renderDetailShell(
    { name: 'service', stackId: 'stack-prod', serviceId: 'svc-prod-api', section: 'logs' },
    { autoOpenMobileDrawer: true },
  ),
  parameters: {
    pwaStatus: {
      installCapability: { kind: 'browser-prompt' },
    },
    viewport: { defaultViewport: 'mobile1' },
  },
  play: async ({ canvasElement }) => {
    const bottomNavItems = canvasElement.ownerDocument.querySelectorAll('.mobileBottomNavItem')
    expectStory(bottomNavItems.length === 5, 'Mobile shell should move primary navigation into bottom nav')

    const drawer = canvasElement.querySelector<HTMLElement>('#mobileDockrevMenu')
    expectStory(drawer?.textContent?.includes('服务导航'), 'Mobile drawer should be dedicated to the service tree')
    expectStory(drawer?.textContent?.includes('prod'), 'Mobile drawer should render stack names')
    expectStory(drawer?.textContent?.includes('api'), 'Mobile drawer should render service names')
    const footerControls = drawer?.querySelector<HTMLElement>('.mobileDrawerFooterControls')
    const identityTrigger = footerControls?.querySelector<HTMLElement>('.topbarUserTrigger')
    const installButton = footerControls?.querySelector<HTMLElement>('.pwaInstallControlButton')
    const themeButton = footerControls?.querySelector<HTMLElement>('.themePreferenceIconButton')
    const themeGlyph = themeButton?.querySelector<HTMLElement>('.themePreferenceGlyph')
    expectStory(Boolean(identityTrigger), 'Mobile drawer should keep the user identity in the compact footer row')
    expectStory(Boolean(installButton), 'Mobile drawer should expose the PWA install action in the compact footer row')
    expectStory(Boolean(themeButton), 'Mobile drawer should keep a single theme button in the compact footer row')
    expectStory(Boolean(themeGlyph), 'Mobile drawer theme button should render its glyph')
    expectStory(footerControls?.dataset.hasPwaInstall === 'true', 'Mobile footer should mark the install column as available')
    expectStory(!footerControls?.querySelector('.themePreferenceSegmented'), 'Mobile drawer should remove the expanded theme control')
    expectStory(
      Math.abs((identityTrigger?.getBoundingClientRect().top ?? 0) - (themeButton?.getBoundingClientRect().top ?? 0)) < 2,
      'Mobile footer identity and theme controls should share one row',
    )
    const themeButtonRect = themeButton!.getBoundingClientRect()
    const themeGlyphRect = themeGlyph!.getBoundingClientRect()
    expectStory(themeButtonRect.width === 38 && themeButtonRect.height === 38, 'Mobile drawer theme button should keep a stable 38px square target')
    expectStory(
      Math.abs(themeGlyphRect.left + themeGlyphRect.width / 2 - (themeButtonRect.left + themeButtonRect.width / 2)) < 1
        && Math.abs(themeGlyphRect.top + themeGlyphRect.height / 2 - (themeButtonRect.top + themeButtonRect.height / 2)) < 1,
      'Mobile drawer theme glyph should remain centered within its button',
    )
    expectStory(getComputedStyle(themeButton!, '::before').inset === '0px', 'Mobile drawer theme button should use its full 38px visual boundary')
    expectStory(Boolean(drawer?.querySelector('.mobileDrawerFooter .sidebarAppMetaContent')), 'Mobile drawer should keep version metadata in footer ③')

    expectStory(
      !canvasElement.querySelector('.topbarUserSlotTopbar'),
      'Mobile header should move the user identity entry into settings',
    )
    expectStory(
      !canvasElement.querySelector('.topbarRight .themePreferenceIconButton'),
      'Mobile business pages should not mount the theme control outside settings',
    )
    expectStory(
      !canvasElement.querySelector('.topbarUserSlotSidebar'),
      'Mobile AppShell should not mount the desktop sidebar identity trigger',
    )
  },
}
export const MobileDrawerWithoutPwaInstall: Story = {
  render: renderDetailShell(
    { name: 'service', stackId: 'stack-prod', serviceId: 'svc-prod-api', section: 'logs' },
    { autoOpenMobileDrawer: true },
  ),
  parameters: {
    pwaStatus: { installCapability: null },
    viewport: { defaultViewport: 'mobile1' },
  },
  play: async ({ canvasElement }) => {
    const drawer = canvasElement.querySelector<HTMLElement>('#mobileDockrevMenu')
    const controls = drawer?.querySelector<HTMLElement>('.mobileDrawerFooterControls')
    const identity = controls?.querySelector<HTMLElement>('.topbarUserTrigger')
    const install = controls?.querySelector<HTMLElement>('.pwaInstallControlButton')
    const theme = controls?.querySelector<HTMLElement>('.themePreferenceIconButton')
    expectStory(controls?.dataset.hasPwaInstall === 'false', 'Mobile footer should mark the install column as unavailable')
    expectStory(!install, 'Mobile footer should remove the unavailable install control')
    expectStory(Boolean(identity && theme), 'Mobile footer should keep identity and theme controls')
    expectStory(
      getComputedStyle(controls!).gridTemplateColumns.trim().split(/\s+/).length === 2,
      'Mobile footer should collapse to identity and theme grid tracks',
    )
    expectStory(
      Math.abs((identity?.getBoundingClientRect().right ?? 0) - (theme?.getBoundingClientRect().left ?? 0) + 8) < 2,
      'Mobile identity should expand to the theme button with one grid gap',
    )
  },
}
export const MobileDrawerScrollLayout: Story = {
  render: renderDetailShell(
    { name: 'service', stackId: 'stack-prod', serviceId: 'svc-prod-api', section: 'logs' },
    { autoOpenMobileDrawer: true },
  ),
  parameters: {
    viewport: { defaultViewport: 'mobile1' },
  },
  play: async ({ canvasElement }) => {
    await new Promise((resolve) => setTimeout(resolve, 80))

    const drawer = canvasElement.querySelector<HTMLElement>('#mobileDockrevMenu')
    const asyncRegion = drawer?.querySelector<HTMLElement>('.detailRouteTreeAsync')
    const list = drawer?.querySelector<HTMLElement>('.detailRouteTreeList')
    expectStory(
      Boolean(drawer && asyncRegion && list),
      'Mobile drawer should render the async tree region and scrollable service list',
    )

    if (!asyncRegion || !list) return

    const asyncRegionStyle = getComputedStyle(asyncRegion)
    const listStyle = getComputedStyle(list)
    expectStory(
      asyncRegionStyle.display === 'flex' &&
        asyncRegionStyle.flexDirection === 'column' &&
        asyncRegionStyle.minHeight === '0px' &&
        asyncRegionStyle.overflow === 'hidden',
      'Async tree region should constrain its flex height for mobile scrolling',
    )
    expectStory(
      listStyle.overflowY === 'auto' && list.clientHeight <= asyncRegion.clientHeight,
      'Mobile service list should remain the scroll container inside the drawer',
    )
  },
}
export const OverviewWithSidebarIdentityPopover: Story = {
  render: render({ name: 'overview' }),
  parameters: {
    pwaStatus: {
      installCapability: { kind: 'browser-prompt' },
    },
  },
  play: async ({ canvasElement }) => {
    const trigger = canvasElement.querySelector<HTMLButtonElement>('.sidebarMeta .topbarUserTrigger')
    const installButton = canvasElement.querySelector<HTMLButtonElement>('.sidebarProfileControls .pwaInstallControlButton')
    expectStory(trigger?.textContent?.includes('alice'), 'AppShell sidebar should show the current user trigger')
    expectStory(Boolean(installButton), 'AppShell sidebar should expose the PWA install action beside the user trigger')

    const topbarIdentity = canvasElement.querySelector<HTMLElement>('.topbarUserSlotTopbar')
    expectStory(
      topbarIdentity?.ownerDocument.defaultView?.getComputedStyle(topbarIdentity).display === 'none',
      'Desktop header should not duplicate the user identity trigger',
    )
    trigger?.click()
    await new Promise((resolve) => setTimeout(resolve, 160))

    const doc = canvasElement.ownerDocument
    const popover = doc.querySelector<HTMLElement>('.topbarUserPopover')
    expectStory(popover?.textContent?.includes('Forward Auth'), 'AppShell sidebar popover should expose auth source details')
  },
}
export const OverviewWithoutPwaInstall: Story = {
  render: render({ name: 'overview' }),
  parameters: {
    pwaStatus: { installCapability: null },
  },
  play: async ({ canvasElement }) => {
    const controls = canvasElement.querySelector<HTMLElement>('.sidebarProfileControls')
    const identity = controls?.querySelector<HTMLElement>('.topbarUserTrigger')
    const install = controls?.querySelector<HTMLElement>('.pwaInstallControlButton')
    expectStory(controls?.dataset.hasPwaInstall === 'false', 'Desktop profile row should mark the install column as unavailable')
    expectStory(!install, 'Desktop profile row should remove the unavailable install control')
    expectStory(Boolean(identity), 'Desktop profile row should keep the user identity trigger')
    expectStory(
      getComputedStyle(controls!).gridTemplateColumns.trim().split(/\s+/).length === 1,
      'Desktop profile row should collapse to one identity grid track',
    )
    expectStory(
      Math.abs((identity?.getBoundingClientRect().width ?? 0) - (controls?.getBoundingClientRect().width ?? 0)) < 2,
      'Desktop identity should expand to the full profile row',
    )
  },
}
export const OverviewWithSafariInstallGuide: Story = {
  render: render({ name: 'overview' }),
  parameters: {
    pwaStatus: {
      installCapability: { kind: 'safari-guide', platform: 'ios' },
    },
  },
  play: async ({ canvasElement }) => {
    const installButton = canvasElement.querySelector<HTMLButtonElement>('.sidebarProfileControls .pwaInstallControlButton')
    expectStory(Boolean(installButton), 'AppShell sidebar should expose the Safari install action beside the user trigger')
    installButton?.click()
    await new Promise((resolve) => setTimeout(resolve, 160))
    const guide = canvasElement.ownerDocument.querySelector<HTMLElement>('.pwaInstallGuide')
    expectStory(guide?.textContent?.includes('添加 Dockrev 到主屏幕'), 'Safari/iOS sidebar action should open the platform install guide')
  },
}
export const Queue: Story = { render: render({ name: 'queue' }) }
export const Services: Story = { render: render({ name: 'services' }) }
export const Settings: Story = {
  render: render({ name: 'settings' }),
  play: async ({ canvasElement }) => {
    expectStory(
      Boolean(canvasElement.querySelector('.sidebarThemeControl .themePreferenceSegmented')),
      'Expanded desktop sidebar should expose the three-state theme slider',
    )
  },
}
export const SettingsMobileThemeControl: Story = {
  render: render({ name: 'settings' }),
  parameters: { viewport: { defaultViewport: 'mobile1' } },
  play: async ({ canvasElement }) => {
    expectStory(
      Boolean(canvasElement.querySelector('.topbarRight .themePreferenceIconButton')),
      'Mobile settings should expose the theme icon in the topbar',
    )
    expectStory(
      !canvasElement.querySelector('.sidebarThemeControl'),
      'Mobile settings should not mount the desktop sidebar theme control',
    )
  },
}
