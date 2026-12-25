<script setup lang="ts">
/**
 * 售后单列表页（按单值售后状态筛选、下拉刷新/触底分页、直达独立售后详情）。
 *
 * @author Ateng
 * @since 2026-12-25
 */

import { onPullDownRefresh, onReachBottom, onShow } from '@dcloudio/uni-app'
import { computed, ref } from 'vue'
import { pageMallAfterSales } from '@/api/mall'
import type { MallAfterSaleStatus, MallAfterSaleVO } from '@/api/mall'
import { resolveMediaUrl } from '@/api/request'
import { AppApiError } from '@/api/types'
import EmptyState from '@/components/EmptyState.vue'
import { BRAND_CONFIG } from '@/config/brand'
import {
  AFTER_SALE_STATUS_TABS,
  getAfterSaleStatusMeta,
  getAfterSaleTypeLabel,
} from '@/pages-mall/data/fulfillment-flow'
import { useAuthStore } from '@/stores/auth'
import { formatMoney } from '@/utils/format'

definePage({
  style: {
    navigationBarTitleText: '售后服务',
    enablePullDownRefresh: true,
  },
})

const PAGE_SIZE = 10

const authStore = useAuthStore()

const activeStatus = ref<'' | MallAfterSaleStatus>('')
const records = ref<MallAfterSaleVO[]>([])
const currentPage = ref<number>(1)
const totalPages = ref<number>(1)
const loading = ref<boolean>(false)
const loadingMore = ref<boolean>(false)
const errorText = ref<string>('')

const hasMore = computed(() => currentPage.value < totalPages.value)

async function fetchPage(page: number, reset: boolean): Promise<void> {
  if (reset) {
    loading.value = true
    errorText.value = ''
  }
  else {
    loadingMore.value = true
  }
  try {
    const res = await pageMallAfterSales({
      current: page,
      size: PAGE_SIZE,
      status: activeStatus.value || undefined,
    })
    records.value = reset ? res.records : [...records.value, ...res.records]
    currentPage.value = res.current || page
    totalPages.value = res.pages > 0 ? res.pages : 1
  }
  catch (err) {
    if (reset) {
      records.value = []
      errorText.value = err instanceof AppApiError ? err.msg : '售后列表加载失败'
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

onShow(() => {
  if (!authStore.ensureLogin({ path: '/pages-mall/after-sale/list', isTabBar: false })) {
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

function handleSelectTab(status: '' | MallAfterSaleStatus): void {
  if (activeStatus.value === status && !errorText.value) {
    return
  }
  activeStatus.value = status
  fetchPage(1, true)
}

function handleOpenDetail(item: MallAfterSaleVO): void {
  uni.navigateTo({
    url: `/pages-mall/after-sale/detail?afterSaleNo=${encodeURIComponent(item.afterSaleNo)}`,
  })
}
</script>

<template>
  <view class="min-h-screen bg-canvas">
    <view class="sticky top-0 z-10 border-b border-[#E2E8F0] bg-white">
      <scroll-view scroll-x class="whitespace-nowrap px-2">
        <view class="inline-flex items-center">
          <view
            v-for="tab in AFTER_SALE_STATUS_TABS"
            :key="tab.key"
            :data-testid="`after-sale-tab-${tab.key}`"
            class="relative px-3.5 py-3 text-sm"
            :class="activeStatus === tab.status ? 'font-semibold' : 'text-[#475569]'"
            :style="activeStatus === tab.status ? { color: BRAND_CONFIG.primary } : {}"
            @click="handleSelectTab(tab.status)"
          >
            <text>{{ tab.label }}</text>
            <view
              v-if="activeStatus === tab.status"
              class="absolute bottom-0 left-1/2 h-0.5 w-7 rounded-full -translate-x-1/2"
              :style="{ backgroundColor: BRAND_CONFIG.primary }"
            />
          </view>
        </view>
      </scroll-view>
    </view>

    <view class="flex flex-col gap-3 p-4">
      <EmptyState
        v-if="errorText"
        icon="exclamation-circle"
        title="售后列表加载失败"
        :description="errorText"
        action-text="重新加载"
        @action="fetchPage(1, true)"
      />

      <EmptyState
        v-else-if="!loading && records.length === 0"
        icon="headset"
        title="暂无售后记录"
        description="如需办理退款或退货，可在订单详情中发起整单售后。"
      />

      <template v-else>
        <view
          v-for="item in records"
          :key="item.afterSaleNo"
          :data-testid="`after-sale-card-${item.afterSaleNo}`"
          class="solid-card flex flex-col gap-3 p-4"
          @click="handleOpenDetail(item)"
        >
          <view class="flex items-center justify-between gap-2">
            <text class="truncate text-xs text-[#64748B] tabular-nums">
              售后单：{{ item.afterSaleNo }}
            </text>
            <view class="flex flex-shrink-0 items-center gap-1.5">
              <text class="rounded bg-[#F1F5F9] px-1.5 py-0.5 text-[11px] text-[#475569]">
                {{ getAfterSaleTypeLabel(item.afterSaleType) }}
              </text>
              <text
                class="rounded px-2 py-0.5 text-xs font-medium"
                :style="{
                  color: getAfterSaleStatusMeta(item.status).color,
                  backgroundColor: getAfterSaleStatusMeta(item.status).bgColor,
                }"
              >
                {{ getAfterSaleStatusMeta(item.status).label }}
              </text>
            </view>
          </view>

          <view class="flex flex-col gap-2">
            <view
              v-for="product in item.items"
              :key="product.id || product.skuId"
              class="flex items-center gap-3"
            >
              <image
                :src="resolveMediaUrl(product.imageUrl)"
                mode="aspectFill"
                class="h-14 w-14 flex-shrink-0 rounded-lg bg-[#F1F5F9]"
              />
              <view class="min-w-0 flex flex-1 flex-col gap-1">
                <text class="truncate text-sm text-[#0F172A]">
                  {{ product.spuName }}
                </text>
                <text class="truncate text-xs text-[#64748B]">
                  {{ product.specLabel || '默认规格' }} · x{{ product.qty }}
                </text>
              </view>
            </view>
          </view>

          <view class="flex flex-col gap-1 border-t border-[#F1F5F9] pt-2.5 text-xs">
            <text class="truncate text-[#475569]">
              申请原因：{{ item.reason }}
            </text>
            <view class="flex items-center justify-between gap-2">
              <text class="text-[#94A3B8] tabular-nums">
                {{ item.createTime }}
              </text>
              <view class="flex items-baseline gap-1">
                <text class="text-[#64748B]">
                  退款金额
                </text>
                <text class="text-sm font-bold tabular-nums" :style="{ color: BRAND_CONFIG.price }">
                  {{ formatMoney(item.refundAmount) }}
                </text>
              </view>
            </view>
          </view>
        </view>

        <view class="py-4 text-center text-xs text-[#94A3B8]">
          {{ loadingMore ? '加载中...' : (hasMore ? '上拉加载更多' : '没有更多售后记录了') }}
        </view>
      </template>
    </view>
  </view>
</template>
