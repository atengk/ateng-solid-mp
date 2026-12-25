<script setup lang="ts">
/**
 * 基于 wd-tabbar 的双态动态自定义底栏（纯会员态 2 栏 / 商城态 4 栏 + 安全区适配）。
 *
 * @author Ateng
 * @since 2026-12-25
 */

import { computed } from 'vue'
import { BRAND_CONFIG } from '@/config/brand'
import { getCartLifecycleHooks } from '@/stores/session-hooks'
import { useTenantStore } from '@/stores/tenant'
import { getVisibleTabBarItems, stripQuery } from '@/tabbar/config'

interface Props {
  activePath: string
}

const props = defineProps<Props>()

const tenantStore = useTenantStore()

const visibleItems = computed(() => getVisibleTabBarItems(tenantStore.mallEnabled))

const cartBadgeValue = computed(() => {
  if (!tenantStore.mallEnabled) {
    return undefined
  }
  const count = getCartLifecycleHooks().getCartBadgeCount()
  return count > 0 ? count : undefined
})

const normalizedActive = computed(() => stripQuery(props.activePath).replace(/^\//, ''))

function handleChange(event: { value: string | number }): void {
  const targetPath = String(event.value)
  if (!targetPath || targetPath === normalizedActive.value) {
    return
  }
  uni.switchTab({
    url: `/${targetPath}`,
    fail: () => {
      uni.showToast({
        title: '页面暂未开放',
        icon: 'none',
      })
    },
  })
}
</script>

<template>
  <wd-tabbar
    :model-value="normalizedActive"

    bordered placeholder safe-area-inset-bottom fixed
    :active-color="BRAND_CONFIG.primary"
    inactive-color="#64748B"
    @change="handleChange"
  >
    <wd-tabbar-item
      v-for="item in visibleItems"
      :key="item.pagePath"
      :name="item.pagePath"
      :title="item.text"
      :icon="item.icon"
      :value="item.showCartBadge ? cartBadgeValue : undefined"
      :max="99"
    />
  </wd-tabbar>
</template>
