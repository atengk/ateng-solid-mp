<script setup lang="ts">
/**
 * 商品搜索、分类筛选与四态排序分页列表页（pages-mall 分包）。
 *
 * @author Ateng
 * @since 2026-12-25
 */

import { onLoad, onPullDownRefresh, onReachBottom } from '@dcloudio/uni-app'
import { computed, ref } from 'vue'
import {

  pageMallProducts,
} from '@/api/mall'
import type { MallProductSort, MallPublicProductCardVO } from '@/api/mall'
import { resolveMediaUrl } from '@/api/request'
import { AppApiError } from '@/api/types'
import EmptyState from '@/components/EmptyState.vue'
import { BRAND_CONFIG } from '@/config/brand'
import { formatPriceRange } from '@/utils/format'

definePage({
  style: {
    navigationBarTitleText: '商品列表',
    enablePullDownRefresh: true,
  },
})

const PAGE_SIZE = 10

const keyword = ref<string>('')
const categoryId = ref<string>('')
const sortMode = ref<MallProductSort>('DEFAULT')
const products = ref<MallPublicProductCardVO[]>([])
const currentPage = ref<number>(1)
const totalPages = ref<number>(1)
const loading = ref<boolean>(false)
const loadingMore = ref<boolean>(false)
const errorText = ref<string>('')

const hasMore = computed(() => currentPage.value < totalPages.value)
const isPriceSorted = computed(() => sortMode.value === 'PRICE_ASC' || sortMode.value === 'PRICE_DESC')

async function fetchPage(page: number, reset: boolean): Promise<void> {
  if (reset) {
    loading.value = true
    errorText.value = ''
  }
  else {
    loadingMore.value = true
  }
  try {
    const res = await pageMallProducts({
      current: page,
      size: PAGE_SIZE,
      keyword: keyword.value.trim() || undefined,
      categoryId: categoryId.value || undefined,
      sort: sortMode.value,
    })
    products.value = reset ? res.records : [...products.value, ...res.records]
    currentPage.value = res.current || page
    totalPages.value = res.pages > 0 ? res.pages : 1
  }
  catch (err) {
    if (reset) {
      products.value = []
      errorText.value = err instanceof AppApiError ? err.msg : '商品列表加载失败'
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

onLoad((query) => {
  if (typeof query?.keyword === 'string') {
    keyword.value = decodeURIComponent(query.keyword)
  }
  if (typeof query?.categoryId === 'string') {
    categoryId.value = decodeURIComponent(query.categoryId)
  }
  if (typeof query?.title === 'string' && query.title.trim()) {
    uni.setNavigationBarTitle({ title: decodeURIComponent(query.title) })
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

function handleSearch(): void {
  fetchPage(1, true)
}

function handleClearSearch(): void {
  keyword.value = ''
  fetchPage(1, true)
}

function handleSelectSort(mode: 'DEFAULT' | 'SALES_DESC' | 'PRICE'): void {
  if (mode === 'PRICE') {
    sortMode.value = sortMode.value === 'PRICE_ASC' ? 'PRICE_DESC' : 'PRICE_ASC'
  }
  else {
    sortMode.value = mode
  }
  fetchPage(1, true)
}

function handleOpenDetail(item: MallPublicProductCardVO): void {
  uni.navigateTo({ url: `/pages-mall/product/detail?id=${encodeURIComponent(item.id)}` })
}
</script>

<template>
  <view class="min-h-screen bg-canvas">
    <view class="sticky top-0 z-10 border-b border-[#E2E8F0] bg-white">
      <view class="px-3 py-1">
        <wd-search
          v-model="keyword"
          placeholder="搜索商品名称"
          hide-cancel
          @search="handleSearch"
          @clear="handleClearSearch"
        />
      </view>
      <view class="flex items-center border-t border-[#F1F5F9] py-2.5 text-sm">
        <view
          class="flex-1 text-center"
          :class="sortMode === 'DEFAULT' ? 'font-semibold' : 'text-[#475569]'"
          :style="sortMode === 'DEFAULT' ? { color: BRAND_CONFIG.primary } : {}"
          @click="handleSelectSort('DEFAULT')"
        >
          综合
        </view>
        <view
          class="flex-1 text-center"
          :class="sortMode === 'SALES_DESC' ? 'font-semibold' : 'text-[#475569]'"
          :style="sortMode === 'SALES_DESC' ? { color: BRAND_CONFIG.primary } : {}"
          @click="handleSelectSort('SALES_DESC')"
        >
          销量
        </view>
        <view
          class="flex flex-1 items-center justify-center gap-1"
          :class="isPriceSorted ? 'font-semibold' : 'text-[#475569]'"
          :style="isPriceSorted ? { color: BRAND_CONFIG.primary } : {}"
          @click="handleSelectSort('PRICE')"
        >
          <text>价格</text>
          <text class="text-xs">
            {{ sortMode === 'PRICE_ASC' ? '↑' : (sortMode === 'PRICE_DESC' ? '↓' : '↕') }}
          </text>
        </view>
      </view>
    </view>

    <view class="p-4">
      <EmptyState
        v-if="errorText"
        icon="exclamation-circle"
        title="商品加载失败"
        :description="errorText"
        action-text="重新加载"
        @action="fetchPage(1, true)"
      />

      <EmptyState
        v-else-if="!loading && products.length === 0"
        title="未找到相关商品"
        description="请尝试更换搜索关键字或切换排序条件。"
        action-text="清空筛选"
        @action="() => { keyword = ''; categoryId = ''; fetchPage(1, true) }"
      />

      <template v-else>
        <view class="grid grid-cols-2 gap-3">
          <view
            v-for="item in products"
            :key="item.id"
            :data-testid="`product-list-card-${item.id}`"
            class="solid-card flex flex-col overflow-hidden"
            @click="handleOpenDetail(item)"
          >
            <image
              :src="resolveMediaUrl(item.coverUrl)"
              mode="aspectFill"
              class="h-40 w-full bg-[#F1F5F9]"
            />
            <view class="flex flex-1 flex-col justify-between gap-2 p-2.5">
              <view class="flex flex-col gap-1">
                <text class="line-clamp-2 text-sm text-[#0F172A] font-medium leading-snug">
                  {{ item.spuName }}
                </text>
                <text v-if="item.subtitle" class="truncate text-xs text-[#64748B]">
                  {{ item.subtitle }}
                </text>
              </view>
              <view class="flex items-baseline justify-between gap-1">
                <text
                  class="text-sm font-semibold tabular-nums"
                  :style="{ color: BRAND_CONFIG.price }"
                >
                  {{ formatPriceRange(item.minPrice, item.maxPrice) }}
                </text>
                <text class="text-xs text-[#94A3B8]">
                  已售 {{ item.salesCount }}
                </text>
              </view>
            </view>
          </view>
        </view>

        <view class="py-5 text-center text-xs text-[#94A3B8]">
          {{ loadingMore ? '加载中...' : (hasMore ? '上拉加载更多' : '没有更多商品了') }}
        </view>
      </template>
    </view>
  </view>
</template>
