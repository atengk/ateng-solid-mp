/**
 * 门店上下文、紧凑 scene 解码与单活切店清态离线行为单测。
 *
 * @author Ateng
 * @since 2026-12-25
 */

import { setActivePinia } from 'pinia'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { resetRequestRuntime } from '@/api/request'
import { APP_ERROR_CODES } from '@/api/types'
import { createUniPinia } from '@/stores/pinia'
import { useAuthStore } from '@/stores/auth'
import { registerCartLifecycleHooks, resetSessionHooks } from '@/stores/session-hooks'
import { useTenantStore } from '@/stores/tenant'
import { setPlatformOverrideForTest } from '@/utils/platform'
import { parseCompactScene, parseEntrySceneAndQuery } from '@/utils/scene'
import { fakeUniState } from './setup/uni-mock'

function bootConfigResponse(overrides: Record<string, unknown> = {}) {
  return {
    statusCode: 200,
    data: {
      code: 200,
      msg: 'ok',
      timestamp: Date.now(),
      success: true,
      data: {
        tenantEnabled: true,
        effectiveTenantId: '1001',
        tenantName: '星光旗舰店',
        clientMode: 'PLATFORM_AGGREGATED',
        wechatMpEnabled: true,
        smsLoginEnabled: true,
        mallEnabled: true,
        mockLoginEnabled: true,
        publicTenantListEnabled: true,
        ...overrides,
      },
    },
  }
}

describe('stores/tenant 启动引导与单活切店清态', () => {
  beforeEach(() => {
    fakeUniState.reset()
    resetRequestRuntime()
    resetSessionHooks()
    setPlatformOverrideForTest('H5')
    setActivePinia(createUniPinia())
  })

  it('正确解码微信紧凑 scene（t/p/c）与 H5 search/hash 参数', () => {
    expect(parseCompactScene(encodeURIComponent('t=1001&p=2002&c=3003'))).toEqual({
      tenantId: '1001',
      spuId: '2002',
      categoryId: '3003',
    })

    expect(
      parseEntrySceneAndQuery(
        { query: { scene: 't%3D888%26p%3D999' } },
        '?tenantId=111&categoryId=222',
        '#/pages/home/index?categoryId=333',
      ),
    ).toEqual({
      tenantId: '888',
      spuId: '999',
      categoryId: '333',
    })
  })

  it('扫码跨店直入时静默清空旧登录态与购物车并切换新门店', async () => {
    const clearCart = vi.fn()
    registerCartLifecycleHooks({ clearCart })

    const authStore = useAuthStore()
    const tenantStore = useTenantStore()
    tenantStore.effectiveTenantId = '1001'
    authStore.tokenValue = 'old-session-token'

    fakeUniState.requestHandler = () => bootConfigResponse({
      effectiveTenantId: '2002',
      tenantName: '云栖概念店',
    })

    const ok = await tenantStore.bootstrap({
      launchOptions: { query: { scene: 't=2002&p=5005' } },
    })

    expect(ok).toBe(true)
    expect(authStore.isLoggedIn).toBe(false)
    expect(clearCart).toHaveBeenCalled()
    expect(tenantStore.effectiveTenantId).toBe('2002')
    expect(tenantStore.tenantName).toBe('云栖概念店')
    expect(tenantStore.pendingEntryTarget?.spuId).toBe('5005')
  })

  it('主动切店：取消二次确认保持原状，确认后注销旧会话并清购物车', async () => {
    const clearCart = vi.fn()
    registerCartLifecycleHooks({ clearCart })

    const authStore = useAuthStore()
    const tenantStore = useTenantStore()
    tenantStore.effectiveTenantId = '1001'
    tenantStore.bootStatus = 'ready'
    authStore.tokenValue = 'active-token'

    fakeUniState.modalConfirmResult = false
    const cancelled = await tenantStore.switchStore('3003', { confirmWhenLoggedIn: true })
    expect(cancelled).toBe(false)
    expect(authStore.isLoggedIn).toBe(true)
    expect(tenantStore.effectiveTenantId).toBe('1001')

    fakeUniState.modalConfirmResult = true
    fakeUniState.requestHandler = (call) => {
      if (call.url.includes('/app/auth/logout')) {
        return { statusCode: 200, data: { code: 200, msg: 'ok', data: null, success: true } }
      }
      return bootConfigResponse({ effectiveTenantId: '3003', tenantName: '西湖分店', mallEnabled: false })
    }

    const switched = await tenantStore.switchStore('3003', { confirmWhenLoggedIn: true })
    expect(switched).toBe(true)
    expect(authStore.isLoggedIn).toBe(false)
    expect(clearCart).toHaveBeenCalled()
    expect(tenantStore.effectiveTenantId).toBe('3003')
    expect(tenantStore.mallEnabled).toBe(false)
    expect(fakeUniState.navigationCalls.some(item => item.type === 'switchTab' && item.url === '/pages/home/index')).toBe(true)
  })

  it.each([
    APP_ERROR_CODES.CLIENT_NOT_FOUND,
    APP_ERROR_CODES.CLIENT_DISABLED,
    APP_ERROR_CODES.CLIENT_TENANT_MISMATCH,
    APP_ERROR_CODES.MEMBER_EXTENSION_NOT_GRANTED,
  ])('引导致命错码 %i 进入 SERVICE_UNAVAILABLE 兜底态', async (errorCode) => {
    const tenantStore = useTenantStore()
    fakeUniState.requestHandler = () => ({
      statusCode: 200,
      data: { code: errorCode, msg: '服务配置不可用', data: null, traceId: `trace-${errorCode}` },
    })

    const ok = await tenantStore.bootstrap()
    expect(ok).toBe(false)
    expect(tenantStore.bootStatus).toBe('error')
    expect(tenantStore.bootError?.kind).toBe('SERVICE_UNAVAILABLE')
    expect(tenantStore.bootError?.code).toBe(errorCode)
    expect(tenantStore.bootError?.traceId).toBe(`trace-${errorCode}`)
  })
})
