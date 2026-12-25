<script setup lang="ts">
/**
 * 订单列表页（5 状态页签、下拉刷新/触底分页、待付实时倒计时、取消/去支付/复制单号/收货/售后联动）。
 *
 * @author Ateng
 * @since 2026-12-25
 */

import { onLoad, onPullDownRefresh, onReachBottom, onShow } from '@dcloudio/uni-app'
import { computed, onUnmounted, ref } from 'vue'
import { pageMallOrders } from '@/api/mall'
import type { MallOrderStatus, MallOrderVO } from '@/api/mall'
import { resolveMediaUrl } from '@/api/request'
import { AppApiError } from '@/api/types'
import EmptyState from '@/components/EmptyState.vue'
import { BRAND_CONFIG } from '@/config/brand'
import {
  canCancelOrder,
  canConfirmReceiveOrder,
  canPayOrder,
  confirmAndCancelOrder,
  confirmAndReceiveOrder,
  copyTextWithToast,
  getOrderAfterSaleStatusLabel,
  getOrderStatusMeta,
  ORDER_STATUS_TABS,
  resolveOrderAfterSaleAction,
} from '@/pages-mall/data/fulfillment-flow'
import { useAuthStore } from '@/stores/auth'
import { formatCountdown, formatMoney } from '@/utils/format'

definePage({
  style: {
    navigationBarTitleText: '我的订单',
    enablePullDownRefresh: true,
  },
})

const PAGE_SIZE = 10

const authStore = useAuthStore()

const activeStatus = ref<'' | MallOrderStatus>('')
const orders = ref<MallOrderVO[]>([])
const currentPage = ref<number>(1)
const totalPages = ref<number>(1)
const loading = ref<boolean>(false)
const loadingMore = ref<boolean>(false)
const operatingOrderNo = ref<string>('')
const errorText = ref<string>('')
const nowMs = ref<number>(Date.now())

let countdownTimer: ReturnType<typeof setInterval> | null = null
let expiredRefreshTriggered = false

const hasMore = computed(() => currentPage.value < totalPages.value)
const currentRouteWithQuery = computed(() => {
  return activeStatus.value
    ? `/pages-mall/order/list?status=${encodeURIComponent(activeStatus.value)}`
    : '/pages-mall/order/list'
})

function stopCountdownTimer(): void {
  if (countdownTimer) {
    clearInterval(countdownTimer)
    countdownTimer = null
  }
}

function syncCountdownTimer(): void {
  const hasPendingPay = orders.value.some(item => item.status === 'PENDING_PAY')
  if (!hasPendingPay) {
    stopCountdownTimer()
    return
  }
  if (countdownTimer) {
    return
  }
  expiredRefreshTriggered = false
  countdownTimer = setInterval(() => {
    nowMs.value = Date.now()
    const anyExpired = orders.value.some(
      item => item.status === 'PENDING_PAY' && formatCountdown(item.expireTime, nowMs.value).expired,
    )
    if (anyExpired && !expiredRefreshTriggered && !loading.value) {
      expiredRefreshTriggered = true
      fetchPage(1, true)
    }
  }, 1000)
}

onUnmounted(() => {
  stopCountdownTimer()
})

async function fetchPage(page: number, reset: boolean): Promise<void> {
  if (reset) {
    loading.value = true
    errorText.value = ''
  }
  else {
    loadingMore.value = true
  }
  try {
    const res = await pageMallOrders({
      current: page,
      size: PAGE_SIZE,
      status: activeStatus.value || undefined,
    })
    orders.value = reset ? res.records : [...orders.value, ...res.records]
    currentPage.value = res.current || page
    totalPages.value = res.pages > 0 ? res.pages : 1
    nowMs.value = Date.now()
    expiredRefreshTriggered = false
    syncCountdownTimer()
  }
  catch (err) {
    if (reset) {
      orders.value = []
      stopCountdownTimer()
      errorText.value = err instanceof AppApiError ? err.msg : '订单列表加载失败'
    }
    else {
      uni.showToast({
        title: err instanceof AppApiError ? err.msg : '加载更多失败',
        icon: 'none',
      })
    }
  }
  finally {
    loading.value = false
    loadingMore.value = false
    uni.stopPullDownRefresh()
  }
}

function normalizeStatusParam(raw: unknown): '' | MallOrderStatus {
  if (typeof raw !== 'string') {
    return ''
  }
  const value = raw.trim().toUpperCase()
  const matched = ORDER_STATUS_TABS.find(tab => tab.status === value)
  return matched ? matched.status : ''
}

onLoad((query) => {
  activeStatus.value = normalizeStatusParam(query?.status)
})

onShow(() => {
  if (!authStore.ensureLogin({ path: currentRouteWithQuery.value, isTabBar: false })) {
    return
  }
  fetchPage(1, true)
})

onPullDownRefresh(() => {
  fetchPage(1, true)
})

onReachBottom(() => {
  if (loading.value || loadingMore.value || !hasMore.value) {
    return
  }
  fetchPage(currentPage.value + 1, false)
})

function handleSelectTab(status: '' | MallOrderStatus): void {
  if (activeStatus.value === status && !errorText.value) {
    return
  }
  activeStatus.value = status
  fetchPage(1, true)
}

function getPendingCountdownText(order: MallOrderVO): string {
  if (order.status !== 'PENDING_PAY') {
    return ''
  }
  return formatCountdown(order.expireTime, nowMs.value).text
}

function getTotalQty(order: MallOrderVO): number {
  return order.items.reduce((sum, item) => sum + Number(item.qty || 0), 0)
}

function handleOpenDetail(order: MallOrderVO): void {
  uni.navigateTo({
    url: `/pages-mall/order/detail?orderNo=${encodeURIComponent(order.orderNo)}`,
  })
}

function handleGoPay(order: MallOrderVO): void {
  uni.navigateTo({
    url: `/pages-mall/order/pay-result?orderNo=${encodeURIComponent(order.orderNo)}`,
  })
}

function handleCopyShipNo(order: MallOrderVO): void {
  if (order.shipNo) {
    copyTextWithToast(order.shipNo, '物流单号')
  }
}

async function handleCancelOrder(order: MallOrderVO): Promise<void> {
  if (operatingOrderNo.value) {
    return
  }
  operatingOrderNo.value = order.orderNo
  try {
    const updated = await confirmAndCancelOrder(order.orderNo)
    if (updated) {
      await fetchPage(1, true)
    }
  }
  catch (err) {
    uni.showToast({
      title: err instanceof AppApiError ? err.msg : '取消订单失败',
      icon: 'none',
    })
  }
  finally {
    operatingOrderNo.value = ''
  }
}

async function handleConfirmReceive(order: MallOrderVO): Promise<void> {
  if (operatingOrderNo.value) {
    return
  }
  operatingOrderNo.value = order.orderNo
  try {
    const updated = await confirmAndReceiveOrder(order.orderNo)
    if (updated) {
      await fetchPage(1, true)
    }
  }
  catch (err) {
    uni.showToast({
      title: err instanceof AppApiError ? err.msg : '确认收货失败',
      icon: 'none',
    })
  }
  finally {
    operatingOrderNo.value = ''
  }
}

function handleApplyAfterSale(order: MallOrderVO): void {
  uni.navigateTo({
    url: `/pages-mall/after-sale/apply?orderNo=${encodeURIComponent(order.orderNo)}`,
  })
}

function handleViewAfterSale(order: MallOrderVO): void {
  const afterSaleNo = order.latestAfterSale?.afterSaleNo
  if (!afterSaleNo) {
    return
  }
  uni.navigateTo({
    url: `/pages-mall/after-sale/detail?afterSaleNo=${encodeURIComponent(afterSaleNo)}`,
  })
}
</script>

<template>
  <view class="min-h-screen bg-canvas">
    <view class="sticky top-0 z-10 border-b border-[#E2E8F0] bg-white">
      <view class="flex items-center px-2">
        <view
          v-for="tab in ORDER_STATUS_TABS"
          :key="tab.key"
          :data-testid="`order-tab-${tab.key}`"
          class="relative flex-1 py-3 text-center text-sm"
          :class="activeStatus === tab.status ? 'font-semibold' : 'text-[#475569]'"
          :style="activeStatus === tab.status ? { color: BRAND_CONFIG.primary } : {}"
          @click="handleSelectTab(tab.status)"
        >
          <text>{{ tab.label }}</text>
          <view
            v-if="activeStatus === tab.status"
            class="absolute bottom-0 left-1/2 h-0.5 w-8 rounded-full -translate-x-1/2"
            :style="{ backgroundColor: BRAND_CONFIG.primary }"
          />
        </view>
      </view>
    </view>

    <view class="flex flex-col gap-3 p-4">
      <EmptyState
        v-if="errorText"
        icon="exclamation-circle"
        title="订单加载失败"
        :description="errorText"
        action-text="重新加载"
        @action="fetchPage(1, true)"
      />

      <EmptyState
        v-else-if="!loading && orders.length === 0"
        icon="list"
        title="暂无相关订单"
        description="快去挑选心仪的好物吧。"
      />

      <template v-else>
        <view
          v-for="order in orders"
          :key="order.orderNo"
          :data-testid="`order-card-${order.orderNo}`"
          class="solid-card flex flex-col gap-3 p-4"
          @click="handleOpenDetail(order)"
        >
          <view class="flex items-center justify-between gap-2">
            <text class="truncate text-xs text-[#64748B] tabular-nums">
              订单号：{{ order.orderNo }}
            </text>
            <view class="flex flex-shrink-0 items-center gap-1.5">
              <text
                v-if="getOrderAfterSaleStatusLabel(order.afterSaleStatus)"
                class="rounded px-1.5 py-0.5 text-[11px] font-medium"
                :style="order.afterSaleStatus === 'REFUNDED'
                  ? { color: '#047857', backgroundColor: '#ECFDF5' }
                  : { color: '#92400E', backgroundColor: '#FEF3C7' }"
              >
                {{ getOrderAfterSaleStatusLabel(order.afterSaleStatus) }}
              </text>
              <text
                class="rounded px-2 py-0.5 text-xs font-medium"
                :style="{
                  color: getOrderStatusMeta(order.status).color,
                  backgroundColor: getOrderStatusMeta(order.status).bgColor,
                }"
              >
                {{ getOrderStatusMeta(order.status).label }}
              </text>
            </view>
          </view>

          <view
            v-if="order.status === 'PENDING_PAY' && getPendingCountdownText(order)"
            class="flex items-center gap-1.5 rounded-lg bg-[#FFFBEB] px-3 py-1.5 text-xs tabular-nums"
            :style="{ color: BRAND_CONFIG.warning }"
          >
            <wd-icon name="clock-circle" size="14px" :color="BRAND_CONFIG.warning" />
            <text>支付剩余时间：{{ getPendingCountdownText(order) }}</text>
          </view>

          <view
            v-if="order.status === 'SHIPPED' && (order.shipCompany || order.shipNo)"
            class="flex items-center justify-between gap-2 rounded-lg bg-[#F8FAFC] px-3 py-2 text-xs text-[#475569]"
            @click.stop="handleCopyShipNo(order)"
          >
            <text class="truncate tabular-nums">
              {{ order.shipCompany || '快递物流' }}：{{ order.shipNo || '待回传' }}
            </text>
            <view v-if="order.shipNo" class="flex flex-shrink-0 items-center gap-1" :style="{ color: BRAND_CONFIG.primary }">
              <wd-icon name="copy" size="13px" :color="BRAND_CONFIG.primary" />
              <text>复制</text>
            </view>
          </view>

          <view class="flex flex-col gap-2.5">
            <view
              v-for="item in order.items"
              :key="item.id || item.skuId"
              class="flex items-center gap-3"
            >
              <image
                :src="resolveMediaUrl(item.imageUrl)"
                mode="aspectFill"
                class="h-16 w-16 flex-shrink-0 rounded-lg bg-[#F1F5F9]"
              />
              <view class="min-w-0 flex flex-1 flex-col gap-1">
                <text class="line-clamp-2 text-sm text-[#0F172A] leading-snug">
                  {{ item.spuName }}
                </text>
                <text class="truncate text-xs text-[#64748B]">
                  {{ item.specLabel || '默认规格' }}
                </text>
                <view class="flex items-center justify-between">
                  <text class="text-xs text-[#0F172A] font-medium tabular-nums">
                    {{ formatMoney(item.unitPrice) }}
                  </text>
                  <text class="text-xs text-[#64748B] tabular-nums">
                    x{{ item.qty }}
                  </text>
                </view>
              </view>
            </view>
          </view>

          <view class="flex items-baseline justify-end gap-1.5 border-t border-[#F1F5F9] pt-2.5">
            <text class="text-xs text-[#64748B] tabular-nums">
              共 {{ getTotalQty(order) }} 件，实付
            </text>
            <text class="text-base font-bold tabular-nums" :style="{ color: BRAND_CONFIG.price }">
              {{ formatMoney(order.payAmount) }}
            </text>
          </view>

          <view
            class="flex flex-wrap items-center justify-end gap-2 pt-0.5"
            @click.stop
          >
            <wd-button
              v-if="canCancelOrder(order)"
              data-testid="order-cancel-btn"
              type="info"
              variant="plain"
              size="small"
              round
              :loading="operatingOrderNo === order.orderNo"
              @click="handleCancelOrder(order)"
            >
              取消订单
            </wd-button>

            <wd-button
              v-if="canPayOrder(order)"
              type="primary"
              size="small"
              round
              @click="handleGoPay(order)"
            >
              去支付
            </wd-button>

            <wd-button
              v-if="order.status === 'SHIPPED' && order.shipNo"
              type="info"
              variant="plain"
              size="small"
              round
              @click="handleCopyShipNo(order)"
            >
              复制单号
            </wd-button>

            <wd-button
              v-if="canConfirmReceiveOrder(order)"
              data-testid="order-confirm-receive-btn"
              type="primary"
              size="small"
              round
              :loading="operatingOrderNo === order.orderNo"
              @click="handleConfirmReceive(order)"
            >
              确认收货
            </wd-button>

            <wd-button
              v-if="resolveOrderAfterSaleAction(order) === 'VIEW_PROGRESS'"
              data-testid="order-view-after-sale-btn"
              type="primary"
              variant="plain"
              size="small"
              round
              @click="handleViewAfterSale(order)"
            >
              查看售后进度
            </wd-button>

            <wd-button
              v-else-if="resolveOrderAfterSaleAction(order) === 'APPLY'"
              data-testid="order-apply-after-sale-btn"
              type="info"
              variant="plain"
              size="small"
              round
              @click="handleApplyAfterSale(order)"
            >
              申请售后
            </wd-button>
          </view>
        </view>

        <view class="py-4 text-center text-xs text-[#94A3B8]">
          {{ loadingMore ? '加载中...' : (hasMore ? '上拉加载更多' : '没有更多订单了') }}
        </view>
      </template>
    </view>
  </view>
</template>
