/**
 * 原生 uni.request / uni.uploadFile 极薄传输层（含请求头注入、双端地址解析与错码分层兜底）。
 * 通过运行时钩子解耦 Store，保持 api -> stores 无环单向依赖。
 *
 * @author Ateng
 * @since 2026-12-25
 */

import { getMiniProgramAppId, isWechatMiniProgram } from '@/utils/platform'
import { APP_ERROR_CODES, AppApiError, BOOT_FATAL_ERROR_CODES } from './types'
import type { Result } from './types'

export type HttpMethod = 'GET' | 'POST' | 'PUT' | 'DELETE'

export interface ErrorNoticePayload {
  code: number
  msg: string
  traceId?: string
}

export interface TenantRuntimeHooks {
  getEffectiveTenantId: () => string
  handleTenantUnavailable: (payload: ErrorNoticePayload) => void | Promise<void>
  handleBootFatalError: (payload: ErrorNoticePayload) => void | Promise<void>
  handleMallNotGranted: (payload: ErrorNoticePayload) => void | Promise<void>
}

export interface AuthRuntimeHooks {
  getTokenValue: () => string
  handleUnauthorized: (payload: ErrorNoticePayload) => void | Promise<void>
}

export interface RequestOptions {
  url: string
  method?: HttpMethod
  data?: unknown
  header?: Record<string, string>
  timeout?: number
  /** 为 true 时不附带 satoken-app 请求头 */
  skipAuth?: boolean
  /** 仅在明确由调用方接管兜底视图时跳过全局错码回调 */
  skipErrorHandler?: boolean
  /** 可选覆盖小程序端后端基址（主要用于单测注入） */
  apiBaseUrl?: string
}

export interface UploadFileOptions {
  url: string
  filePath: string
  name?: string
  formData?: Record<string, unknown>
  header?: Record<string, string>
  timeout?: number
  skipAuth?: boolean
  skipErrorHandler?: boolean
  apiBaseUrl?: string
}

const DEFAULT_TIMEOUT = 15_000
const ABSOLUTE_URL_REGEX = /^(?:https?:\/\/|data:)/i

const defaultTenantHooks: TenantRuntimeHooks = {
  getEffectiveTenantId: () => '0',
  handleTenantUnavailable: () => {},
  handleBootFatalError: () => {},
  handleMallNotGranted: () => {},
}

const defaultAuthHooks: AuthRuntimeHooks = {
  getTokenValue: () => '',
  handleUnauthorized: () => {},
}

let tenantHooks: TenantRuntimeHooks = { ...defaultTenantHooks }
let authHooks: AuthRuntimeHooks = { ...defaultAuthHooks }

let unauthorizedInFlight = false
let tenantUnavailableInFlight = false
let mallFallbackInFlight = false

/**
 * 绑定门店与引导运行时钩子（由 tenantStore 初始化时调用）。
 */
export function registerTenantRuntimeHooks(hooks: Partial<TenantRuntimeHooks>): void {
  tenantHooks = { ...tenantHooks, ...hooks }
}

/**
 * 绑定认证与会话运行时钩子（由 authStore 初始化时调用）。
 */
export function registerAuthRuntimeHooks(hooks: Partial<AuthRuntimeHooks>): void {
  authHooks = { ...authHooks, ...hooks }
}

/**
 * 重置传输层钩子与单飞锁（仅用于离线单测隔离）。
 */
export function resetRequestRuntime(): void {
  tenantHooks = { ...defaultTenantHooks }
  authHooks = { ...defaultAuthHooks }
  unauthorizedInFlight = false
  tenantUnavailableInFlight = false
  mallFallbackInFlight = false
}

/**
 * 生成短链路追踪 ID（写入 X-Trace-Id 与异常排查上下文）。
 */
export function generateTraceId(): string {
  const randomPart = Math.random().toString(16).slice(2, 10)
  const timePart = Date.now().toString(16)
  return `mp-${timePart}-${randomPart}`
}

function getConfiguredApiBaseUrl(override?: string): string {
  const raw = override !== undefined ? override : (import.meta.env.VITE_API_BASE_URL ?? '')
  return raw.trim().replace(/\/+$/, '')
}

/**
 * 解析双端 API 请求地址：
 * 外链/预签名直链原样透传；H5 保持相对路径走同源代理；微信小程序端拼接 VITE_API_BASE_URL。
 */
export function resolveApiUrl(url: string, apiBaseUrl?: string): string {
  const trimmed = url.trim()
  if (ABSOLUTE_URL_REGEX.test(trimmed)) {
    return trimmed
  }
  const normalizedPath = trimmed.startsWith('/') ? trimmed : `/${trimmed}`
  if (!isWechatMiniProgram()) {
    return normalizedPath
  }
  const baseUrl = getConfiguredApiBaseUrl(apiBaseUrl)
  return baseUrl ? `${baseUrl}${normalizedPath}` : normalizedPath
}

/**
 * 解析双端媒体与头像地址（与 API 规则对称，空串安全兜底）。
 */
export function resolveMediaUrl(url?: string | null, apiBaseUrl?: string): string {
  const trimmed = (url ?? '').trim()
  if (!trimmed) {
    return ''
  }
  return resolveApiUrl(trimmed, apiBaseUrl)
}

function buildRequestHeaders(options: {
  skipAuth?: boolean
  extra?: Record<string, string>
  traceId: string
  includeJsonContentType: boolean
}): Record<string, string> {
  const headers: Record<string, string> = {
    'X-Tenant-Id': tenantHooks.getEffectiveTenantId() || '0',
    'X-Trace-Id': options.traceId,
  }
  if (options.includeJsonContentType) {
    headers['Content-Type'] = 'application/json'
  }
  // 严格发送裸 satoken-app 令牌值，严禁拼接 Bearer 前缀
  if (!options.skipAuth) {
    const token = authHooks.getTokenValue().trim()
    if (token) {
      headers['satoken-app'] = token
    }
  }
  const mpAppId = getMiniProgramAppId()
  if (mpAppId) {
    headers['X-Mp-App-Id'] = mpAppId
  }
  if (options.extra) {
    Object.assign(headers, options.extra)
  }
  return headers
}

function runSingleFlight(
  flagGetter: () => boolean,
  flagSetter: (value: boolean) => void,
  action: () => void | Promise<void>,
): void {
  if (flagGetter()) {
    return
  }
  flagSetter(true)
  Promise.resolve()
    .then(action)
    .finally(() => {
      flagSetter(false)
    })
}

function dispatchLayeredError(error: AppApiError, skipErrorHandler?: boolean): void {
  if (skipErrorHandler) {
    return
  }
  const payload: ErrorNoticePayload = {
    code: error.code,
    msg: error.msg,
    traceId: error.traceId,
  }
  if (
    error.httpStatus === APP_ERROR_CODES.UNAUTHORIZED
    || error.code === APP_ERROR_CODES.UNAUTHORIZED
    || error.code === APP_ERROR_CODES.MEMBER_DISABLED
  ) {
    runSingleFlight(
      () => unauthorizedInFlight,
      value => (unauthorizedInFlight = value),
      () => authHooks.handleUnauthorized(payload),
    )
    return
  }
  if (error.code === APP_ERROR_CODES.TENANT_UNAVAILABLE) {
    runSingleFlight(
      () => tenantUnavailableInFlight,
      value => (tenantUnavailableInFlight = value),
      () => tenantHooks.handleTenantUnavailable(payload),
    )
    return
  }
  if (BOOT_FATAL_ERROR_CODES.has(error.code)) {
    Promise.resolve(tenantHooks.handleBootFatalError(payload))
    return
  }
  if (error.code === APP_ERROR_CODES.MALL_EXTENSION_NOT_GRANTED) {
    runSingleFlight(
      () => mallFallbackInFlight,
      value => (mallFallbackInFlight = value),
      () => tenantHooks.handleMallNotGranted(payload),
    )
  }
}

function isResultEnvelope(value: unknown): value is Result<unknown> {
  return Boolean(value) && typeof value === 'object' && 'code' in (value as Record<string, unknown>)
}

function unwrapEnvelope<T>(
  statusCode: number,
  rawBody: unknown,
  fallbackTraceId: string,
  skipErrorHandler?: boolean,
): T {
  const envelope = isResultEnvelope(rawBody) ? rawBody : null
  const traceId = envelope?.traceId || fallbackTraceId

  if (statusCode === APP_ERROR_CODES.UNAUTHORIZED) {
    const error = new AppApiError({
      code: envelope?.code ?? APP_ERROR_CODES.UNAUTHORIZED,
      msg: envelope?.msg || '登录已失效，请重新登录',
      traceId,
      data: envelope?.data,
      httpStatus: statusCode,
    })
    dispatchLayeredError(error, skipErrorHandler)
    throw error
  }

  if (envelope) {
    if (statusCode >= 200 && statusCode < 300 && envelope.code === 200) {
      return envelope.data as T
    }
    const error = new AppApiError({
      code: envelope.code,
      msg: envelope.msg || `请求失败（${envelope.code}）`,
      traceId,
      data: envelope.data,
      httpStatus: statusCode,
    })
    dispatchLayeredError(error, skipErrorHandler)
    throw error
  }

  if (statusCode >= 200 && statusCode < 300) {
    return rawBody as T
  }

  const error = new AppApiError({
    code: statusCode,
    msg: `网络服务异常（HTTP ${statusCode}）`,
    traceId,
    httpStatus: statusCode,
  })
  dispatchLayeredError(error, skipErrorHandler)
  throw error
}

/**
 * 发起统一 JSON HTTP 请求并解包 Result<T>。
 */
export function request<T>(options: RequestOptions): Promise<T> {
  const traceId = options.header?.['X-Trace-Id'] || generateTraceId()
  const finalUrl = resolveApiUrl(options.url, options.apiBaseUrl)
  const header = buildRequestHeaders({
    skipAuth: options.skipAuth,
    extra: options.header,
    traceId,
    includeJsonContentType: options.method !== 'GET',
  })

  return new Promise<T>((resolve, reject) => {
    uni.request({
      url: finalUrl,
      method: options.method ?? 'GET',
      data: options.data as string | AnyObject | ArrayBuffer | undefined,
      header,
      timeout: options.timeout ?? DEFAULT_TIMEOUT,
      success: (res) => {
        try {
          resolve(unwrapEnvelope<T>(res.statusCode, res.data, traceId, options.skipErrorHandler))
        }
        catch (err) {
          reject(err)
        }
      },
      fail: (err) => {
        reject(new AppApiError({
          code: -1,
          msg: err?.errMsg || '网络连接失败，请稍后重试',
          traceId,
        }))
      },
    })
  })
}

/**
 * 发起统一 multipart 文件上传（复用请求头注入、Result<T> 解析与错码分层兜底）。
 */
export function uploadFile<T>(options: UploadFileOptions): Promise<T> {
  const traceId = options.header?.['X-Trace-Id'] || generateTraceId()
  const finalUrl = resolveApiUrl(options.url, options.apiBaseUrl)
  const header = buildRequestHeaders({
    skipAuth: options.skipAuth,
    extra: options.header,
    traceId,
    includeJsonContentType: false,
  })

  return new Promise<T>((resolve, reject) => {
    uni.uploadFile({
      url: finalUrl,
      filePath: options.filePath,
      name: options.name ?? 'file',
      formData: options.formData,
      header,
      timeout: options.timeout ?? DEFAULT_TIMEOUT,
      success: (res) => {
        let parsed: unknown = res.data
        if (typeof res.data === 'string') {
          try {
            parsed = JSON.parse(res.data)
          }
          catch {
            reject(new AppApiError({
              code: res.statusCode || -1,
              msg: '上传响应解析失败',
              traceId,
              httpStatus: res.statusCode,
            }))
            return
          }
        }
        try {
          resolve(unwrapEnvelope<T>(res.statusCode, parsed, traceId, options.skipErrorHandler))
        }
        catch (err) {
          reject(err)
        }
      },
      fail: (err) => {
        reject(new AppApiError({
          code: -1,
          msg: err?.errMsg || '文件上传失败，请稍后重试',
          traceId,
        }))
      },
    })
  })
}
