/**
 * C 端会员认证会话、防嵌套回跳与个人资料状态机。
 *
 * @author Ateng
 * @since 2026-12-25
 */

import { defineStore } from 'pinia'
import { computed, ref } from 'vue'
import {
  getMemberProfile,
  logoutMember,

} from '@/api/member'
import type { MemberLoginVO, MemberProfileVO } from '@/api/member'
import { registerAuthRuntimeHooks } from '@/api/request'
import type { ErrorNoticePayload } from '@/api/request'
import { APP_ERROR_CODES } from '@/api/types'
import {
  getCurrentRouteTarget,
  HOME_PAGE_PATH,
  LOGIN_PAGE_PATH,
  normalizeRoutePath,

  stripQuery,
} from '@/tabbar/config'
import type { RouteRedirectTarget } from '@/tabbar/config'
import { getCartLifecycleHooks, registerAuthSessionBridge } from './session-hooks'
import { useTenantStore } from './tenant'

function isLoginRoute(rawPath: string): boolean {
  return stripQuery(rawPath) === LOGIN_PAGE_PATH
}

export const useAuthStore = defineStore(
  'auth',
  () => {
    const tokenValue = ref<string>('')
    const expireAt = ref<number>(0)
    const profile = ref<MemberProfileVO | null>(null)
    const redirectTarget = ref<RouteRedirectTarget | null>(null)
    const profileLoading = ref<boolean>(false)

    let logoutInFlight: Promise<void> | null = null

    const isLoggedIn = computed(() => Boolean(tokenValue.value.trim()))

    function setRedirectTarget(target?: RouteRedirectTarget | null): void {
      if (!target?.path) {
        return
      }
      const normalized = normalizeRoutePath(target.path)
      if (!normalized || isLoginRoute(normalized)) {
        return
      }
      redirectTarget.value = {
        path: normalized,
        isTabBar: target.isTabBar,
      }
    }

    function clearRedirectTarget(): void {
      redirectTarget.value = null
    }

    function clearLocalAuth(): void {
      tokenValue.value = ''
      expireAt.value = 0
      profile.value = null
    }

    /**
     * 校验登录态：游客态记录非登录页回跳路径并跳转登录页，返回 false 阻断后续受保护动作。
     */
    function ensureLogin(target?: RouteRedirectTarget): boolean {
      if (isLoggedIn.value) {
        return true
      }
      const resolvedTarget = target ?? getCurrentRouteTarget()
      setRedirectTarget(resolvedTarget)
      uni.navigateTo({ url: LOGIN_PAGE_PATH })
      return false
    }

    /**
     * 拉取当前会员脱敏资料。
     */
    async function fetchProfile(): Promise<MemberProfileVO | null> {
      if (!isLoggedIn.value) {
        profile.value = null
        return null
      }
      profileLoading.value = true
      try {
        const data = await getMemberProfile()
        profile.value = data
        return data
      }
      catch {
        return profile.value
      }
      finally {
        profileLoading.value = false
      }
    }

    /**
     * 直接局部刷新本地资料（用于头像上传事务已落库后免重复调更新接口）。
     */
    function patchProfileLocal(partial: Partial<MemberProfileVO>): void {
      if (!profile.value) {
        return
      }
      profile.value = {
        ...profile.value,
        ...partial,
      }
    }

    function navigateAfterLogin(): void {
      const target = redirectTarget.value
      redirectTarget.value = null
      if (!target || isLoginRoute(target.path)) {
        uni.switchTab({ url: HOME_PAGE_PATH })
        return
      }
      if (target.isTabBar) {
        uni.switchTab({ url: stripQuery(target.path) })
      }
      else {
        uni.redirectTo({ url: target.path })
      }
    }

    /**
     * 应用登录响应：持久化令牌、并发刷新资料与（仅商城开启时）购物车，并执行双模式回跳。
     */
    async function applyLoginResult(
      vo: MemberLoginVO,
      options: { skipRedirect?: boolean } = {},
    ): Promise<void> {
      tokenValue.value = (vo.tokenValue ?? '').trim()
      expireAt.value = vo.expireIn > 0 ? Date.now() + vo.expireIn * 1000 : 0

      // 先以登录返回的基础字段预填展示，避免页面跳转前短暂闪空
      profile.value = {
        memberId: vo.memberId,
        memberNo: vo.memberNo,
        nickname: vo.nickname,
        avatarUrl: vo.avatarUrl ?? '',
        phoneBound: Boolean(vo.phoneBound),
        registerChannel: '',
        createTime: '',
      }

      const tenantStore = useTenantStore()
      const tasks: Promise<unknown>[] = [fetchProfile()]
      if (tenantStore.mallEnabled) {
        tasks.push(getCartLifecycleHooks().fetchCart())
      }
      await Promise.allSettled(tasks)

      if (!options.skipRedirect) {
        navigateAfterLogin()
      }
    }

    /**
     * 主动退出登录或切店注销（单飞防重；远端失败不阻断本地会话与购物车清理）。
     */
    function logout(remote = true): Promise<void> {
      if (logoutInFlight) {
        return logoutInFlight
      }
      const hasToken = isLoggedIn.value
      logoutInFlight = (async () => {
        try {
          if (remote && hasToken) {
            await logoutMember()
          }
        }
        catch {
          // 远端注销失败不阻断本地会话清理
        }
        finally {
          clearLocalAuth()
          getCartLifecycleHooks().clearCart()
          logoutInFlight = null
        }
      })()
      return logoutInFlight
    }

    /**
     * 统一处理 HTTP 401 / 业务码 401 / 127002（账号停用）单飞清态并跳转登录页。
     */
    function handleUnauthorized(payload: ErrorNoticePayload): void {
      const currentTarget = getCurrentRouteTarget()
      clearLocalAuth()
      getCartLifecycleHooks().clearCart()
      setRedirectTarget(currentTarget)

      if (payload.code === APP_ERROR_CODES.MEMBER_DISABLED) {
        uni.showToast({
          title: payload.msg || '会员账号已被停用，请联系客服处理',
          icon: 'none',
        })
      }

      if (!currentTarget || !isLoginRoute(currentTarget.path)) {
        uni.navigateTo({ url: LOGIN_PAGE_PATH })
      }
    }

    registerAuthRuntimeHooks({
      getTokenValue: () => tokenValue.value,
      handleUnauthorized,
    })

    registerAuthSessionBridge({
      hasActiveSession: () => isLoggedIn.value,
      clearLocalAuth,
      logoutRemoteAndClear: () => logout(true),
    })

    return {
      tokenValue,
      expireAt,
      profile,
      redirectTarget,
      profileLoading,
      isLoggedIn,
      setRedirectTarget,
      clearRedirectTarget,
      clearLocalAuth,
      ensureLogin,
      fetchProfile,
      patchProfileLocal,
      applyLoginResult,
      logout,
      handleUnauthorized,
    }
  },
  {
    persist: {
      paths: ['tokenValue', 'expireAt'],
    },
  },
)
