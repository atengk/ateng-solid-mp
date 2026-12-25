<script setup lang="ts">
/**
 * 结算确认页（支持 CART/DIRECT_BUY 刷新不丢态、并发加载、128023 跳价重拉与 clientOrderToken 防重）。
 *
 * @author Ateng
 * @since 2026-12-25
 */

import { onLoad, onShow } from '@dcloudio/uni-app'
import { computed, ref } from 'vue'
import {
  listMallAddresses,

  previewMallOrder,
} from '@/api/mall'
import type { MallAddressVO, MallOrderPreviewVO, MallOrderSource } from '@/api/mall'
import { resolveMediaUrl } from '@/api/request'
import { AppApiError } from '@/api/types'
import EmptyState from '@/components/EmptyState.vue'
import { BRAND_CONFIG } from '@/config/brand'
import {
  generateClientOrderToken,
  pickDefaultAddress,
  submitOrderWithGuards,
} from '@/pages-mall/data/checkout-flow'
import { consumeSelectedCheckoutAddress } from '@/pages-mall/data/checkout-session'
import { useAuthStore } from '@/stores/auth'
import { formatMoney } from '@/utils/format'

definePage({
  style: {
    navigationBarTitleText: '确认订单',
  },
})

const authStore = useAuthStore()

const source = ref<MallOrderSource>('CART')
const skuId = ref<string>('')
const qty = ref<number>(1)

const preview = ref<MallOrderPreviewVO | null>(null)
const addresses = ref<MallAddressVO[]>([])
const selectedAddress = ref<MallAddressVO | null>(null)
const buyerRemark = ref<string>('')
const clientOrderToken = ref<string>(generateClientOrderToken())

const loading = ref<boolean>(false)
const submitting = ref<boolean>(false)
const errorText = ref<string>('')
let hasLoadedOnce = false

const currentRouteWithQuery = computed(() => {
  if (source.value === 'DIRECT_BUY' && skuId.value) {
    return `/pages-mall/order/confirm?source=DIRECT_BUY&skuId=${encodeURIComponent(skuId.value)}&qty=${qty.value}`
  }
  return '/pages-mall/order/confirm?source=CART'
})

function buildPreviewPayload() {
  return source.value === 'DIRECT_BUY'
    ? { source: 'DIRECT_BUY' as const, skuId: skuId.value, qty: qty.value }
    : { source: 'CART' as const }
}

async function loadPreviewOnly(): Promise<void> {
  preview.value = await previewMallOrder(buildPreviewPayload())
}

async function loadConfirmData(): Promise<void> {
  loading.value = true
  errorText.value = ''
  try {
    const [previewRes, addressList] = await Promise.all([
      previewMallOrder(buildPreviewPayload()),
      listMallAddresses(),
    ])
    preview.value = previewRes
    addresses.value = addressList
    selectedAddress.value = pickDefaultAddress(addressList, selectedAddress.value?.id)
    hasLoadedOnce = true
  }
  catch (err) {
    preview.value = null
    errorText.value = err instanceof AppApiError ? err.msg : '结算信息加载失败，请稍后重试'
  }
  finally {
    loading.value = false
  }
}

onLoad((query) => {
  source.value = query?.source === 'DIRECT_BUY' ? 'DIRECT_BUY' : 'CART'
  skuId.value = typeof query?.skuId === 'string' ? decodeURIComponent(query.skuId).trim() : ''
  const parsedQty = Number(query?.qty ?? 1)
  qty.value = Number.isFinite(parsedQty) && parsedQty >= 1 ? Math.floor(parsedQty) : 1
  clientOrderToken.value = generateClientOrderToken()
})

onShow(() => {
  if (!authStore.ensureLogin({ path: currentRouteWithQuery.value, isTabBar: false })) {
    return
  }
  const picked = consumeSelectedCheckoutAddress()
  if (picked) {
    selectedAddress.value = picked
  }
  if (!hasLoadedOnce) {
    loadConfirmData()
  }
  else if (!selectedAddress.value) {
    listMallAddresses()
      .then((list) => {
        addresses.value = list
        selectedAddress.value = pickDefaultAddress(list)
      })
      .catch(() => {})
  }
})

function handleSelectAddress(): void {
  const selectedIdParam = selectedAddress.value?.id
    ? `&selectedId=${encodeURIComponent(selectedAddress.value.id)}`
    : ''
  uni.navigateTo({
    url: `/pages-mall/address/list?select=1${selectedIdParam}`,
  })
}

async function handleSubmitOrder(): Promise<void> {
  if (submitting.value || !preview.value) {
    return
  }
  if (!selectedAddress.value) {
    uni.showToast({ title: '请先选择收货地址', icon: 'none' })
    handleSelectAddress()
    return
  }
  submitting.value = true
  try {
    await submitOrderWithGuards({
      request: {
        source: source.value,
        skuId: source.value === 'DIRECT_BUY' ? skuId.value : undefined,
        qty: source.value === 'DIRECT_BUY' ? qty.value : undefined,
        addressId: selectedAddress.value.id,
        expectedPayAmount: preview.value.payAmount,
        clientOrderToken: clientOrderToken.value,
        buyerRemark: buyerRemark.value.trim() || undefined,
      },
      onPriceChanged: async () => {
        // 遇 128023 跳价时自动重拉最新金额预览并刷新新防重令牌
        clientOrderToken.value = generateClientOrderToken()
        await loadPreviewOnly()
      },
    })
  }
  finally {
    submitting.value = false
  }
}
</script>

<template>
  <view class="min-h-screen bg-canvas p-4 pb-28">
    <EmptyState
      v-if="errorText"
      icon="exclamation-circle"
      title="无法发起结算"
      :description="errorText"
      action-text="重新加载"
      @action="loadConfirmData"
    />

    <template v-else-if="preview">
      <view
        class="solid-card mb-3 flex items-center justify-between gap-3 p-4"
        @click="handleSelectAddress"
      >
        <view v-if="selectedAddress" class="min-w-0 flex flex-1 flex-col gap-1">
          <view class="flex items-center gap-2">
            <wd-icon name="location" size="16px" :color="BRAND_CONFIG.primary" />
            <text class="text-sm text-[#0F172A] font-semibold">
              {{ selectedAddress.receiverName }}
            </text>
            <text class="text-sm text-[#475569] tabular-nums">
              {{ selectedAddress.receiverPhone }}
            </text>
          </view>
          <text class="text-xs text-[#475569] leading-relaxed">
            {{ selectedAddress.provinceName }} {{ selectedAddress.cityName }} {{ selectedAddress.districtName }} {{ selectedAddress.detailAddress }}
          </text>
        </view>
        <view v-else class="flex flex-1 items-center gap-2 text-sm text-[#475569]">
          <wd-icon name="plus-circle" size="18px" :color="BRAND_CONFIG.primary" />
          <text>请添加或选择收货地址</text>
        </view>
        <wd-icon name="right" size="16px" color="#94A3B8" />
      </view>

      <view class="solid-card mb-3 flex flex-col gap-3 p-4">
        <text class="text-sm text-[#0F172A] font-semibold">
          商品清单（共 {{ preview.totalQty }} 件）
        </text>
        <view
          v-for="item in preview.items"
          :key="item.skuId"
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
              <text class="text-sm font-semibold tabular-nums" :style="{ color: BRAND_CONFIG.price }">
                {{ formatMoney(item.unitPrice) }}
              </text>
              <text class="text-xs text-[#64748B]">
                x{{ item.qty }}
              </text>
            </view>
          </view>
        </view>
      </view>

      <view class="solid-card mb-3 flex flex-col gap-2 p-4 text-sm">
        <view class="flex items-center justify-between text-[#475569]">
          <text>商品金额</text>
          <text class="text-[#0F172A] tabular-nums">
            {{ formatMoney(preview.goodsAmount) }}
          </text>
        </view>
        <view class="flex items-center justify-between text-[#475569]">
          <text>运费</text>
          <text class="text-[#0F172A] tabular-nums">
            {{ formatMoney(preview.freightAmount) }}
          </text>
        </view>
        <view class="flex items-center justify-between border-t border-[#F1F5F9] pt-2 font-semibold">
          <text class="text-[#0F172A]">
            应付总额
          </text>
          <text class="text-base tabular-nums" :style="{ color: BRAND_CONFIG.price }">
            {{ formatMoney(preview.payAmount) }}
          </text>
        </view>
      </view>

      <view class="solid-card flex flex-col gap-1.5 p-4">
        <text class="text-xs text-[#64748B]">
          买家留言（选填）
        </text>
        <wd-input
          v-model="buyerRemark"
          :maxlength="255"
          clearable
          placeholder="填写配送偏好或其他备注信息"
        />
      </view>

      <view
        class="safe-area-bottom fixed bottom-0 left-0 right-0 z-20 flex items-center justify-between gap-3 border-t border-[#E2E8F0] bg-white px-4 py-2.5"
      >
        <view class="flex items-baseline gap-1">
          <text class="text-xs text-[#475569]">
            实付
          </text>
          <text class="text-lg font-bold tabular-nums" :style="{ color: BRAND_CONFIG.price }">
            {{ formatMoney(preview.payAmount) }}
          </text>
        </view>

        <wd-button
          data-testid="confirm-submit-order"
          type="primary"
          round
          :loading="submitting"
          :disabled="loading"
          @click="handleSubmitOrder"
        >
          提交订单
        </wd-button>
      </view>
    </template>
  </view>
</template>
