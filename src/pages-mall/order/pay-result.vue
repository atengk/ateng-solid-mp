<script setup lang="ts">
/**
 * 双态收银台与支付结果页（微信 JSAPI 轮询收敛 / H5 沙箱模拟支付 + 实时倒计时与降级卡片）。
 *
 * @author Ateng
 * @since 2026-12-25
 */

import { onLoad } from '@dcloudio/uni-app'
import { computed, onUnmounted, ref } from 'vue'
import { getMallOrderDetail } from '@/api/mall'
import type { MallOrderVO } from '@/api/mall'
import { APP_ERROR_CODES, AppApiError } from '@/api/types'
import EmptyState from '@/components/EmptyState.vue'
import { BRAND_CONFIG } from '@/config/brand'
import {
  executeMockSandboxPay,
  executeWechatJsapiPayAndPoll,
} from '@/pages-mall/data/checkout-flow'
import { useAuthStore } from '@/stores/auth'
import { formatCountdown, formatMoney } from '@/utils/format'
import { isWechatMiniProgram } from '@/utils/platform'

definePage({
  style: {
    navigationBarTitleText: '收银台',
  },
})

const authStore = useAuthStore()
const isMpWeixin = isWechatMiniProgram()

const orderNo = ref<string>('')
const order = ref<MallOrderVO | null>(null)
const loading = ref<boolean>(false)
const paying = ref<boolean>(false)
const pollingTip = ref<string>('')
const errorText = ref<string>('')
const countdownText = ref<string>('')

let countdownTimer: ReturnType<typeof setInterval> | null = null
let expiredRefreshTriggered = false

const isPaid = computed(() => {
  const status = order.value?.status
  return status === 'PENDING_SHIP' || status === 'SHIPPED' || status === 'COMPLETED'
})

const isClosed = computed(() => order.value?.status === 'CLOSED')

const isPayUnavailableDegraded = computed(
  () => order.value?.status === 'PENDING_PAY' && !order.value.payAvailable && !order.value.mockPayEnabled,
)

function stopCountdown(): void {
  if (countdownTimer) {
    clearInterval(countdownTimer)
    countdownTimer = null
  }
}

onUnmounted(() => {
  stopCountdown()
})

async function refreshOrderDetail(): Promise<void> {
  if (!orderNo.value) {
    return
  }
  const latest = await getMallOrderDetail(orderNo.value)
  order.value = latest
  if (latest.status !== 'PENDING_PAY') {
    stopCountdown()
    countdownText.value = ''
    uni.setNavigationBarTitle({ title: latest.status === 'CLOSED' ? '订单已关闭' : '支付成功' })
  }
}

function tickCountdown(): void {
  if (!order.value || order.value.status !== 'PENDING_PAY') {
    stopCountdown()
    return
  }
  const result = formatCountdown(order.value.expireTime)
  countdownText.value = result.text
  if (result.expired && !expiredRefreshTriggered) {
    expiredRefreshTriggered = true
    stopCountdown()
    uni.showToast({ title: '订单已超时关闭，正在刷新状态', icon: 'none' })
    refreshOrderDetail().catch(() => {})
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

async function loadOrder(): Promise<void> {
  if (!orderNo.value) {
    errorText.value = '缺少订单号'
    return
  }
  loading.value = true
  errorText.value = ''
  try {
    await refreshOrderDetail()
    startCountdown()
  }
  catch (err) {
    errorText.value = err instanceof AppApiError ? err.msg : '订单信息加载失败'
  }
  finally {
    loading.value = false
  }
}

onLoad((query) => {
  orderNo.value = typeof query?.orderNo === 'string' ? decodeURIComponent(query.orderNo).trim() : ''
  if (!authStore.ensureLogin({
    path: `/pages-mall/order/pay-result?orderNo=${encodeURIComponent(orderNo.value)}`,
    isTabBar: false,
  })) {
    return
  }
  loadOrder()
})

async function handlePayError(err: unknown, fallback: string): Promise<void> {
  if (err instanceof AppApiError && err.code === APP_ERROR_CODES.ORDER_TIMEOUT_CLOSED) {
    uni.showToast({ title: err.msg || '订单已超时关闭', icon: 'none' })
    await refreshOrderDetail().catch(() => {})
    return
  }
  uni.showToast({
    title: err instanceof AppApiError ? err.msg : (err instanceof Error ? err.message : fallback),
    icon: 'none',
  })
}

async function handleWechatPay(): Promise<void> {
  if (paying.value || !order.value) {
    return
  }
  paying.value = true
  pollingTip.value = '正在调起微信支付...'
  try {
    const result = await executeWechatJsapiPayAndPoll(order.value.orderNo)
    if (result.order) {
      order.value = result.order
    }
    if (result.paid) {
      stopCountdown()
      uni.setNavigationBarTitle({ title: '支付成功' })
      uni.showToast({ title: '支付成功', icon: 'none' })
    }
    else {
      uni.showToast({ title: '支付结果确认中，请稍后刷新订单', icon: 'none' })
    }
  }
  catch (err) {
    await handlePayError(err, '微信支付未完成')
  }
  finally {
    pollingTip.value = ''
    paying.value = false
  }
}

async function handleMockPay(): Promise<void> {
  if (paying.value || !order.value) {
    return
  }
  paying.value = true
  pollingTip.value = '正在确认模拟支付...'
  try {
    const res = await executeMockSandboxPay(order.value.orderNo)
    if (res.confirmed) {
      await refreshOrderDetail().catch(() => {})
      if (order.value && order.value.status === 'PENDING_PAY') {
        order.value = { ...order.value, status: res.orderStatus || 'PENDING_SHIP' }
      }
      stopCountdown()
      uni.setNavigationBarTitle({ title: '支付成功' })
      uni.showToast({ title: '模拟支付成功', icon: 'none' })
    }
    else {
      uni.showToast({ title: res.message || '模拟支付未确认', icon: 'none' })
    }
  }
  catch (err) {
    await handlePayError(err, '模拟支付失败')
  }
  finally {
    pollingTip.value = ''
    paying.value = false
  }
}

function handleViewOrder(): void {
  if (!order.value) {
    return
  }
  uni.redirectTo({
    url: `/pages-mall/order/detail?orderNo=${encodeURIComponent(order.value.orderNo)}`,
    fail: () => {
      uni.showToast({ title: '订单详情打开失败，请稍后重试', icon: 'none' })
    },
  })
}

function handleGoHome(): void {
  uni.switchTab({ url: '/pages/home/index' })
}
</script>

<template>
  <view class="min-h-screen bg-canvas p-4">
    <EmptyState
      v-if="errorText"
      icon="exclamation-circle"
      title="收银台加载失败"
      :description="errorText"
      action-text="重新加载"
      @action="loadOrder"
    />

    <template v-else-if="order">
      <view v-if="isPaid" class="solid-card flex flex-col items-center gap-4 px-6 py-10 text-center">
        <view class="h-14 w-14 flex items-center justify-center rounded-full bg-[#ECFDF5]">
          <wd-icon name="check-circle-fill" size="34px" :color="BRAND_CONFIG.success" />
        </view>
        <text class="text-lg text-[#0F172A] font-semibold">
          支付成功
        </text>
        <text class="text-2xl font-bold tabular-nums" :style="{ color: BRAND_CONFIG.price }">
          {{ formatMoney(order.payAmount) }}
        </text>
        <text class="text-xs text-[#64748B]">
          订单号：{{ order.orderNo }}
        </text>
        <view class="mt-2 w-full flex flex-col gap-3">
          <wd-button type="primary" round block @click="handleViewOrder">
            查看订单
          </wd-button>
          <wd-button type="primary" variant="plain" round block @click="handleGoHome">
            返回首页
          </wd-button>
        </view>
      </view>

      <view v-else-if="isClosed" class="solid-card flex flex-col items-center gap-4 px-6 py-10 text-center">
        <view class="h-14 w-14 flex items-center justify-center rounded-full bg-[#F1F5F9]">
          <wd-icon name="close-circle-fill" size="34px" color="#64748B" />
        </view>
        <text class="text-lg text-[#0F172A] font-semibold">
          订单已关闭
        </text>
        <text class="text-sm text-[#475569]">
          {{ order.closeReason || '订单已超时或已取消，如需购买请重新下单。' }}
        </text>
        <view class="mt-2 w-full flex flex-col gap-3">
          <wd-button type="primary" round block @click="handleViewOrder">
            查看订单详情
          </wd-button>
          <wd-button type="primary" variant="plain" round block @click="handleGoHome">
            返回首页
          </wd-button>
        </view>
      </view>

      <view v-else class="flex flex-col gap-4">
        <view class="solid-card flex flex-col items-center gap-2 px-6 py-8 text-center">
          <text class="text-xs text-[#64748B]">
            订单应付金额
          </text>
          <text class="text-3xl font-bold tabular-nums" :style="{ color: BRAND_CONFIG.price }">
            {{ formatMoney(order.payAmount) }}
          </text>
          <text v-if="countdownText" class="text-xs font-medium tabular-nums" :style="{ color: BRAND_CONFIG.warning }">
            支付剩余时间：{{ countdownText }}
          </text>
          <text class="text-xs text-[#94A3B8]">
            订单号：{{ order.orderNo }}
          </text>
        </view>

        <view
          v-if="isPayUnavailableDegraded"
          class="solid-card flex flex-col items-center gap-3 px-6 py-8 text-center"
        >
          <wd-icon name="info-circle" size="28px" :color="BRAND_CONFIG.warning" />
          <text class="text-sm text-[#0F172A] font-semibold">
            当前暂未开启在线支付
          </text>
          <text class="text-xs text-[#64748B] leading-relaxed">
            门店支付渠道尚未配置或暂时停用，订单已保留，请稍后刷新重试或联系客服。
          </text>
          <wd-button type="primary" variant="plain" round block @click="loadOrder">
            刷新支付状态
          </wd-button>
        </view>

        <view v-else class="flex flex-col gap-3">
          <template v-if="isMpWeixin">
            <wd-button
              v-if="order.payAvailable"
              type="primary"

              round block
              :loading="paying"
              @click="handleWechatPay"
            >
              {{ pollingTip || '微信支付' }}
            </wd-button>
            <wd-button
              v-if="order.mockPayEnabled"
              data-testid="pay-mock-confirm"
              type="primary"
              variant="soft"

              round block
              :loading="paying"
              @click="handleMockPay"
            >
              模拟支付（仅非生产）
            </wd-button>
          </template>

          <view v-else-if="order.mockPayEnabled" class="solid-card flex flex-col gap-3 p-5">
            <view class="flex items-center gap-2">
              <wd-icon name="check-circle" size="18px" :color="BRAND_CONFIG.primary" />
              <text class="text-sm text-[#0F172A] font-semibold">
                沙箱模拟收银台（仅非生产）
              </text>
            </view>
            <text class="text-xs text-[#64748B] leading-relaxed">
              点击确认后将调用受控模拟支付接口并穿透真实回调验签流程，自动推进订单至待发货状态。
            </text>
            <wd-button
              data-testid="pay-mock-confirm"
              type="primary"

              round block
              :loading="paying"
              @click="handleMockPay"
            >
              {{ pollingTip || '确认模拟支付' }}
            </wd-button>
          </view>

          <wd-button type="primary" variant="plain" round block @click="loadOrder">
            刷新订单状态
          </wd-button>
        </view>
      </view>
    </template>
  </view>
</template>
