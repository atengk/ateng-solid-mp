<script setup lang="ts">
/**
 * 订单详情页（不可变商品与收货地址快照、物流复制、取消/去支付/收货与正交售后入口联动）。
 *
 * @author Ateng
 * @since 2026-12-25
 */

import { onLoad, onShow } from '@dcloudio/uni-app'
import { computed, onUnmounted, ref } from 'vue'
import { getMallOrderDetail } from '@/api/mall'
import type { MallOrderVO } from '@/api/mall'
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
  getAfterSaleStatusMeta,
  getAfterSaleTypeLabel,
  getOrderAfterSaleStatusLabel,
  getOrderStatusMeta,
  resolveOrderAfterSaleAction,
} from '@/pages-mall/data/fulfillment-flow'
import { useAuthStore } from '@/stores/auth'
import { formatCountdown, formatMoney } from '@/utils/format'

definePage({
  style: {
    navigationBarTitleText: '订单详情',
  },
})

const authStore = useAuthStore()

const orderNo = ref<string>('')
const order = ref<MallOrderVO | null>(null)
const loading = ref<boolean>(false)
const operating = ref<boolean>(false)
const errorText = ref<string>('')
const countdownText = ref<string>('')

let countdownTimer: ReturnType<typeof setInterval> | null = null
let expiredRefreshTriggered = false

const statusMeta = computed(() => {
  if (!order.value) {
    return null
  }
  return getOrderStatusMeta(order.value.status)
})

const afterSaleAction = computed(() => {
  if (!order.value) {
    return 'NONE'
  }
  return resolveOrderAfterSaleAction(order.value)
})

const hasFooterActions = computed(() => {
  if (!order.value) {
    return false
  }
  return canCancelOrder(order.value)
    || canPayOrder(order.value)
    || canConfirmReceiveOrder(order.value)
    || afterSaleAction.value !== 'NONE'
})

function stopCountdown(): void {
  if (countdownTimer) {
    clearInterval(countdownTimer)
    countdownTimer = null
  }
}

function tickCountdown(): void {
  if (!order.value || order.value.status !== 'PENDING_PAY') {
    stopCountdown()
    countdownText.value = ''
    return
  }
  const result = formatCountdown(order.value.expireTime)
  countdownText.value = result.text
  if (result.expired && !expiredRefreshTriggered) {
    expiredRefreshTriggered = true
    stopCountdown()
    loadOrder()
  }
}

function startCountdown(): void {
  stopCountdown()
  expiredRefreshTriggered = false
  tickCountdown()
  if (order.value?.status === 'PENDING_PAY') {
    countdownTimer = setInterval(tickCountdown, 1000)
  }
}

onUnmounted(() => {
  stopCountdown()
})

async function loadOrder(): Promise<void> {
  if (!orderNo.value) {
    errorText.value = '缺少订单号'
    return
  }
  loading.value = true
  errorText.value = ''
  try {
    order.value = await getMallOrderDetail(orderNo.value)
    startCountdown()
  }
  catch (err) {
    order.value = null
    stopCountdown()
    errorText.value = err instanceof AppApiError ? err.msg : '订单详情加载失败'
  }
  finally {
    loading.value = false
  }
}

onLoad((query) => {
  orderNo.value = typeof query?.orderNo === 'string' ? decodeURIComponent(query.orderNo).trim() : ''
})

onShow(() => {
  if (!authStore.ensureLogin({
    path: `/pages-mall/order/detail?orderNo=${encodeURIComponent(orderNo.value)}`,
    isTabBar: false,
  })) {
    return
  }
  loadOrder()
})

function formatPayChannel(channel?: string | null): string {
  if (channel === 'WECHAT_PAY') {
    return '微信支付'
  }
  if (channel === 'MOCK') {
    return '沙箱模拟支付'
  }
  if (channel === 'ALIPAY') {
    return '支付宝'
  }
  return channel || '-'
}

async function handleCancelOrder(): Promise<void> {
  if (operating.value || !order.value) {
    return
  }
  operating.value = true
  try {
    const updated = await confirmAndCancelOrder(order.value.orderNo)
    if (updated) {
      order.value = updated
      startCountdown()
    }
  }
  catch (err) {
    uni.showToast({
      title: err instanceof AppApiError ? err.msg : '取消订单失败',
      icon: 'none',
    })
  }
  finally {
    operating.value = false
  }
}

async function handleConfirmReceive(): Promise<void> {
  if (operating.value || !order.value) {
    return
  }
  operating.value = true
  try {
    const updated = await confirmAndReceiveOrder(order.value.orderNo)
    if (updated) {
      order.value = updated
    }
  }
  catch (err) {
    uni.showToast({
      title: err instanceof AppApiError ? err.msg : '确认收货失败',
      icon: 'none',
    })
  }
  finally {
    operating.value = false
  }
}

function handleGoPay(): void {
  if (!order.value) {
    return
  }
  uni.navigateTo({
    url: `/pages-mall/order/pay-result?orderNo=${encodeURIComponent(order.value.orderNo)}`,
  })
}

function handleApplyAfterSale(): void {
  if (!order.value) {
    return
  }
  uni.navigateTo({
    url: `/pages-mall/after-sale/apply?orderNo=${encodeURIComponent(order.value.orderNo)}`,
  })
}

function handleViewAfterSale(): void {
  const afterSaleNo = order.value?.latestAfterSale?.afterSaleNo
  if (!afterSaleNo) {
    return
  }
  uni.navigateTo({
    url: `/pages-mall/after-sale/detail?afterSaleNo=${encodeURIComponent(afterSaleNo)}`,
  })
}
</script>

<template>
  <view class="min-h-screen bg-canvas p-4 pb-28">
    <EmptyState
      v-if="errorText"
      icon="exclamation-circle"
      title="订单详情加载失败"
      :description="errorText"
      action-text="重新加载"
      @action="loadOrder"
    />

    <template v-else-if="order && statusMeta">
      <view
        class="mb-3 rounded-xl px-5 py-4"
        :style="{ backgroundColor: statusMeta.bgColor }"
      >
        <view class="flex items-center justify-between gap-2">
          <text class="text-lg font-bold" :style="{ color: statusMeta.color }">
            {{ statusMeta.label }}
          </text>
          <text
            v-if="countdownText"
            class="text-xs font-semibold tabular-nums"
            :style="{ color: statusMeta.color }"
          >
            剩余 {{ countdownText }}
          </text>
        </view>
        <text class="mt-1 block text-xs leading-relaxed" :style="{ color: statusMeta.color }">
          {{ order.status === 'CLOSED' && order.closeReason ? order.closeReason : statusMeta.description }}
        </text>
        <view
          v-if="getOrderAfterSaleStatusLabel(order.afterSaleStatus)"
          class="mt-2.5 flex items-center justify-between rounded-lg bg-white/80 px-3 py-2 text-xs"
          @click="handleViewAfterSale"
        >
          <text class="text-[#0F172A] font-medium">
            售后状态：{{ getOrderAfterSaleStatusLabel(order.afterSaleStatus) }}
          </text>
          <text
            v-if="order.latestAfterSale?.afterSaleNo"
            class="font-medium"
            :style="{ color: BRAND_CONFIG.primary }"
          >
            查看进度 ›
          </text>
        </view>
      </view>

      <view
        v-if="order.shipCompany || order.shipNo"
        class="solid-card mb-3 flex items-center justify-between gap-3 p-4"
      >
        <view class="min-w-0 flex flex-1 flex-col gap-1">
          <view class="flex items-center gap-1.5">
            <wd-icon name="storage" size="16px" :color="BRAND_CONFIG.primary" />
            <text class="text-sm text-[#0F172A] font-semibold">
              物流信息
            </text>
          </view>
          <text class="text-xs text-[#475569]">
            物流公司：{{ order.shipCompany || '暂未填写' }}
          </text>
          <text class="truncate text-xs text-[#475569] tabular-nums">
            物流单号：{{ order.shipNo || '暂未填写' }}
          </text>
          <text v-if="order.shipTime" class="text-xs text-[#94A3B8] tabular-nums">
            发货时间：{{ order.shipTime }}
          </text>
        </view>
        <wd-button
          v-if="order.shipNo"
          type="primary"
          variant="plain"
          size="small"
          round
          @click="copyTextWithToast(order.shipNo, '物流单号')"
        >
          复制单号
        </wd-button>
      </view>

      <view class="solid-card mb-3 flex items-start gap-2.5 p-4">
        <wd-icon name="location" size="18px" :color="BRAND_CONFIG.primary" />
        <view class="min-w-0 flex flex-1 flex-col gap-1">
          <view class="flex items-center gap-2">
            <text class="text-sm text-[#0F172A] font-semibold">
              {{ order.receiverName }}
            </text>
            <text class="text-sm text-[#475569] tabular-nums">
              {{ order.receiverPhone }}
            </text>
          </view>
          <text class="text-xs text-[#475569] leading-relaxed">
            {{ order.receiverRegion }}{{ order.receiverAddress }}
          </text>
        </view>
      </view>

      <view class="solid-card mb-3 flex flex-col gap-3 p-4">
        <text class="text-sm text-[#0F172A] font-semibold">
          商品快照
        </text>
        <view
          v-for="item in order.items"
          :key="item.id || item.skuId"
          class="flex items-center gap-3 border-t border-[#F1F5F9] pt-3"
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
            <text class="text-xs text-[#64748B]">
              {{ item.specLabel || '默认规格' }}
            </text>
            <view class="flex items-center justify-between">
              <text class="text-sm text-[#0F172A] font-medium tabular-nums">
                {{ formatMoney(item.unitPrice) }}
              </text>
              <text class="text-xs text-[#64748B] tabular-nums">
                x{{ item.qty }} · 小计 {{ formatMoney(item.subtotal) }}
              </text>
            </view>
          </view>
        </view>
      </view>

      <view class="solid-card mb-3 flex flex-col gap-2 p-4 text-sm">
        <view class="flex items-center justify-between text-[#475569]">
          <text>商品总额</text>
          <text class="text-[#0F172A] tabular-nums">
            {{ formatMoney(order.goodsAmount) }}
          </text>
        </view>
        <view class="flex items-center justify-between text-[#475569]">
          <text>运费</text>
          <text class="text-[#0F172A] tabular-nums">
            {{ formatMoney(order.freightAmount) }}
          </text>
        </view>
        <view class="flex items-center justify-between border-t border-[#F1F5F9] pt-2 font-semibold">
          <text class="text-[#0F172A]">
            实付金额
          </text>
          <text class="text-base tabular-nums" :style="{ color: BRAND_CONFIG.price }">
            {{ formatMoney(order.payAmount) }}
          </text>
        </view>
      </view>

      <view
        v-if="order.latestAfterSale"
        class="solid-card mb-3 flex items-center justify-between gap-3 p-4"
        @click="handleViewAfterSale"
      >
        <view class="min-w-0 flex flex-1 flex-col gap-1">
          <view class="flex items-center gap-2">
            <text class="text-sm text-[#0F172A] font-semibold">
              最新售后记录
            </text>
            <text
              class="rounded px-1.5 py-0.5 text-[11px] font-medium"
              :style="{
                color: getAfterSaleStatusMeta(order.latestAfterSale.status).color,
                backgroundColor: getAfterSaleStatusMeta(order.latestAfterSale.status).bgColor,
              }"
            >
              {{ getAfterSaleStatusMeta(order.latestAfterSale.status).label }}
            </text>
          </view>
          <text class="truncate text-xs text-[#64748B] tabular-nums">
            {{ getAfterSaleTypeLabel(order.latestAfterSale.afterSaleType) }} · {{ order.latestAfterSale.afterSaleNo }}
          </text>
          <text class="text-xs text-[#475569] tabular-nums">
            申请退款金额：{{ formatMoney(order.latestAfterSale.refundAmount) }}
          </text>
        </view>
        <wd-icon name="right" size="16px" color="#94A3B8" />
      </view>

      <view class="solid-card flex flex-col gap-2 p-4 text-xs text-[#475569]">
        <view class="flex items-center justify-between gap-2">
          <text class="text-[#64748B]">
            订单编号
          </text>
          <view class="flex items-center gap-1.5">
            <text class="text-[#0F172A] tabular-nums">
              {{ order.orderNo }}
            </text>
            <text
              class="font-medium"
              :style="{ color: BRAND_CONFIG.primary }"
              @click="copyTextWithToast(order.orderNo, '订单编号')"
            >
              复制
            </text>
          </view>
        </view>
        <view class="flex items-center justify-between gap-2">
          <text class="text-[#64748B]">
            下单时间
          </text>
          <text class="text-[#0F172A] tabular-nums">
            {{ order.createTime || '-' }}
          </text>
        </view>
        <view v-if="order.payTime" class="flex items-center justify-between gap-2">
          <text class="text-[#64748B]">
            支付时间
          </text>
          <text class="text-[#0F172A] tabular-nums">
            {{ order.payTime }}
          </text>
        </view>
        <view v-if="order.payChannel" class="flex items-center justify-between gap-2">
          <text class="text-[#64748B]">
            支付方式
          </text>
          <text class="text-[#0F172A]">
            {{ formatPayChannel(order.payChannel) }}
          </text>
        </view>
        <view v-if="order.payOrderNo" class="flex items-center justify-between gap-2">
          <text class="text-[#64748B]">
            支付单号
          </text>
          <text class="truncate text-[#0F172A] tabular-nums">
            {{ order.payOrderNo }}
          </text>
        </view>
        <view v-if="order.receiveTime" class="flex items-center justify-between gap-2">
          <text class="text-[#64748B]">
            签收时间
          </text>
          <text class="text-[#0F172A] tabular-nums">
            {{ order.receiveTime }}
          </text>
        </view>
        <view v-if="order.closeTime" class="flex items-center justify-between gap-2">
          <text class="text-[#64748B]">
            关闭时间
          </text>
          <text class="text-[#0F172A] tabular-nums">
            {{ order.closeTime }}
          </text>
        </view>
        <view v-if="order.buyerRemark" class="flex items-start justify-between gap-4 border-t border-[#F1F5F9] pt-2">
          <text class="flex-shrink-0 text-[#64748B]">
            买家留言
          </text>
          <text class="text-right text-[#0F172A]">
            {{ order.buyerRemark }}
          </text>
        </view>
      </view>

      <view
        v-if="hasFooterActions"
        class="safe-area-bottom fixed bottom-0 left-0 right-0 z-20 flex flex-wrap items-center justify-end gap-2 border-t border-[#E2E8F0] bg-white px-4 py-2.5"
      >
        <wd-button
          v-if="canCancelOrder(order)"
          data-testid="order-cancel-btn"
          type="info"
          variant="plain"
          size="small"
          round
          :loading="operating"
          @click="handleCancelOrder"
        >
          取消订单
        </wd-button>

        <wd-button
          v-if="canPayOrder(order)"
          type="primary"
          size="small"
          round
          @click="handleGoPay"
        >
          去支付
        </wd-button>

        <wd-button
          v-if="canConfirmReceiveOrder(order)"
          data-testid="order-confirm-receive-btn"
          type="primary"
          size="small"
          round
          :loading="operating"
          @click="handleConfirmReceive"
        >
          确认收货
        </wd-button>

        <wd-button
          v-if="afterSaleAction === 'VIEW_PROGRESS'"
          data-testid="order-view-after-sale-btn"
          type="primary"
          variant="plain"
          size="small"
          round
          @click="handleViewAfterSale"
        >
          查看售后进度
        </wd-button>

        <wd-button
          v-else-if="afterSaleAction === 'APPLY'"
          data-testid="order-apply-after-sale-btn"
          type="info"
          variant="plain"
          size="small"
          round
          @click="handleApplyAfterSale"
        >
          申请售后
        </wd-button>
      </view>
    </template>
  </view>
</template>
