<script setup lang="ts">
/**
 * 购物车页（登录引导、有效/失效分组、全选与一键清空失效项、实算汇总去结算）。
 *
 * @author Ateng
 * @since 2026-12-25
 */

import { onShow } from '@dcloudio/uni-app'
import { computed, ref, watch } from 'vue'
import type { MallCartItemVO } from '@/api/mall'
import { resolveMediaUrl } from '@/api/request'
import { AppApiError } from '@/api/types'
import EmptyState from '@/components/EmptyState.vue'
import { BRAND_CONFIG } from '@/config/brand'
import { useAuthStore } from '@/stores/auth'
import { useCartStore } from '@/stores/cart'
import { useTenantStore } from '@/stores/tenant'
import { formatMoney } from '@/utils/format'
import { MAX_PURCHASE_QTY } from '@/utils/sku'

definePage({
  style: {
    navigationBarTitleText: '购物车',
  },
})

const authStore = useAuthStore()
const tenantStore = useTenantStore()
const cartStore = useCartStore()
const operating = ref<boolean>(false)

const allSelectedModel = computed({
  get: () => cartStore.allSelected,
  set: (value: boolean) => {
    handleToggleSelectAll(value)
  },
})

onShow(() => {
  if (tenantStore.bootStatus === 'ready' && tenantStore.mallEnabled && authStore.isLoggedIn) {
    cartStore.fetchCart()
  }
})

// 冷启动直达购物车页时 boot-config 往往晚于 onShow 完成，就绪后自动补拉购物车避免空态滞留
watch(
  () => [tenantStore.bootStatus, tenantStore.mallEnabled, tenantStore.effectiveTenantId, authStore.isLoggedIn] as const,
  ([status, enabled, , loggedIn]) => {
    if (status === 'ready' && enabled && loggedIn) {
      cartStore.fetchCart()
    }
  },
)

function handleGoLogin(): void {
  authStore.ensureLogin({ path: '/pages/cart/index', isTabBar: true })
}

function handleGoBrowse(): void {
  uni.navigateTo({ url: '/pages-mall/product/list' })
}

function handleOpenProduct(item: MallCartItemVO): void {
  uni.navigateTo({ url: `/pages-mall/product/detail?id=${encodeURIComponent(item.spuId)}` })
}

async function handleToggleItem(item: MallCartItemVO, checked: boolean): Promise<void> {
  if (operating.value) {
    return
  }
  operating.value = true
  try {
    await cartStore.toggleItemSelected(item.skuId, checked)
  }
  catch (err) {
    uni.showToast({ title: err instanceof AppApiError ? err.msg : '更新勾选失败', icon: 'none' })
  }
  finally {
    operating.value = false
  }
}

async function handleChangeQty(item: MallCartItemVO, value: number | string): Promise<void> {
  const nextQty = Math.floor(Number(value))
  if (!Number.isFinite(nextQty) || nextQty < 1 || nextQty === item.qty) {
    return
  }
  try {
    await cartStore.updateItemQty(item.skuId, nextQty)
  }
  catch (err) {
    uni.showToast({ title: err instanceof AppApiError ? err.msg : '修改数量失败', icon: 'none' })
    await cartStore.fetchCart()
  }
}

async function handleToggleSelectAll(nextValue: boolean): Promise<void> {
  if (operating.value || cartStore.validCount === 0) {
    return
  }
  operating.value = true
  try {
    await cartStore.toggleSelectAll(nextValue)
  }
  catch (err) {
    uni.showToast({ title: err instanceof AppApiError ? err.msg : '全选操作失败', icon: 'none' })
  }
  finally {
    operating.value = false
  }
}

function handleDeleteItem(item: MallCartItemVO): void {
  uni.showModal({
    title: '删除商品',
    content: `确定从购物车移除「${item.spuName}」？`,
    success: async (res) => {
      if (!res.confirm) {
        return
      }
      try {
        await cartStore.deleteItems([item.skuId])
      }
      catch (err) {
        uni.showToast({ title: err instanceof AppApiError ? err.msg : '删除失败', icon: 'none' })
      }
    },
  })
}

function handleClearInvalid(): void {
  uni.showModal({
    title: '清空失效商品',
    content: '确认清空所有已下架或无货的失效商品？',
    success: async (res) => {
      if (!res.confirm) {
        return
      }
      try {
        await cartStore.clearInvalidItems()
        uni.showToast({ title: '已清空失效商品', icon: 'none' })
      }
      catch (err) {
        uni.showToast({ title: err instanceof AppApiError ? err.msg : '清理失败', icon: 'none' })
      }
    },
  })
}

function handleCheckout(): void {
  if (!authStore.ensureLogin({ path: '/pages/cart/index', isTabBar: true })) {
    return
  }
  if (!cartStore.hasSelectedItems) {
    uni.showToast({ title: '请先勾选需要结算的商品', icon: 'none' })
    return
  }
  uni.navigateTo({
    url: '/pages-mall/order/confirm?source=CART',
    fail: () => {
      uni.showToast({ title: '结算页面将在后续交易切片开放', icon: 'none' })
    },
  })
}
</script>

<template>
  <view class="min-h-screen bg-canvas p-4 pb-32">
    <view
      v-if="tenantStore.bootStatus === 'idle' || tenantStore.bootStatus === 'loading'"
      class="flex items-center justify-center py-20 text-xs text-[#64748B]"
    >
      <wd-loading size="20px" />
      <text class="ml-2">
        正在加载门店配置...
      </text>
    </view>

    <EmptyState
      v-else-if="!tenantStore.mallEnabled"
      icon="info-circle"
      title="当前门店未开通商城服务"
      description="您仍可在首页与个人中心管理会员信息。"
    />

    <EmptyState
      v-else-if="!authStore.isLoggedIn"
      icon="user"
      title="登录后同步购物车"
      description="您的已选商品将按当前门店隔离保存。"
      action-text="立即登录"
      @action="handleGoLogin"
    />

    <EmptyState
      v-else-if="!cartStore.loading && cartStore.items.length === 0"
      title="购物车还是空的"
      description="快去挑选心仪的商品吧。"
      action-text="去逛逛"
      @action="handleGoBrowse"
    />

    <view v-else class="flex flex-col gap-4">
      <view v-if="cartStore.validItems.length > 0" class="flex flex-col gap-3">
        <view
          v-for="item in cartStore.validItems"
          :key="item.skuId"
          class="solid-card flex items-start gap-3 p-3.5"
        >
          <view class="pt-6">
            <wd-checkbox
              :model-value="item.selected === 1"
              shape="circle"
              @change="(val: { value: boolean }) => handleToggleItem(item, val.value)"
            />
          </view>

          <image
            :src="resolveMediaUrl(item.imageUrl)"
            mode="aspectFill"
            class="h-20 w-20 flex-shrink-0 rounded-lg bg-[#F1F5F9]"
            @click="handleOpenProduct(item)"
          />

          <view class="min-w-0 flex flex-1 flex-col gap-1.5">
            <view class="flex items-start justify-between gap-2">
              <text
                class="line-clamp-2 flex-1 text-sm text-[#0F172A] font-medium leading-snug"
                @click="handleOpenProduct(item)"
              >
                {{ item.spuName }}
              </text>
              <wd-icon name="del" size="16px" color="#94A3B8" @click="handleDeleteItem(item)" />
            </view>

            <text class="truncate text-xs text-[#64748B]">
              {{ item.specLabel || '默认规格' }}
            </text>

            <view class="mt-1 flex items-center justify-between gap-2">
              <text
                class="text-sm font-semibold tabular-nums"
                :style="{ color: BRAND_CONFIG.price }"
              >
                {{ formatMoney(item.price) }}
              </text>
              <wd-input-number
                :model-value="item.qty"
                :min="1"
                :max="Math.max(1, Math.min(item.stock, MAX_PURCHASE_QTY))"
                @change="(val: { value: number | string }) => handleChangeQty(item, val.value)"
              />
            </view>
          </view>
        </view>
      </view>

      <view v-if="cartStore.invalidItems.length > 0" class="solid-card flex flex-col gap-3 p-4">
        <view class="flex items-center justify-between">
          <text class="text-sm text-[#64748B] font-semibold">
            失效商品（{{ cartStore.invalidCount }}）
          </text>
          <text
            class="text-xs"
            :style="{ color: BRAND_CONFIG.primary }"
            @click="handleClearInvalid"
          >
            清空失效商品
          </text>
        </view>

        <view
          v-for="item in cartStore.invalidItems"
          :key="item.skuId"
          class="flex items-center gap-3 border-t border-[#F1F5F9] pt-3 opacity-70"
        >
          <image
            :src="resolveMediaUrl(item.imageUrl)"
            mode="aspectFill"
            class="h-16 w-16 flex-shrink-0 rounded-lg bg-[#F1F5F9]"
          />
          <view class="min-w-0 flex flex-1 flex-col gap-1">
            <text class="truncate text-sm text-[#475569]">
              {{ item.spuName }}
            </text>
            <text class="text-xs text-[#94A3B8]">
              {{ item.specLabel }}
            </text>
            <text class="text-xs text-[#DC2626]">
              {{ item.invalidReason || '商品已失效' }}
            </text>
          </view>
          <wd-icon name="del" size="16px" color="#94A3B8" @click="handleDeleteItem(item)" />
        </view>
      </view>
    </view>

    <view
      v-if="tenantStore.mallEnabled && authStore.isLoggedIn && cartStore.items.length > 0"
      class="fixed left-0 right-0 z-10 flex items-center justify-between gap-3 border-t border-[#E2E8F0] bg-white px-4 py-2.5"
      style="bottom: calc(50px + env(safe-area-inset-bottom));"
    >
      <wd-checkbox v-model="allSelectedModel" shape="circle">
        <text class="text-xs text-[#334155]">
          全选
        </text>
      </wd-checkbox>

      <view class="flex items-center gap-3">
        <view class="flex items-baseline gap-1">
          <text class="text-xs text-[#475569]">
            合计
          </text>
          <text
            class="text-base font-bold tabular-nums"
            :style="{ color: BRAND_CONFIG.price }"
          >
            {{ formatMoney(cartStore.selectedAmount) }}
          </text>
        </view>

        <wd-button
          data-testid="cart-checkout-btn"
          type="primary"
          size="small"
          round
          :disabled="!cartStore.hasSelectedItems"
          @click="handleCheckout"
        >
          去结算({{ cartStore.selectedQty }})
        </wd-button>
      </view>
    </view>
  </view>
</template>
