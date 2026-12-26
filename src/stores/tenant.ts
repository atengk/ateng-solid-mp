/**
 * 门店上下文、启动引导配置与单活切店清态状态机。
 *
 * @author Ateng
 * @since 2026-12-25
 */

import { defineStore } from 'pinia'
import { computed, ref } from 'vue'
import { getBootConfig } from '@/api/member'
import type { MemberBootConfigDTO, MemberClientMode } from '@/api/member'
import { registerTenantRuntimeHooks } from '@/api/request'
import type { ErrorNoticePayload } from '@/api/request'
import { APP_ERROR_CODES, AppApiError, BOOT_FATAL_ERROR_CODES } from '@/api/types'
import { HOME_PAGE_PATH } from '@/tabbar/config'
import { parseEntrySceneAndQuery } from '@/utils/scene'
import type { LaunchEntryOptions, ParsedEntryTarget } from '@/utils/scene'
import { getAuthSessionBridge, getCartLifecycleHooks } from './session-hooks'

export type BootStatus = 'idle' | 'loading' | 'ready' | 'error'
export type BootErrorKind = 'TENANT_UNAVAILABLE' | 'SERVICE_UNAVAILABLE'

export interface BootErrorState {
  code: number
  kind: BootErrorKind
  title: string
  message: string
  traceId?: string
}

export interface BootstrapOptions {
  /** 微信小程序 onLaunch / onShow 入参 */
  launchOptions?: LaunchEntryOptions
  /** 显式指定的目标租户（主动切店时传入） */
  forceTenantId?: string
  /** 覆盖 H5 query/hash（主要用于单测注入） */
  h5Search?: string
  h5Hash?: string
  /** 可选小程序 AppID（覆盖默认值） */
  appId?: string
}

export interface SwitchStoreOptions {
  /** 已登录时是否弹窗二次确认（默认 true） */
  confirmWhenLoggedIn?: boolean
  /** 切换完成后是否返回首页（默认 true） */
  navigateHome?: boolean
}

function buildBootError(payload: ErrorNoticePayload): BootErrorState {
  if (payload.code === APP_ERROR_CODES.TENANT_UNAVAILABLE) {
    return {
      code: payload.code,
      kind: 'TENANT_UNAVAILABLE',
      title: '门店暂不可用',
      message: payload.msg || '当前门店已停用、过期或访问参数无效，请稍后重试或切换其他门店。',
      traceId: payload.traceId,
    }
  }
  return {
    code: payload.code,
    kind: 'SERVICE_UNAVAILABLE',
    title: '服务暂不可用',
    message: payload.msg || '当前终端服务配置异常，请稍后重试。',
    traceId: payload.traceId,
  }
}

function showConfirmModal(title: string, content: string): Promise<boolean> {
  return new Promise((resolve) => {
    uni.showModal({
      title,
      content,
      success: (res) => {
        resolve(Boolean(res?.confirm))
      },
      fail: () => {
        resolve(false)
      },
    })
  })
}

export const useTenantStore = defineStore(
  'tenant',
  () => {
    const bootConfig = ref<MemberBootConfigDTO | null>(null)
    const effectiveTenantId = ref<string>('0')
    const tenantName = ref<string>('')
    const clientMode = ref<MemberClientMode>('')
    const mallEnabled = ref<boolean>(false)
    const bootStatus = ref<BootStatus>('idle')
    const bootError = ref<BootErrorState | null>(null)
    const pendingEntryTarget = ref<ParsedEntryTarget | null>(null)

    const tenantEnabled = computed(() => Boolean(bootConfig.value?.tenantEnabled))
    const wechatMpEnabled = computed(() => Boolean(bootConfig.value?.wechatMpEnabled))
    const smsLoginEnabled = computed(() => Boolean(bootConfig.value?.smsLoginEnabled))
    const mockLoginEnabled = computed(() => Boolean(bootConfig.value?.mockLoginEnabled))
    const publicTenantListEnabled = computed(() => Boolean(bootConfig.value?.publicTenantListEnabled))

    const canSwitchStore = computed(
      () => tenantEnabled.value && clientMode.value !== 'STANDALONE' && publicTenantListEnabled.value,
    )

    const displayStoreName = computed(() => tenantName.value || '默认门店')

    function applyBootConfig(config: MemberBootConfigDTO): void {
      bootConfig.value = config
      effectiveTenantId.value = config.effectiveTenantId || '0'
      tenantName.value = config.tenantName || ''
      clientMode.value = config.clientMode || ''
      mallEnabled.value = Boolean(config.mallEnabled)
      bootStatus.value = 'ready'
      bootError.value = null
      if (!mallEnabled.value) {
        getCartLifecycleHooks().clearCart()
      }
    }

    function clearSessionForStoreChange(): void {
      getAuthSessionBridge().clearLocalAuth()
      getCartLifecycleHooks().clearCart()
    }

    function handleTenantUnavailableError(payload: ErrorNoticePayload): void {
      // 101005 严禁跳登录页避免死循环：先清本地态与购物车，再展示全屏门店不可用兜底视图
      clearSessionForStoreChange()
      bootStatus.value = 'error'
      bootError.value = buildBootError(payload)
    }

    function handleBootFatalError(payload: ErrorNoticePayload): void {
      bootStatus.value = 'error'
      bootError.value = buildBootError(payload)
    }

    async function handleMallNotGrantedError(payload: ErrorNoticePayload): Promise<void> {
      mallEnabled.value = false
      getCartLifecycleHooks().clearCart()
      uni.showToast({
        title: payload.msg || '当前门店未开通商城服务',
        icon: 'none',
      })
      await refreshBootConfig()
    }

    /**
     * 执行应用启动或跨店扫码引导：解码 scene/query、必要时静默清旧态并拉取 boot-config。
     */
    async function bootstrap(options: BootstrapOptions = {}): Promise<boolean> {
      const parsed = parseEntrySceneAndQuery(
        options.launchOptions,
        options.h5Search,
        options.h5Hash,
      )
      if (parsed.spuId || parsed.categoryId || parsed.tenantId) {
        pendingEntryTarget.value = { ...parsed }
      }

      // 必须在任何 await 前先置 loading，避免 home/index.vue onShow 看到 idle 后并发重入 bootstrap
      bootStatus.value = 'loading'
      bootError.value = null

      const incomingTenantId = options.forceTenantId?.trim() || parsed.tenantId
      if (incomingTenantId && incomingTenantId !== effectiveTenantId.value) {
        // 扫码或深链跨店直入时先按旧门店上下文注销远端会话与 Cookie，避免 H5 Cookie 残留导致 Cloud 网关将 X-Tenant-Id 锁死回旧门店
        const authBridge = getAuthSessionBridge()
        if (authBridge.hasActiveSession()) {
          await authBridge.logoutRemoteAndClear()
        }
        else {
          clearSessionForStoreChange()
        }
        effectiveTenantId.value = incomingTenantId
      }

      try {
        const config = await getBootConfig(options.appId)
        applyBootConfig(config)
        return true
      }
      catch (err) {
        if (err instanceof AppApiError) {
          const notice: ErrorNoticePayload = {
            code: err.code,
            msg: err.msg,
            traceId: err.traceId,
          }
          if (err.code === APP_ERROR_CODES.TENANT_UNAVAILABLE) {
            handleTenantUnavailableError(notice)
          }
          else if (BOOT_FATAL_ERROR_CODES.has(err.code)) {
            handleBootFatalError(notice)
          }
          else {
            handleBootFatalError(notice)
          }
        }
        else {
          handleBootFatalError({
            code: -1,
            msg: err instanceof Error ? err.message : '启动引导失败，请稍后重试',
          })
        }
        return false
      }
    }

    /**
     * 重新拉取当前门店启动引导配置（用于 128001 平滑降级与兜底视图重试）。
     */
    async function refreshBootConfig(appId?: string): Promise<boolean> {
      return bootstrap({ appId })
    }

    /**
     * 主动切换门店（单活会话切店清态：已登录时二次确认、注销旧会话并清购物车后重新引导）。
     */
    async function switchStore(
      targetTenantId: string,
      options: SwitchStoreOptions = {},
    ): Promise<boolean> {
      const normalizedTarget = targetTenantId.trim()
      if (!normalizedTarget) {
        return false
      }
      const { confirmWhenLoggedIn = true, navigateHome = true } = options
      if (normalizedTarget === effectiveTenantId.value && bootStatus.value === 'ready') {
        if (navigateHome) {
          uni.switchTab({ url: HOME_PAGE_PATH })
        }
        return true
      }

      const authBridge = getAuthSessionBridge()
      if (confirmWhenLoggedIn && authBridge.hasActiveSession()) {
        const confirmed = await showConfirmModal(
          '切换门店',
          '切换门店将退出当前门店登录态并清空购物车，是否继续？',
        )
        if (!confirmed) {
          return false
        }
      }

      if (authBridge.hasActiveSession()) {
        await authBridge.logoutRemoteAndClear()
      }
      else {
        clearSessionForStoreChange()
      }

      const ok = await bootstrap({ forceTenantId: normalizedTarget })
      if (ok && navigateHome) {
        uni.switchTab({ url: HOME_PAGE_PATH })
      }
      return ok
    }

    /**
     * 消费并清空待跳转的深链目标（如扫码直达商品或分类）。
     */
    function consumePendingEntryTarget(): ParsedEntryTarget | null {
      const current = pendingEntryTarget.value
      pendingEntryTarget.value = null
      return current
    }

    registerTenantRuntimeHooks({
      getEffectiveTenantId: () => effectiveTenantId.value || '0',
      handleTenantUnavailable: handleTenantUnavailableError,
      handleBootFatalError,
      handleMallNotGranted: handleMallNotGrantedError,
    })

    return {
      bootConfig,
      effectiveTenantId,
      tenantName,
      clientMode,
      mallEnabled,
      bootStatus,
      bootError,
      pendingEntryTarget,
      tenantEnabled,
      wechatMpEnabled,
      smsLoginEnabled,
      mockLoginEnabled,
      publicTenantListEnabled,
      canSwitchStore,
      displayStoreName,
      bootstrap,
      refreshBootConfig,
      switchStore,
      consumePendingEntryTarget,
      handleTenantUnavailableError,
      handleBootFatalError,
      handleMallNotGrantedError,
    }
  },
  {
    persist: {
      paths: ['effectiveTenantId', 'tenantName'],
    },
  },
)
