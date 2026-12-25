/**
 * 原生传输层离线行为单测（请求头注入、双端地址解析、traceId 透传与分层错码兜底）。
 *
 * @author Ateng
 * @since 2026-12-25
 */

import { beforeEach, describe, expect, it, vi } from 'vitest'
import {
  registerAuthRuntimeHooks,
  registerTenantRuntimeHooks,
  request,
  resetRequestRuntime,
  resolveApiUrl,
  resolveMediaUrl,
  uploadFile,
} from '@/api/request'
import { APP_ERROR_CODES, AppApiError } from '@/api/types'
import { setPlatformOverrideForTest } from '@/utils/platform'
import { fakeUniState } from './setup/uni-mock'

function okEnvelope(data: unknown, traceId = 'srv-trace-001') {
  return {
    statusCode: 200,
    data: {
      code: 200,
      msg: 'ok',
      data,
      timestamp: Date.now(),
      success: true,
      traceId,
    },
  }
}

describe('api/request 传输层与分层错码兜底', () => {
  beforeEach(() => {
    fakeUniState.reset()
    resetRequestRuntime()
    setPlatformOverrideForTest('H5')
  })

  it('注入裸 satoken-app、X-Tenant-Id、X-Trace-Id，且仅微信小程序端注入 X-Mp-App-Id', async () => {
    registerTenantRuntimeHooks({ getEffectiveTenantId: () => '10086' })
    registerAuthRuntimeHooks({ getTokenValue: () => 'raw-token-abc' })

    fakeUniState.requestHandler = () => okEnvelope({ ok: true })

    await request<{ ok: boolean }>({ url: '/app/member/profile', method: 'GET' })
    const h5Header = fakeUniState.requestCalls[0]?.header ?? {}
    expect(h5Header['satoken-app']).toBe('raw-token-abc')
    expect(h5Header['satoken-app']).not.toContain('Bearer ')
    expect(h5Header['X-Tenant-Id']).toBe('10086')
    expect(h5Header['X-Trace-Id']).toBeTruthy()
    expect(h5Header['X-Mp-App-Id']).toBeUndefined()

    setPlatformOverrideForTest('MP-WEIXIN')
    fakeUniState.miniProgramAppId = 'wx-demo-appid'
    await request<{ ok: boolean }>({
      url: '/app/member/profile',
      method: 'GET',
      apiBaseUrl: 'https://api.example.com/',
    })
    const mpCall = fakeUniState.requestCalls[1]
    expect(mpCall?.url).toBe('https://api.example.com/app/member/profile')
    expect(mpCall?.header?.['X-Mp-App-Id']).toBe('wx-demo-appid')
  })

  it('双端 URL 解析：外链透传、H5 保持相对路径、微信小程序拼接后端基址', () => {
    setPlatformOverrideForTest('H5')
    expect(resolveApiUrl('/app/auth/boot-config')).toBe('/app/auth/boot-config')
    expect(resolveMediaUrl('https://cdn.example.com/avatar.png')).toBe('https://cdn.example.com/avatar.png')

    setPlatformOverrideForTest('MP-WEIXIN')
    expect(resolveApiUrl('/app/auth/boot-config', 'http://127.0.0.1:28100/')).toBe('http://127.0.0.1:28100/app/auth/boot-config')
    expect(resolveMediaUrl('/storage/local/download?key=a', 'http://127.0.0.1:28100')).toBe('http://127.0.0.1:28100/storage/local/download?key=a')
    expect(resolveMediaUrl('')).toBe('')
  })

  it('uploadFile 复用请求头并完整保留 AppApiError 的 traceId', async () => {
    registerTenantRuntimeHooks({ getEffectiveTenantId: () => '2001' })
    registerAuthRuntimeHooks({ getTokenValue: () => 'upload-token' })
    fakeUniState.uploadHandler = () => ({
      statusCode: 200,
      data: JSON.stringify({
        code: 400,
        msg: '文件格式不受支持',
        data: null,
        timestamp: Date.now(),
        success: false,
        traceId: 'trace-upload-err',
      }),
    })

    await expect(
      uploadFile({ url: '/app/member/avatar', filePath: 'tmp/bad.txt' }),
    ).rejects.toMatchObject({
      code: 400,
      msg: '文件格式不受支持',
      traceId: 'trace-upload-err',
    })

    const header = fakeUniState.uploadCalls[0]?.header ?? {}
    expect(header['satoken-app']).toBe('upload-token')
    expect(header['X-Tenant-Id']).toBe('2001')
  })

  it('并发 401/127002 单飞触发 handleUnauthorized，101005 仅触发门店不可用且不跳登录', async () => {
    const onUnauthorized = vi.fn()
    const onTenantUnavailable = vi.fn()
    registerAuthRuntimeHooks({ handleUnauthorized: onUnauthorized })
    registerTenantRuntimeHooks({ handleTenantUnavailable: onTenantUnavailable })

    fakeUniState.requestHandler = () => ({
      statusCode: 401,
      data: { code: APP_ERROR_CODES.UNAUTHORIZED, msg: '令牌失效', data: null, traceId: 't-401' },
    })

    await Promise.allSettled([
      request({ url: '/app/member/profile' }),
      request({ url: '/app/member/profile' }),
    ])
    expect(onUnauthorized).toHaveBeenCalledTimes(1)
    expect(onTenantUnavailable).not.toHaveBeenCalled()

    onUnauthorized.mockClear()
    fakeUniState.requestHandler = () => ({
      statusCode: 200,
      data: { code: APP_ERROR_CODES.MEMBER_DISABLED, msg: '账号停用', data: null, traceId: 't-127002' },
    })
    await expect(request({ url: '/app/member/profile' })).rejects.toBeInstanceOf(AppApiError)
    await Promise.resolve()
    expect(onUnauthorized).toHaveBeenCalledTimes(1)

    onUnauthorized.mockClear()
    fakeUniState.requestHandler = () => ({
      statusCode: 200,
      data: { code: APP_ERROR_CODES.TENANT_UNAVAILABLE, msg: '门店停用', data: null, traceId: 't-101005' },
    })
    await expect(request({ url: '/app/member/profile' })).rejects.toMatchObject({
      code: APP_ERROR_CODES.TENANT_UNAVAILABLE,
      traceId: 't-101005',
    })
    await Promise.resolve()
    expect(onTenantUnavailable).toHaveBeenCalledTimes(1)
    expect(onUnauthorized).not.toHaveBeenCalled()
  })

  it('128001 触发 handleMallNotGranted 降级回调', async () => {
    const onMallOff = vi.fn()
    registerTenantRuntimeHooks({ handleMallNotGranted: onMallOff })

    fakeUniState.requestHandler = () => ({
      statusCode: 200,
      data: {
        code: APP_ERROR_CODES.MALL_EXTENSION_NOT_GRANTED,
        msg: '当前门店未开通商城服务',
        data: null,
        traceId: 't-128001',
      },
    })

    await expect(request({ url: '/app/mall/public/home' })).rejects.toMatchObject({
      code: APP_ERROR_CODES.MALL_EXTENSION_NOT_GRANTED,
    })
    await Promise.resolve()
    expect(onMallOff).toHaveBeenCalledTimes(1)
  })
})
