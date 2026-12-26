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

  it('扫码跨店直入时先按旧门店上下文注销远端会话与购物车再切换新门店', async () => {
    const clearCart = vi.fn()
    registerCartLifecycleHooks({ clearCart })

    const authStore = useAuthStore()
    const tenantStore = useTenantStore()
    tenantStore.effectiveTenantId = '1001'
    authStore.tokenValue = 'old-session-token'

    fakeUniState.requestHandler = (call) => {
      if (call.url.includes('/app/auth/logout')) {
        return { statusCode: 200, data: { code: 200, msg: 'ok', data: null, success: true } }
      }
      return bootConfigResponse({
        effectiveTenantId: '2002',
        tenantName: '云栖概念店',
      })
    }

    const ok = await tenantStore.bootstrap({
      launchOptions: { query: { scene: 't=2002&p=5005' } },
    })

    expect(ok).toBe(true)
    expect(authStore.isLoggedIn).toBe(false)
    expect(clearCart).toHaveBeenCalled()
    expect(tenantStore.effectiveTenantId).toBe('2002')
    expect(tenantStore.tenantName).toBe('云栖概念店')
    expect(tenantStore.pendingEntryTarget?.spuId).toBe('5005')
    expect(fakeUniState.requestCalls).toHaveLength(2)
    expect(fakeUniState.requestCalls[0]?.method).toBe('POST')
    expect(fakeUniState.requestCalls[0]?.url).toContain('/app/auth/logout')
    expect(fakeUniState.requestCalls[0]?.header?.['X-Tenant-Id']).toBe('1001')
    expect(fakeUniState.requestCalls[0]?.header?.['satoken-app']).toBe('old-session-token')
    expect(fakeUniState.requestCalls[1]?.method).toBe('GET')
    expect(fakeUniState.requestCalls[1]?.url).toContain('/app/auth/boot-config')
    expect(fakeUniState.requestCalls[1]?.header?.['X-Tenant-Id']).toBe('2002')
    expect(fakeUniState.requestCalls[1]?.header?.['satoken-app']).toBeUndefined()
  })

  it('扫码跨店直入时远端注销返 401 仍清态切换新门店且不跳转登录页', async () => {
    const clearCart = vi.fn()
    registerCartLifecycleHooks({ clearCart })

    const authStore = useAuthStore()
    const tenantStore = useTenantStore()
    tenantStore.effectiveTenantId = '1001'
    authStore.tokenValue = 'expired-session-token'

    fakeUniState.requestHandler = (call) => {
      if (call.url.includes('/app/auth/logout')) {
        return {
          statusCode: 401,
          data: { code: 401, msg: '登录已失效', data: null, success: false },
        }
      }
      return bootConfigResponse({
        effectiveTenantId: '2002',
        tenantName: '云栖概念店',
      })
    }

    const ok = await tenantStore.bootstrap({
      launchOptions: { query: { scene: 't=2002' } },
    })

    expect(ok).toBe(true)
    expect(authStore.isLoggedIn).toBe(false)
    expect(clearCart).toHaveBeenCalled()
    expect(tenantStore.effectiveTenantId).toBe('2002')
    expect(fakeUniState.navigationCalls.some(item => item.url.includes('/pages/auth/login'))).toBe(false)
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
