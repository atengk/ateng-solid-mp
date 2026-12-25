/**
 * 自定义双态底栏配置与路由辅助工具（配合 tabBar.custom: true 保持原生 switchTab 缓存语义）。
 *
 * @author Ateng
 * @since 2026-12-25
 */

export interface TabBarItemConfig {
  /** 唯一标识（与页面路径对应） */
  pagePath: string
  /** 显示文本 */
  text: string
  /** Wot UI 内置图标名 */
  icon: string
  /** 是否为商城扩展专属 Tab */
  mallOnly?: boolean
  /** 是否展示购物车数量徽标 */
  showCartBadge?: boolean
}

export interface RouteRedirectTarget {
  /** 以 / 开头的完整页面路径（可带 query） */
  path: string
  /** 是否属于 TabBar 页面（决定回跳使用 switchTab 或 redirectTo） */
  isTabBar: boolean
}

export const TABBAR_ITEMS: readonly TabBarItemConfig[] = [
  {
    pagePath: 'pages/home/index',
    text: '首页',
    icon: 'home',
  },
  // === EXT:MALL:START ===
  {
    pagePath: 'pages/category/index',
    text: '分类',
    icon: 'apps',
    mallOnly: true,
  },
  {
    pagePath: 'pages/cart/index',
    text: '购物车',
    icon: 'gift',
    mallOnly: true,
    showCartBadge: true,
  },
  // === EXT:MALL:END ===
  {
    pagePath: 'pages/mine/index',
    text: '我的',
    icon: 'user',
  },
]

export const LOGIN_PAGE_PATH = '/pages/auth/login'
export const HOME_PAGE_PATH = '/pages/home/index'

/**
 * 归一化路径（保证以 / 开头并去除末尾多余斜杠）。
 */
export function normalizeRoutePath(rawPath: string): string {
  const trimmed = rawPath.trim()
  if (!trimmed) {
    return ''
  }
  return trimmed.startsWith('/') ? trimmed : `/${trimmed}`
}

/**
 * 去除查询串获取纯页面路径。
 */
export function stripQuery(rawPath: string): string {
  const normalized = normalizeRoutePath(rawPath)
  const qIndex = normalized.indexOf('?')
  return qIndex === -1 ? normalized : normalized.slice(0, qIndex)
}

/**
 * 按当前门店是否开通商城动态返回可见 Tab 列表（2 栏或 4 栏）。
 */
export function getVisibleTabBarItems(mallEnabled: boolean): TabBarItemConfig[] {
  return TABBAR_ITEMS.filter(item => mallEnabled || !item.mallOnly)
}

/**
 * 判断路径是否属于配置中的 TabBar 页面。
 */
export function isTabBarRoute(rawPath: string): boolean {
  const pure = stripQuery(rawPath).replace(/^\//, '')
  return TABBAR_ITEMS.some(item => item.pagePath === pure)
}

function serializeQueryMap(options?: Record<string, unknown>): string {
  if (!options) {
    return ''
  }
  const pairs: string[] = []
  for (const [key, value] of Object.entries(options)) {
    if (value == null || value === '') {
      continue
    }
    pairs.push(`${encodeURIComponent(key)}=${encodeURIComponent(String(value))}`)
  }
  return pairs.length > 0 ? `?${pairs.join('&')}` : ''
}

/**
 * 读取当前页面路由并构造回跳目标（优先取 getCurrentPages()，H5 兜底 location.hash）。
 */
export function getCurrentRouteTarget(): RouteRedirectTarget | null {
  try {
    const pages = typeof getCurrentPages === 'function' ? getCurrentPages() : []
    if (pages.length > 0) {
      const current = pages[pages.length - 1] as {
        route?: string
        options?: Record<string, unknown>
      }
      if (current?.route) {
        const basePath = normalizeRoutePath(current.route)
        const query = serializeQueryMap(current.options)
        return {
          path: `${basePath}${query}`,
          isTabBar: isTabBarRoute(basePath),
        }
      }
    }
  }
  catch {
    // 忽略非页面上下文读取异常，继续尝试 H5 hash 兜底
  }

  if (typeof window !== 'undefined' && window.location?.hash) {
    const rawHash = window.location.hash.replace(/^#/, '')
    if (rawHash && rawHash !== '/') {
      const path = normalizeRoutePath(rawHash)
      return {
        path,
        isTabBar: isTabBarRoute(path),
      }
    }
  }

  return null
}
