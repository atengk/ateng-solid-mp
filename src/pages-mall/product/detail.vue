<script setup lang="ts">
/**
 * 商品详情页（纯结构化图文块零 HTML 渲染 + 实时 SKU 矩阵弹层 + 加购与直购回跳）。
 *
 * @author Ateng
 * @since 2026-12-25
 */

import { onLoad } from '@dcloudio/uni-app'
import { computed, ref } from 'vue'
import {
  getMallProductDetail,
  listMallProductSkus,

} from '@/api/mall'
import type { MallPublicProductDetailVO, MallPublicSkuVO } from '@/api/mall'
import { resolveMediaUrl } from '@/api/request'
import { AppApiError } from '@/api/types'
import EmptyState from '@/components/EmptyState.vue'
import { BRAND_CONFIG } from '@/config/brand'
import { useAuthStore } from '@/stores/auth'
import { useCartStore } from '@/stores/cart'
import { formatMoney, formatPriceRange } from '@/utils/format'
import { clampPurchaseQty, computeSpecMatrixState } from '@/utils/sku'

definePage({
  style: {
    navigationBarTitleText: '商品详情',
  },
})

const authStore = useAuthStore()
const cartStore = useCartStore()

const spuId = ref<string>('')
const detail = ref<MallPublicProductDetailVO | null>(null)
const skus = ref<MallPublicSkuVO[]>([])
const loading = ref<boolean>(false)
const errorText = ref<string>('')

const specSheetVisible = ref<boolean>(false)
const sheetIntent = ref<'cart' | 'buy' | 'select'>('select')
const refreshingSkus = ref<boolean>(false)
const submitting = ref<boolean>(false)
const selectedSpecs = ref<Record<string, string>>({})
const buyQty = ref<number>(1)

const galleryImages = computed(() => {
  if (!detail.value) {
    return []
  }
  const merged = detail.value.sliderImages.length > 0
    ? detail.value.sliderImages
    : (detail.value.coverUrl ? [detail.value.coverUrl] : [])
  return merged.map(item => resolveMediaUrl(item)).filter(Boolean)
})

const matrixState = computed(() => computeSpecMatrixState(
  detail.value?.specMode ?? 'SINGLE',
  detail.value?.specSchema ?? [],
  skus.value,
  selectedSpecs.value,
))

const activeSkuImage = computed(() => {
  const raw = matrixState.value.matchedSku?.imageUrl || detail.value?.coverUrl || ''
  return resolveMediaUrl(raw)
})

const selectedSummaryText = computed(() => {
  if (!detail.value) {
    return ''
  }
  if (detail.value.specMode === 'SINGLE') {
    return matrixState.value.matchedSku?.specLabel || '默认规格'
  }
  if (matrixState.value.matchedSku) {
    return `已选：${matrixState.value.matchedSku.specLabel}`
  }
  if (matrixState.value.missingGroupNames.length > 0) {
    return `请选择：${matrixState.value.missingGroupNames.join(' / ')}`
  }
  return '请选择规格'
})

const sheetConfirmText = computed(() => {
  if (!matrixState.value.canBuy) {
    return matrixState.value.isComplete ? '暂时缺货' : '请选择规格'
  }
  return sheetIntent.value === 'buy' ? '立即购买' : '加入购物车'
})

async function loadDetail(): Promise<void> {
  if (!spuId.value) {
    errorText.value = '缺少商品标识'
    return
  }
  loading.value = true
  errorText.value = ''
  try {
    const data = await getMallProductDetail(spuId.value)
    detail.value = data
    skus.value = data.skus
    selectedSpecs.value = {}
    buyQty.value = 1
  }
  catch (err) {
    detail.value = null
    errorText.value = err instanceof AppApiError ? err.msg : '商品详情加载失败'
  }
  finally {
    loading.value = false
  }
}

onLoad((query) => {
  if (typeof query?.id === 'string') {
    spuId.value = decodeURIComponent(query.id).trim()
  }
  loadDetail()
})

function ensureDetailLogin(): boolean {
  return authStore.ensureLogin({
    path: `/pages-mall/product/detail?id=${encodeURIComponent(spuId.value)}`,
    isTabBar: false,
  })
}

async function openSpecSheet(intent: 'cart' | 'buy' | 'select'): Promise<void> {
  if (!detail.value) {
    return
  }
  if ((intent === 'cart' || intent === 'buy') && !ensureDetailLogin()) {
    return
  }
  sheetIntent.value = intent
  specSheetVisible.value = true
  refreshingSkus.value = true
  try {
    // 弹层打开前必刷实时 SKU 价格与库存，防止展示过期快照误导下单
    const latestSkus = await listMallProductSkus(detail.value.id)
    skus.value = latestSkus
    const nextMatrix = computeSpecMatrixState(
      detail.value.specMode,
      detail.value.specSchema,
      latestSkus,
      selectedSpecs.value,
    )
    if (nextMatrix.matchedSku) {
      buyQty.value = Math.max(1, clampPurchaseQty(buyQty.value, nextMatrix.matchedSku.stock))
    }
  }
  catch (err) {
    uni.showToast({
      title: err instanceof AppApiError ? err.msg : '实时库存刷新失败',
      icon: 'none',
    })
  }
  finally {
    refreshingSkus.value = false
  }
}

function handleToggleSpecOption(groupName: string, value: string): void {
  const available = matrixState.value.optionAvailability[groupName]?.[value] ?? false
  if (!available) {
    return
  }
  if (selectedSpecs.value[groupName] === value) {
    const next = { ...selectedSpecs.value }
    delete next[groupName]
    selectedSpecs.value = next
    return
  }
  selectedSpecs.value = {
    ...selectedSpecs.value,
    [groupName]: value,
  }
  const nextMatrix = computeSpecMatrixState(
    detail.value?.specMode ?? 'SINGLE',
    detail.value?.specSchema ?? [],
    skus.value,
    selectedSpecs.value,
  )
  if (nextMatrix.matchedSku && nextMatrix.maxQty > 0) {
    buyQty.value = clampPurchaseQty(buyQty.value, nextMatrix.maxQty)
  }
}

function handlePreviewImage(currentUrl: string, urls: string[]): void {
  uni.previewImage({
    current: currentUrl,
    urls,
  })
}

async function handleSheetConfirm(): Promise<void> {
  if (!detail.value || submitting.value) {
    return
  }
  if (!ensureDetailLogin()) {
    specSheetVisible.value = false
    return
  }
  const matched = matrixState.value.matchedSku
  if (!matched || !matrixState.value.canBuy) {
    uni.showToast({
      title: matrixState.value.isComplete ? '该规格暂时缺货' : '请先选择完整规格',
      icon: 'none',
    })
    return
  }
  const qty = clampPurchaseQty(buyQty.value, matched.stock)
  if (qty <= 0) {
    uni.showToast({ title: '商品库存不足', icon: 'none' })
    return
  }

  if (sheetIntent.value === 'buy') {
    specSheetVisible.value = false
    uni.navigateTo({
      url: `/pages-mall/order/confirm?source=DIRECT_BUY&skuId=${encodeURIComponent(matched.id)}&qty=${qty}`,
      fail: () => {
        uni.showToast({ title: '结算页面将在后续交易切片开放', icon: 'none' })
      },
    })
    return
  }

  submitting.value = true
  try {
    await cartStore.addItem(matched.id, qty)
    specSheetVisible.value = false
    uni.showToast({ title: '已加入购物车', icon: 'none' })
  }
  catch (err) {
    uni.showToast({
      title: err instanceof AppApiError ? err.msg : '加入购物车失败',
      icon: 'none',
    })
  }
  finally {
    submitting.value = false
  }
}

function handleGoHome(): void {
  uni.switchTab({ url: '/pages/home/index' })
}

function handleGoCart(): void {
  uni.switchTab({ url: '/pages/cart/index' })
}
</script>

<template>
  <view class="min-h-screen bg-canvas pb-24">
    <view v-if="errorText" class="p-4">
      <EmptyState
        icon="exclamation-circle"
        title="商品暂不可浏览"
        :description="errorText"
        action-text="重新加载"
        @action="loadDetail"
      />
    </view>

    <template v-else-if="detail">
      <swiper
        v-if="galleryImages.length > 0"
        class="h-96 w-full bg-white"
        circular
        indicator-dots
        :indicator-active-color="BRAND_CONFIG.primary"
      >
        <swiper-item
          v-for="imgUrl in galleryImages"
          :key="imgUrl"
          @click="handlePreviewImage(imgUrl, galleryImages)"
        >
          <image :src="imgUrl" mode="aspectFill" class="h-full w-full" />
        </swiper-item>
      </swiper>

      <view class="flex flex-col gap-3 p-4">
        <view class="solid-card flex flex-col gap-2 p-4">
          <view class="flex items-baseline justify-between gap-2">
            <text
              class="text-2xl font-bold tabular-nums"
              :style="{ color: BRAND_CONFIG.price }"
            >
              {{ formatPriceRange(detail.minPrice, detail.maxPrice) }}
            </text>
            <text class="text-xs text-[#64748B]">
              已售 {{ detail.salesCount }} · 库存 {{ detail.totalStock }}
            </text>
          </view>
          <text class="text-base text-[#0F172A] font-semibold leading-snug">
            {{ detail.spuName }}
          </text>
          <text v-if="detail.subtitle" class="text-sm text-[#475569]">
            {{ detail.subtitle }}
          </text>
        </view>

        <view
          class="solid-card flex items-center justify-between px-4 py-3.5"
          @click="openSpecSheet('select')"
        >
          <view class="flex items-center gap-2">
            <text class="text-xs text-[#64748B]">
              规格
            </text>
            <text class="text-sm text-[#0F172A]">
              {{ selectedSummaryText }}
            </text>
          </view>
          <wd-icon name="right" size="16px" color="#94A3B8" />
        </view>

        <view class="solid-card flex flex-col gap-3 p-4">
          <text class="text-sm text-[#0F172A] font-semibold">
            商品详情
          </text>

          <view v-if="detail.detailBlocks.length > 0" class="flex flex-col gap-3">
            <template v-for="(block, index) in detail.detailBlocks" :key="index">
              <text
                v-if="block.type === 'TEXT' && block.content"
                class="whitespace-pre-wrap text-sm text-[#334155] leading-relaxed"
              >
                {{ block.content }}
              </text>
              <view v-else-if="block.type === 'IMAGE' && block.imageUrl" class="flex flex-col gap-1">
                <image
                  :src="resolveMediaUrl(block.imageUrl)"
                  mode="widthFix"
                  class="w-full rounded-lg bg-[#F1F5F9]"
                  @click="handlePreviewImage(resolveMediaUrl(block.imageUrl), [resolveMediaUrl(block.imageUrl)])"
                />
                <text v-if="block.caption" class="text-center text-xs text-[#64748B]">
                  {{ block.caption }}
                </text>
              </view>
            </template>
          </view>

          <text v-else class="py-4 text-center text-xs text-[#94A3B8]">
            暂无图文详情介绍
          </text>
        </view>
      </view>

      <view
        class="safe-area-bottom fixed bottom-0 left-0 right-0 z-20 flex items-center gap-3 border-t border-[#E2E8F0] bg-white px-4 py-2.5"
      >
        <view class="flex items-center gap-4">
          <view class="flex flex-col items-center gap-0.5 text-xs text-[#475569]" @click="handleGoHome">
            <wd-icon name="home" size="20px" color="#475569" />
            <text>首页</text>
          </view>
          <view class="relative flex flex-col items-center gap-0.5 text-xs text-[#475569]" @click="handleGoCart">
            <wd-icon name="gift" size="20px" color="#475569" />
            <text>购物车</text>
            <view
              v-if="cartStore.badgeCount > 0"
              class="absolute rounded-full px-1 text-[10px] text-white leading-tight -right-2 -top-1"
              :style="{ backgroundColor: BRAND_CONFIG.price }"
            >
              {{ cartStore.badgeCount > 99 ? '99+' : cartStore.badgeCount }}
            </view>
          </view>
        </view>

        <view class="flex flex-1 gap-2">
          <wd-button
            data-testid="detail-add-cart"
            class="flex-1"
            type="primary"
            variant="soft"
            round
            block
            @click="openSpecSheet('cart')"
          >
            加入购物车
          </wd-button>
          <wd-button
            data-testid="detail-buy-now"
            class="flex-1"
            type="primary"
            round
            block
            @click="openSpecSheet('buy')"
          >
            立即购买
          </wd-button>
        </view>
      </view>

      <wd-popup
        v-model="specSheetVisible"
        position="bottom"
        closable
        :z-index="100"
        safe-area-inset-bottom
        custom-style="border-top-left-radius: 16px; border-top-right-radius: 16px;"
      >
        <view class="flex flex-col gap-4 p-4">
          <view class="flex items-end gap-3 pr-6">
            <image
              :src="activeSkuImage"
              mode="aspectFill"
              class="h-20 w-20 flex-shrink-0 rounded-lg bg-[#F1F5F9]"
            />
            <view class="flex flex-col gap-1">
              <text
                class="text-xl font-bold tabular-nums"
                :style="{ color: BRAND_CONFIG.price }"
              >
                {{ matrixState.matchedSku ? formatMoney(matrixState.matchedSku.price) : formatPriceRange(detail.minPrice, detail.maxPrice) }}
              </text>
              <text class="text-xs text-[#64748B]">
                {{ refreshingSkus ? '正在刷新实时库存...' : (matrixState.matchedSku ? `库存 ${matrixState.matchedSku.stock} 件` : `总库存 ${detail.totalStock} 件`) }}
              </text>
              <text class="text-xs text-[#475569]">
                {{ selectedSummaryText }}
              </text>
            </view>
          </view>

          <scroll-view v-if="detail.specMode === 'MULTI' && detail.specSchema.length > 0" scroll-y class="max-h-60">
            <view class="flex flex-col gap-4">
              <view
                v-for="group in detail.specSchema"
                :key="group.name"
                class="flex flex-col gap-2"
              >
                <text class="text-sm text-[#0F172A] font-medium">
                  {{ group.name }}
                </text>
                <view class="flex flex-wrap gap-2">
                  <view
                    v-for="val in group.values"
                    :key="val"
                    :data-testid="`detail-spec-option-${val}`"
                    class="border rounded-lg px-3 py-1.5 text-xs"
                    :class="!(matrixState.optionAvailability[group.name]?.[val] ?? false) ? 'opacity-40 line-through' : ''"
                    :style="selectedSpecs[group.name] === val
                      ? { borderColor: BRAND_CONFIG.primary, backgroundColor: BRAND_CONFIG.primarySoft, color: BRAND_CONFIG.primary }
                      : { borderColor: 'rgba(15, 23, 42, 0.12)', color: '#334155', backgroundColor: '#FFFFFF' }"
                    @click="handleToggleSpecOption(group.name, val)"
                  >
                    {{ val }}
                  </view>
                </view>
              </view>
            </view>
          </scroll-view>

          <view class="flex items-center justify-between py-1">
            <text class="text-sm text-[#0F172A] font-medium">
              购买数量
            </text>
            <wd-input-number
              v-model="buyQty"
              :min="1"
              :max="Math.max(1, matrixState.maxQty || 1)"
              :disabled="!matrixState.canBuy"
            />
          </view>

          <wd-button
            type="primary"

            round block
            :disabled="!matrixState.canBuy || refreshingSkus"
            :loading="submitting"
            @click="handleSheetConfirm"
          >
            {{ sheetConfirmText }}
          </wd-button>
        </view>
      </wd-popup>
    </template>
  </view>
</template>
