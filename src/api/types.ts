/**
 * C 端统一响应信封、分页契约、业务异常类与错误码常量（1:1 对齐后端 /app/** 协议）。
 *
 * @author Ateng
 * @since 2026-12-25
 */

export interface Result<T> {
  code: number
  msg: string
  data: T
  timestamp: number
  success: boolean
  traceId?: string
}

export interface PageSortItem {
  property: string
  direction: 'ASC' | 'DESC'
}

export interface PageQuery {
  current?: number
  size?: number
  sorts?: PageSortItem[]
}

export interface PageResult<T> {
  records: T[]
  total: number
  size: number
  current: number
  pages: number
}

/**
 * 前端统一业务与传输异常对象，完整透传后端 traceId 便于排障。
 */
export class AppApiError extends Error {
  readonly code: number
  readonly msg: string
  readonly traceId?: string
  readonly data?: unknown
  readonly httpStatus?: number

  constructor(options: {
    code: number
    msg: string
    traceId?: string
    data?: unknown
    httpStatus?: number
  }) {
    super(options.msg || `请求失败（${options.code}）`)
    this.name = 'AppApiError'
    this.code = options.code
    this.msg = options.msg || `请求失败（${options.code}）`
    this.traceId = options.traceId
    this.data = options.data
    this.httpStatus = options.httpStatus
  }
}

/**
 * C 端关键分层处置业务错误码（与后端 ExtMemberResultCode / 租户与商城码段严格对齐）。
 */
export const APP_ERROR_CODES = {
  UNAUTHORIZED: 401,
  TENANT_UNAVAILABLE: 101005,
  MEMBER_DISABLED: 127002,
  PHONE_ALREADY_BOUND: 127003,
  CLIENT_NOT_FOUND: 127005,
  CLIENT_DISABLED: 127006,
  CLIENT_TENANT_MISMATCH: 127008,
  MOCK_LOGIN_DISABLED: 127021,
  PUBLIC_TENANT_LIST_DISABLED: 127022,
  MEMBER_EXTENSION_NOT_GRANTED: 127023,
  MALL_EXTENSION_NOT_GRANTED: 128001,
  ORDER_PRICE_CHANGED: 128023,
  ORDER_DUPLICATE_SUBMIT: 128024,
  ORDER_TIMEOUT_CLOSED: 128025,
  ORDER_HAS_ACTIVE_AFTER_SALE: 128026,
  AFTER_SALE_DUPLICATE: 128031,
  AFTER_SALE_WINDOW_EXPIRED: 128032,
  AFTER_SALE_STATE_NOT_ALLOWED: 128033,
  AFTER_SALE_EVIDENCE_INVALID: 128034,
} as const

/**
 * 启动期与终端应用配置相关的致命错误码（须切全屏服务不可用兜底视图）。
 */
export const BOOT_FATAL_ERROR_CODES: ReadonlySet<number> = new Set([
  APP_ERROR_CODES.CLIENT_NOT_FOUND,
  APP_ERROR_CODES.CLIENT_DISABLED,
  APP_ERROR_CODES.CLIENT_TENANT_MISMATCH,
  APP_ERROR_CODES.MEMBER_EXTENSION_NOT_GRANTED,
])
