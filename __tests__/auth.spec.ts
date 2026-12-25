/**
 * 会员认证状态机离线行为单测（防嵌套回跳、条件刷新购物车、双模式回跳与头像局部直刷）。
 *
 * @author Ateng
 * @since 2026-12-25
 */

import { setActivePinia } from 'pinia'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { MemberLoginVO, MemberProfileVO } from '@/api/member'
import { resetRequestRuntime } from '@/api/request'
import { createUniPinia } from '@/stores/pinia'
import { useAuthStore } from '@/stores/auth'
import { registerCartLifecycleHooks, resetSessionHooks } from '@/stores/session-hooks'
import { useTenantStore } from '@/stores/tenant'
import { setPlatformOverrideForTest } from '@/utils/platform'
import { fakeUniState } from './setup/uni-mock'

const mockLoginVo: MemberLoginVO = {
  tokenName: 'satoken-app',
  tokenValue: 'new-member-token',
  expireIn: 3600,
  memberId: '900000000000000001',
  memberNo: 'M20261225001',
  nickname: '测试会员',
  avatarUrl: '',
  phoneBound: false,
  isNewMember: true,
}

const mockProfileVo: MemberProfileVO = {
  memberId: '900000000000000001',
  memberNo: 'M20261225001',
  nickname: '测试会员',
  avatarUrl: 'https://cdn.example.com/old.png',
  gender: 2,
  phoneMasked: '138****0000',
  phoneBound: true,
  registerChannel: 'MOCK',
  createTime: '2026-12-25 10:00:00',
}

describe('stores/auth 认证状态机与回跳治理', () => {
  beforeEach(() => {
    fakeUniState.reset()
    resetRequestRuntime()
    resetSessionHooks()
    setPlatformOverrideForTest('H5')
    setActivePinia(createUniPinia())
  })

  it('ensureLogin 记录业务页回跳并过滤登录页防嵌套', () => {
    const authStore = useAuthStore()
    const allowed = authStore.ensureLogin({ path: '/pages-member/profile/index', isTabBar: false })
    expect(allowed).toBe(false)
    expect(authStore.redirectTarget).toEqual({
      path: '/pages-member/profile/index',
      isTabBar: false,
    })

    // 再次从登录页触发不得覆盖原业务回跳目标
    authStore.setRedirectTarget({ path: '/pages/auth/login?from=retry', isTabBar: false })
    expect(authStore.redirectTarget?.path).toBe('/pages-member/profile/index')
  })

  it('applyLoginResult 仅在 mallEnabled=true 时刷新购物车并按 isTabBar 分流回跳', async () => {
    const fetchCart = vi.fn(async () => {})
    registerCartLifecycleHooks({ fetchCart })

    fakeUniState.requestHandler = () => ({
      statusCode: 200,
      data: { code: 200, msg: 'ok', data: mockProfileVo, success: true },
    })

    const tenantStore = useTenantStore()
    const authStore = useAuthStore()

    tenantStore.mallEnabled = false
    authStore.setRedirectTarget({ path: '/pages-member/profile/index', isTabBar: false })
    await authStore.applyLoginResult(mockLoginVo)

    expect(authStore.tokenValue).toBe('new-member-token')
    expect(fetchCart).not.toHaveBeenCalled()
    expect(fakeUniState.navigationCalls.at(-1)).toEqual({
      type: 'redirectTo',
      url: '/pages-member/profile/index',
    })

    fakeUniState.navigationCalls.length = 0
    tenantStore.mallEnabled = true
    authStore.setRedirectTarget({ path: '/pages/mine/index', isTabBar: true })
    await authStore.applyLoginResult(mockLoginVo)

    expect(fetchCart).toHaveBeenCalledTimes(1)
    expect(fakeUniState.navigationCalls.at(-1)).toEqual({
      type: 'switchTab',
      url: '/pages/mine/index',
    })
  })

  it('patchProfileLocal 仅局部刷新头像且不发起 PUT 请求', () => {
    const authStore = useAuthStore()
    authStore.profile = { ...mockProfileVo }
    authStore.patchProfileLocal({ avatarUrl: 'https://cdn.example.com/new.png' })

    expect(authStore.profile.avatarUrl).toBe('https://cdn.example.com/new.png')
    expect(fakeUniState.requestCalls).toHaveLength(0)
  })

  it('logout 注销并清空令牌、资料与购物车', async () => {
    const clearCart = vi.fn()
    registerCartLifecycleHooks({ clearCart })

    const authStore = useAuthStore()
    authStore.tokenValue = 'active-token'
    authStore.profile = { ...mockProfileVo }
    fakeUniState.requestHandler = () => ({
      statusCode: 200,
      data: { code: 200, msg: 'ok', data: null, success: true },
    })

    await authStore.logout(true)

    expect(authStore.isLoggedIn).toBe(false)
    expect(authStore.profile).toBeNull()
    expect(clearCart).toHaveBeenCalledTimes(1)
  })
})
