/**
 * 微信小程序紧凑 scene 短键（t/p/c）与 H5 查询参数统一解码工具。
 *
 * @author Ateng
 * @since 2026-12-25
 */

export interface ParsedEntryTarget {
  /** 门店（租户）主键字符串 */
  tenantId?: string
  /** 目标商品 SPU 主键字符串 */
  spuId?: string
  /** 目标分类主键字符串 */
  categoryId?: string
}

export interface LaunchEntryOptions {
  scene?: unknown
  query?: Record<string, unknown>
}

function safeDecode(value: string): string {
  try {
    return decodeURIComponent(value)
  }
  catch {
    return value
  }
}

function normalizeId(raw: unknown): string | undefined {
  if (raw == null) {
    return undefined
  }
  const text = String(raw).trim()
  return text.length > 0 ? text : undefined
}

function assignTargetField(target: ParsedEntryTarget, key: string, rawValue: string): void {
  const value = normalizeId(safeDecode(rawValue))
  if (!value) {
    return
  }
  if (key === 't' || key === 'tenantId') {
    target.tenantId = value
  }
  else if (key === 'p' || key === 'spuId') {
    target.spuId = value
  }
  else if (key === 'c' || key === 'categoryId') {
    target.categoryId = value
  }
}

function mergeQueryString(target: ParsedEntryTarget, queryString: string): void {
  const cleaned = queryString.trim().replace(/^\?/, '')
  if (!cleaned) {
    return
  }
  for (const segment of cleaned.split('&')) {
    if (!segment) {
      continue
    }
    const sepIndex = segment.indexOf('=')
    if (sepIndex === -1) {
      continue
    }
    const key = safeDecode(segment.slice(0, sepIndex)).trim()
    const value = segment.slice(sepIndex + 1)
    if (key) {
      assignTargetField(target, key, value)
    }
  }
}

/**
 * 解析微信太阳码紧凑 scene 字符串（如 t=1001&p=2002&c=3003，兼容 URL 编码）。
 */
export function parseCompactScene(rawScene: string): ParsedEntryTarget {
  const target: ParsedEntryTarget = {}
  const trimmed = rawScene.trim()
  if (!trimmed) {
    return target
  }
  // 微信部分入口会对 scene 执行一到两次编码，优先解码后再按键值对拆分
  const decodedOnce = safeDecode(trimmed)
  const normalized = decodedOnce.includes('=') ? decodedOnce : safeDecode(decodedOnce)
  mergeQueryString(target, normalized)
  return target
}

function extractHashQuery(hash: string): string {
  const qIndex = hash.indexOf('?')
  return qIndex === -1 ? '' : hash.slice(qIndex + 1)
}

/**
 * 综合解析应用启动/切回前台入参及 H5 URL（同时兼容 search 与 hash 路由查询串）。
 * 优先级：显式 options.query / scene > H5 hash query > H5 search。
 */
export function parseEntrySceneAndQuery(
  options?: LaunchEntryOptions,
  h5Search?: string,
  h5Hash?: string,
): ParsedEntryTarget {
  const target: ParsedEntryTarget = {}

  const resolvedSearch = h5Search !== undefined
    ? h5Search
    : (typeof window !== 'undefined' ? window.location?.search ?? '' : '')
  const resolvedHash = h5Hash !== undefined
    ? h5Hash
    : (typeof window !== 'undefined' ? window.location?.hash ?? '' : '')

  if (resolvedSearch) {
    mergeQueryString(target, resolvedSearch)
  }
  if (resolvedHash) {
    mergeQueryString(target, extractHashQuery(resolvedHash))
  }

  if (options?.query) {
    const queryScene = options.query.scene
    if (typeof queryScene === 'string' && queryScene.trim()) {
      Object.assign(target, parseCompactScene(queryScene))
    }
    for (const key of ['t', 'tenantId', 'p', 'spuId', 'c', 'categoryId'] as const) {
      const value = options.query[key]
      if (value != null && String(value).trim()) {
        assignTargetField(target, key, String(value))
      }
    }
  }

  if (typeof options?.scene === 'string' && options.scene.trim().includes('=')) {
    Object.assign(target, parseCompactScene(options.scene))
  }

  return target
}
