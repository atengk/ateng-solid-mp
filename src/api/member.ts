/**
 * C 端会员认证与个人中心 12 项强类型手写契约（1:1 对齐后端 /app/auth/** 与 /app/member/**）。
 * 所有雪花主键与 tenantId 一律声明为 string。
 *
 * @author Ateng
 * @since 2026-12-25
 */

import { request, uploadFile } from './request'

export type MemberClientMode = 'STANDALONE' | 'PLATFORM_AGGREGATED' | ''
export type SmsCodeScene = 'LOGIN' | 'BIND_PHONE'
export type MemberDeviceType = 'H5' | 'MP-WEIXIN'
export type MemberGender = 0 | 1 | 2

/**
 * 对应后端 MemberBootConfigDTO（9 字段零密钥公开配置）。
 */
export interface MemberBootConfigDTO {
  tenantEnabled: boolean
  effectiveTenantId: string
  tenantName: string
  clientMode: MemberClientMode
  wechatMpEnabled: boolean
  smsLoginEnabled: boolean
  mallEnabled: boolean
  mockLoginEnabled: boolean
  publicTenantListEnabled: boolean
}

/**
 * 对应后端 TenantSummaryDTO（公开门店选择器最小摘要）。
 */
export interface TenantSummaryDTO {
  tenantId: string
  tenantCode: string
  tenantName: string
}

/**
 * 对应后端 MemberLoginVO（@JsonProperty("isNewMember")）。
 */
export interface MemberLoginVO {
  tokenName: string
  tokenValue: string
  expireIn: number
  memberId: string
  memberNo: string
  nickname: string
  avatarUrl?: string | null
  phoneBound: boolean
  isNewMember: boolean
}

/**
 * 对应后端 MemberSmsSendVO。
 */
export interface MemberSmsSendVO {
  cooldownSeconds: number
  expireSeconds: number
}

/**
 * 对应后端 MemberProfileVO（仅返回脱敏手机号 phoneMasked，严禁明文回传）。
 */
export interface MemberProfileVO {
  memberId: string
  memberNo: string
  nickname: string
  avatarUrl?: string | null
  gender?: MemberGender | null
  phoneMasked?: string | null
  phoneBound: boolean
  registerChannel: string
  createTime: string
}

/**
 * 对应后端 MemberAvatarUploadVO。
 */
export interface MemberAvatarUploadVO {
  avatarKey: string
  avatarUrl: string
}

export interface WxMpLoginRequest {
  jsCode: string
  phoneCode?: string
  appId?: string
}

export interface SmsSendRequest {
  phone: string
  scene?: SmsCodeScene
}

export interface SmsLoginRequest {
  phone: string
  code: string
  deviceType?: MemberDeviceType
}

export interface MockLoginRequest {
  phone?: string
  nickname?: string
  openId?: string
  appId?: string
}

export interface MemberProfileUpdateRequest {
  nickname?: string
  gender?: MemberGender
  avatarUrl?: string
}

export interface MemberBindWxPhoneRequest {
  phoneCode: string
  appId?: string
}

export interface MemberBindPhoneRequest {
  phone: string
  code: string
}

function normalizeStringId(value: unknown, fallback = '0'): string {
  if (value == null) {
    return fallback
  }
  const text = String(value).trim()
  return text || fallback
}

/**
 * 获取 C 端启动引导配置（GET /app/auth/boot-config）。
 */
export async function getBootConfig(appId?: string): Promise<MemberBootConfigDTO> {
  const query = appId ? `?appId=${encodeURIComponent(appId)}` : ''
  const data = await request<MemberBootConfigDTO>({
    url: `/app/auth/boot-config${query}`,
    method: 'GET',
    skipAuth: true,
    skipErrorHandler: true,
  })
  return {
    ...data,
    effectiveTenantId: normalizeStringId(data?.effectiveTenantId, '0'),
    tenantName: data?.tenantName ?? '',
    clientMode: data?.clientMode ?? '',
    tenantEnabled: Boolean(data?.tenantEnabled),
    wechatMpEnabled: Boolean(data?.wechatMpEnabled),
    smsLoginEnabled: Boolean(data?.smsLoginEnabled),
    mallEnabled: Boolean(data?.mallEnabled),
    mockLoginEnabled: Boolean(data?.mockLoginEnabled),
    publicTenantListEnabled: Boolean(data?.publicTenantListEnabled),
  }
}

/**
 * 查询可用公开门店列表（GET /app/auth/tenants）。
 */
export async function listPublicTenants(keyword?: string): Promise<TenantSummaryDTO[]> {
  const trimmed = keyword?.trim()
  const query = trimmed ? `?keyword=${encodeURIComponent(trimmed)}` : ''
  const records = await request<TenantSummaryDTO[]>({
    url: `/app/auth/tenants${query}`,
    method: 'GET',
    skipAuth: true,
  })
  if (!Array.isArray(records)) {
    return []
  }
  return records.map(item => ({
    tenantId: normalizeStringId(item.tenantId, ''),
    tenantCode: item.tenantCode ?? '',
    tenantName: item.tenantName ?? '',
  }))
}

/**
 * 微信小程序静默或手机号一键登录（POST /app/auth/wx-mp/login）。
 */
export async function loginByWechatMp(payload: WxMpLoginRequest): Promise<MemberLoginVO> {
  const data = await request<MemberLoginVO>({
    url: '/app/auth/wx-mp/login',
    method: 'POST',
    data: payload,
    skipAuth: true,
  })
  return {
    ...data,
    memberId: normalizeStringId(data.memberId, ''),
  }
}

/**
 * 发送 C 端一次性短信验证码（POST /app/auth/sms/send）。
 */
export function sendSmsCode(payload: SmsSendRequest): Promise<MemberSmsSendVO> {
  return request<MemberSmsSendVO>({
    url: '/app/auth/sms/send',
    method: 'POST',
    data: payload,
    skipAuth: true,
  })
}

/**
 * C 端短信验证码登录（POST /app/auth/sms/login）。
 */
export async function loginBySms(payload: SmsLoginRequest): Promise<MemberLoginVO> {
  const data = await request<MemberLoginVO>({
    url: '/app/auth/sms/login',
    method: 'POST',
    data: payload,
    skipAuth: true,
  })
  return {
    ...data,
    memberId: normalizeStringId(data.memberId, ''),
  }
}

/**
 * 非生产环境 C 端演示模拟登录（POST /app/auth/mock/login）。
 */
export async function loginByMock(payload: MockLoginRequest = {}): Promise<MemberLoginVO> {
  const data = await request<MemberLoginVO>({
    url: '/app/auth/mock/login',
    method: 'POST',
    data: payload,
    skipAuth: true,
  })
  return {
    ...data,
    memberId: normalizeStringId(data.memberId, ''),
  }
}

/**
 * 注销当前设备持有的 satoken-app 会话（POST /app/auth/logout）。
 */
export function logoutMember(): Promise<void> {
  return request<void>({
    url: '/app/auth/logout',
    method: 'POST',
    skipErrorHandler: true,
  })
}

/**
 * 获取当前登录会员脱敏个人资料（GET /app/member/profile）。
 */
export async function getMemberProfile(): Promise<MemberProfileVO> {
  const data = await request<MemberProfileVO>({
    url: '/app/member/profile',
    method: 'GET',
  })
  return {
    ...data,
    memberId: normalizeStringId(data.memberId, ''),
  }
}

/**
 * 更新当前登录会员昵称、性别或合法头像地址（PUT /app/member/profile）。
 */
export async function updateMemberProfile(payload: MemberProfileUpdateRequest): Promise<MemberProfileVO> {
  const data = await request<MemberProfileVO>({
    url: '/app/member/profile',
    method: 'PUT',
    data: payload,
  })
  return {
    ...data,
    memberId: normalizeStringId(data.memberId, ''),
  }
}

/**
 * 上传当前登录会员头像（POST /app/member/avatar；后端上传事务内已直接落库）。
 */
export function uploadMemberAvatar(filePath: string): Promise<MemberAvatarUploadVO> {
  return uploadFile<MemberAvatarUploadVO>({
    url: '/app/member/avatar',
    filePath,
    name: 'file',
  })
}

/**
 * 微信手机号快速验证绑定或更换手机号（POST /app/member/bind-wx-phone）。
 */
export async function bindWechatPhone(payload: MemberBindWxPhoneRequest): Promise<MemberProfileVO> {
  const data = await request<MemberProfileVO>({
    url: '/app/member/bind-wx-phone',
    method: 'POST',
    data: payload,
  })
  return {
    ...data,
    memberId: normalizeStringId(data.memberId, ''),
  }
}

/**
 * 短信验证码绑定或更换手机号（POST /app/member/bind-phone）。
 */
export async function bindSmsPhone(payload: MemberBindPhoneRequest): Promise<MemberProfileVO> {
  const data = await request<MemberProfileVO>({
    url: '/app/member/bind-phone',
    method: 'POST',
    data: payload,
  })
  return {
    ...data,
    memberId: normalizeStringId(data.memberId, ''),
  }
}
