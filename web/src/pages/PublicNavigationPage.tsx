import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Activity, ArrowUpRight, LogIn, RefreshCw, UserRound } from 'lucide-react'

import { BrandLogo } from '../BrandLogo'
import { HomepageServiceIcon } from '../components/HomepageServiceIcon'
import { ThemePreferenceControl } from '../components/ThemePreferenceControl'
import {
  CommandPalette,
  CommandPaletteTrigger,
  useCommandHotkey,
  useRegisterCommands,
} from '../commandPalette'
import { useBaseCommands } from '../commandPalette/baseCommands'
import { useCatalogCommands } from '../commandPalette/catalogCommands'
import {
  getPublicNavigation,
  type PublicNavigationCategory,
  type PublicNavigationResponse,
  type PublicNavigationViewer,
  type ServiceLifecycleState,
} from '../api'
import { authNavigationUrl, signOutAndReload } from '../authBoundary'
import { href, navigate, type Route } from '../routes'
import { useRoute } from '../useRoute'
import { Popover, PopoverContent, PopoverTrigger } from '../ui'
import { buildPublicCommands, canManage } from '../publicNavigationCommands'

const PUBLIC_NAV_REFRESH_MS = 60_000

const STATUS_META: Record<ServiceLifecycleState, { label: string; tone: string }> = {
  running: { label: '运行中', tone: 'running' },
  stopped: { label: '已停止', tone: 'stale' },
  partial: { label: '部分运行', tone: 'hint' },
  unknown: { label: '未知', tone: 'muted' },
}

function PublicPaletteCommands(props: {
  viewer: PublicNavigationViewer | null
  categories: readonly PublicNavigationCategory[]
  onSelectCategory: (index: number) => void
}) {
  const commands = useMemo(
    () => buildPublicCommands(props.viewer, props.categories, props.onSelectCategory),
    [props.categories, props.onSelectCategory, props.viewer],
  )
  useRegisterCommands('public-navigation', commands)
  return null
}

function AdminPaletteCommands(props: { route: Route }) {
  const base = useBaseCommands(props.route)
  const catalog = useCatalogCommands()
  useRegisterCommands('public-navigation-admin-base', base)
  useRegisterCommands('public-navigation-admin-catalog', catalog)
  return null
}

function PublicAccountArea(props: { viewer: PublicNavigationViewer }) {
  const viewer = props.viewer
  const [signingOut, setSigningOut] = useState(false)

  if (viewer.conclusion === 'unauthorized') {
    const target = authNavigationUrl(viewer.loginUrl)
    if (!target) {
      return (
        <span className="publicNavAccountStatic" title="Forward Auth 由入口代理负责登录">
          未登录
        </span>
      )
    }
    return (
      <button
        type="button"
        className="publicNavAccountTrigger"
        onClick={() => window.location.assign(target)}
      >
        <LogIn size={15} aria-hidden="true" />
        登录
      </button>
    )
  }

  const label =
    viewer.conclusion === 'public_mode'
      ? '公开模式'
      : viewer.displayName?.trim() || '已登录'
  const canEnterConsole = canManage(viewer)
  const canLogout = Boolean(viewer.logoutUrl)

  const signOut = async () => {
    if (!viewer.logoutUrl || signingOut) return
    setSigningOut(true)
    await signOutAndReload(viewer.logoutUrl)
  }

  return (
    <Popover>
      <PopoverTrigger asChild>
        <button
          type="button"
          className="publicNavAccountTrigger"
          aria-label={`当前身份：${label}`}
          title={label}
        >
          {viewer.avatarUrl ? (
            <img
              className="publicNavAccountAvatar"
              src={viewer.avatarUrl}
              alt=""
              loading="lazy"
              decoding="async"
            />
          ) : (
            <UserRound size={15} aria-hidden="true" />
          )}
          <span className="publicNavAccountLabel">{label}</span>
        </button>
      </PopoverTrigger>
      <PopoverContent align="end" className="publicNavAccountPopover">
        <div className="publicNavAccountPopoverTitle">当前身份</div>
        <div className="publicNavAccountPopoverName">{label}</div>
        {canEnterConsole || canLogout ? (
          <div className="publicNavAccountPopoverActions">
            {canEnterConsole ? (
              <button
                type="button"
                className="publicNavAccountAction"
                onClick={() => navigate({ name: 'overview' })}
              >
                进入管理界面
                <ArrowUpRight size={14} aria-hidden="true" />
              </button>
            ) : null}
            {canLogout ? (
              <button
                type="button"
                className="publicNavAccountAction"
                disabled={signingOut}
                onClick={() => void signOut()}
              >
                {signingOut ? '退出中…' : '退出登录'}
              </button>
            ) : null}
          </div>
        ) : null}
      </PopoverContent>
    </Popover>
  )
}

export function PublicNavigationPage() {
  const route = useRoute()
  const [data, setData] = useState<PublicNavigationResponse | null>(null)
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const requestRef = useRef<Promise<void> | null>(null)

  const load = useCallback(async (initial: boolean) => {
    if (requestRef.current) return requestRef.current
    if (initial) setLoading(true)
    else setRefreshing(true)
    const request = (async () => {
      try {
        const next = await getPublicNavigation()
        setData(next)
        setError(null)
      } catch (value) {
        setError(value instanceof Error ? value.message : '公开导航暂时不可用')
      } finally {
        setLoading(false)
        setRefreshing(false)
        requestRef.current = null
      }
    })()
    requestRef.current = request
    return request
  }, [])

  useEffect(() => {
    void load(true)
    const onFocus = () => {
      if (document.visibilityState === 'visible') void load(false)
    }
    const onVisibility = () => {
      if (document.visibilityState === 'visible') void load(false)
    }
    window.addEventListener('focus', onFocus)
    document.addEventListener('visibilitychange', onVisibility)
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') void load(false)
    }, PUBLIC_NAV_REFRESH_MS)
    return () => {
      window.removeEventListener('focus', onFocus)
      document.removeEventListener('visibilitychange', onVisibility)
      window.clearInterval(timer)
    }
  }, [load])

  useCommandHotkey()

  const categories = useMemo(() => data?.categories ?? [], [data?.categories])
  const selectCategory = useCallback((index: number) => {
    const section = document.querySelectorAll<HTMLElement>('.publicNavGrid .homepageDashboardGroup')[index]
    section?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }, [])
  const adminViewer = data ? canManage(data.viewer) : false

  return (
    <div className="publicNavPage">
      <header className="publicNavTopbar">
        <a
          className="publicNavBrand"
          href={href({ name: 'public-navigation' })}
          onClick={(event) => {
            event.preventDefault()
            if (window.location.pathname !== href({ name: 'public-navigation' })) {
              navigate({ name: 'public-navigation' })
            }
          }}
        >
          <BrandLogo />
        </a>
        <CommandPaletteTrigger className="publicNavSearch" label="搜索服务或分类" />
        <div className="publicNavTopbarRight">
          <ThemePreferenceControl variant="icon" />
          {data ? <PublicAccountArea viewer={data.viewer} /> : null}
        </div>
      </header>

      <PublicPaletteCommands
        viewer={data?.viewer ?? null}
        categories={categories}
        onSelectCategory={selectCategory}
      />
      {adminViewer ? <AdminPaletteCommands route={route} /> : null}
      <CommandPalette />

      <main className="page homepageDashboardPage publicNavMain">
        {error && data ? (
          <div className="publicNavNotice" role="status">
            <span>{error}，显示上次结果。</span>
            <button type="button" className="publicNavRetry" onClick={() => void load(false)}>
              重试
            </button>
          </div>
        ) : null}

        {loading && !data ? (
          <div className="homepageEmptyState">
            <Activity className="homepageEmptyIcon" aria-hidden="true" />
            <div>正在加载公开导航。</div>
          </div>
        ) : null}

        {!loading && !data && error ? (
          <div className="homepageEmptyState" role="alert">
            <Activity className="homepageEmptyIcon" aria-hidden="true" />
            <div>
              <div>公开导航暂时不可用：{error}</div>
              <button type="button" className="publicNavRetry" onClick={() => void load(true)}>
                <RefreshCw size={14} aria-hidden="true" />
                重新加载
              </button>
            </div>
          </div>
        ) : null}

        {!loading && data && categories.length === 0 ? (
          <div className="homepageEmptyState" role="status">
            <Activity className="homepageEmptyIcon" aria-hidden="true" />
            <div>暂无公开服务。</div>
          </div>
        ) : null}

        {data && categories.length > 0 ? (
          <div className="publicNavGrid">
            {categories.map((category) => (
              <section className="homepageDashboardGroup" key={category.name}>
                <div className="homepageDashboardGroupHeader">
                  <h2>{category.name}</h2>
                  <span>{category.entries.length}</span>
                </div>
                <div className="homepageDashboardStack">
                  {category.entries.map((entry) => {
                    const status = STATUS_META[entry.status]
                    return (
                      <a
                        className="homepageServiceCard publicNavServiceCard"
                        href={entry.href}
                        key={`${entry.href}-${entry.name}`}
                        rel="noopener noreferrer"
                        target="_blank"
                      >
                        <span
                          className={`homepageServiceStateBadge homepageServiceStateBadge-${status.tone}`}
                        >
                          {status.label}
                        </span>
                        <div className="homepageServiceCardTop">
                          <HomepageServiceIcon icon={entry.icon} title={entry.name} />
                          <div className="homepageServiceCardIdentity">
                            <div className="homepageServiceCardTitle">{entry.name}</div>
                            {entry.description ? (
                              <div className="muted homepageServiceCardDescription">
                                {entry.description}
                              </div>
                            ) : null}
                          </div>
                        </div>
                      </a>
                    )
                  })}
                </div>
              </section>
            ))}
          </div>
        ) : null}
      </main>

      {refreshing ? (
        <span className="publicNavRefreshing" role="status">
          更新中…
        </span>
      ) : null}
    </div>
  )
}
