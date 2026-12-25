<script setup lang="ts">
/**
 * 全局页面根包装壳（经 @uni-ku/root 统一挂载提示、弹窗、全屏异常兜底视图与双态自定义底栏）。
 *
 * @author Ateng
 * @since 2026-12-25
 */

import { onShow } from '@dcloudio/uni-app'
import { computed, ref } from 'vue'
import BootFallbackView from '@/components/BootFallbackView.vue'
import { useTenantStore } from '@/stores/tenant'
import { getCurrentRouteTarget, isTabBarRoute, stripQuery } from '@/tabbar/config'
import SolidTabbar from '@/tabbar/SolidTabbar.vue'

const BYPASS_FALLBACK_ROUTES = new Set([
  '/pages-member/tenant-switch/index',
  '/pages-member/about/index',
])

const tenantStore = useTenantStore()
const currentPath = ref<string>(getCurrentRouteTarget()?.path || '/pages/home/index')
const retrying = ref<boolean>(false)

function syncCurrentPath(): void {
  const target = getCurrentRouteTarget()
  if (target?.path) {
    currentPath.value = target.path
  }
}

onShow(() => {
  syncCurrentPath()
})

const pureCurrentPath = computed(() => stripQuery(currentPath.value))

const showFallback = computed(() => {
  if (tenantStore.bootStatus !== 'error' || !tenantStore.bootError) {
    return false
  }
  return !BYPASS_FALLBACK_ROUTES.has(pureCurrentPath.value)
})

const showTabbar = computed(() => !showFallback.value && isTabBarRoute(pureCurrentPath.value))

async function handleRetryBoot(): Promise<void> {
  if (retrying.value) {
    return
  }
  retrying.value = true
  try {
    await tenantStore.refreshBootConfig()
  }
  finally {
    retrying.value = false
  }
}

function handleSwitchStoreFromFallback(): void {
  uni.navigateTo({ url: '/pages-member/tenant-switch/index' })
}
</script>

<template>
  <view class="min-h-screen bg-canvas">
    <BootFallbackView
      v-if="showFallback && tenantStore.bootError"
      :error="tenantStore.bootError"
      :show-switch-store="tenantStore.publicTenantListEnabled"
      :retrying="retrying"
      @retry="handleRetryBoot"
      @switch-store="handleSwitchStoreFromFallback"
    />
    <template v-else>
      <KuRootView />
      <SolidTabbar v-if="showTabbar" :active-path="pureCurrentPath" />
    </template>
    <wd-toast />
    <wd-dialog />
  </view>
</template>
