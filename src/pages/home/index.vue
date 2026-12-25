<script setup lang="ts">
/**
 * 首页（pure member 态渲染纯净门户欢迎卡且零商城请求；mallEnabled=true 渲染商城聚合首页）。
 *
 * @author Ateng
 * @since 2026-12-25
 */

import { onShow } from '@dcloudio/uni-app'
// === EXT:MALL:START ===
import { ref, watch } from 'vue'
import {
  getMallHome,

} from '@/api/mall'
import type { MallPublicBannerVO, MallPublicCategoryTreeVO, MallPublicProductCardVO } from '@/api/mall'
import { resolveMediaUrl } from '@/api/request'
import { AppApiError } from '@/api/types'
import EmptyState from '@/components/EmptyState.vue'
// === EXT:MALL:END ===
import SolidBrandMark from '@/components/SolidBrandMark.vue'
import { BRAND_CONFIG } from '@/config/brand'
import { useAuthStore } from '@/stores/auth'
import { useTenantStore } from '@/stores/tenant'
// === EXT:MALL:START ===
import { formatPriceRange } from '@/utils/format'
// === EXT:MALL:END ===

definePage({
  type: 'home',
  style: {
    navigationBarTitleText: '首页',
  },
})

const authStore = useAuthStore()
const tenantStore = useTenantStore()

// === EXT:MALL:START ===
const banners = ref<MallPublicBannerVO[]>([])
const featuredCategories = ref<MallPublicCategoryTreeVO[]>([])
const recommendedProducts = ref<MallPublicProductCardVO[]>([])
const homeLoading = ref<boolean>(false)
const homeError = ref<string>('')
let lastLoadedTenantId = ''

async function loadMallHome(force = false): Promise<void> {
  if (tenantStore.bootStatus !== 'ready' || !tenantStore.mallEnabled) {
    banners.value = []
    featuredCategories.value = []
    recommendedProducts.value = []
    homeError.value = ''
    lastLoadedTenantId = ''
    return
  }
  const currentTenantId = tenantStore.effectiveTenantId
  if (!force && lastLoadedTenantId === currentTenantId && (recommendedProducts.value.length > 0 || banners.value.length > 0)) {
    return
  }
  homeLoading.value = true
  homeError.value = ''
  try {
    const data = await getMallHome()
    banners.value = data.banners
    featuredCategories.value = data.featuredCategories
    recommendedProducts.value = data.recommendedProducts
    lastLoadedTenantId = currentTenantId
  }
  catch (err) {
    banners.value = []
    featuredCategories.value = []
    recommendedProducts.value = []
    homeError.value = err instanceof AppApiError ? err.msg : '首页加载失败，请稍后重试'
  }
  finally {
    homeLoading.value = false
  }
}

function consumeDeepLinkIfPresent(): void {
  if (tenantStore.bootStatus !== 'ready' || !tenantStore.mallEnabled) {
    return
  }
  const pending = tenantStore.consumePendingEntryTarget()
  if (!pending) {
    return
  }
  if (pending.spuId) {
    uni.navigateTo({ url: `/pages-mall/product/detail?id=${encodeURIComponent(pending.spuId)}` })
  }
  else if (pending.categoryId) {
    uni.navigateTo({ url: `/pages-mall/product/list?categoryId=${encodeURIComponent(pending.categoryId)}` })
  }
}

watch(
  [() => tenantStore.bootStatus, () => tenantStore.effectiveTenantId, () => tenantStore.mallEnabled],
  () => {
    loadMallHome(true)
    consumeDeepLinkIfPresent()
  },
  { immediate: true },
)

function handleOpenSearch(): void {
  uni.navigateTo({ url: '/pages-mall/product/list' })
}

function handleBannerClick(banner: MallPublicBannerVO): void {
  const target = (banner.linkTarget ?? '').trim()
  if (!target || banner.linkType === 'NONE') {
    return
  }
  if (banner.linkType === 'PRODUCT') {
    uni.navigateTo({ url: `/pages-mall/product/detail?id=${encodeURIComponent(target)}` })
  }
  else if (banner.linkType === 'CATEGORY') {
    uni.navigateTo({ url: `/pages-mall/product/list?categoryId=${encodeURIComponent(target)}` })
  }
}

function handleCategoryClick(category: MallPublicCategoryTreeVO): void {
  uni.navigateTo({
    url: `/pages-mall/product/list?categoryId=${encodeURIComponent(category.id)}&title=${encodeURIComponent(category.categoryName)}`,
  })
}

function handleProductClick(product: MallPublicProductCardVO): void {
  uni.navigateTo({ url: `/pages-mall/product/detail?id=${encodeURIComponent(product.id)}` })
}
// === EXT:MALL:END ===

onShow(() => {
  if (tenantStore.bootStatus === 'idle') {
    tenantStore.bootstrap()
    return
  }
  // === EXT:MALL:START ===
  if (tenantStore.bootStatus === 'ready' && tenantStore.mallEnabled) {
    loadMallHome(lastLoadedTenantId !== tenantStore.effectiveTenantId)
    consumeDeepLinkIfPresent()
  }
  // === EXT:MALL:END ===
})

function handleOpenStoreSwitch(): void {
  uni.navigateTo({ url: '/pages-member/tenant-switch/index' })
}

function handleGoMine(): void {
  uni.switchTab({ url: '/pages/mine/index' })
}

function handleGoProfile(): void {
  if (!authStore.ensureLogin({ path: '/pages-member/profile/index', isTabBar: false })) {
    return
  }
  uni.navigateTo({ url: '/pages-member/profile/index' })
}

function handleGoLogin(): void {
  authStore.ensureLogin({ path: '/pages/home/index', isTabBar: true })
}
</script>

<template>
  <view class="min-h-screen bg-canvas p-4">
    <view class="mb-4 flex items-center justify-between gap-2">
      <view class="flex items-center gap-2">
        <SolidBrandMark :size="24" :color="BRAND_CONFIG.primary" />
        <text class="text-base text-[#0F172A] font-semibold">
          {{ tenantStore.displayStoreName }}
        </text>
      </view>

      <view
        v-if="tenantStore.canSwitchStore"
        data-testid="home-store-switch"
        class="flex items-center gap-1 rounded-full px-3 py-1.5 text-xs font-medium"
        :style="{ backgroundColor: BRAND_CONFIG.primarySoft, color: BRAND_CONFIG.primary }"
        @click="handleOpenStoreSwitch"
      >
        <wd-icon name="store" size="14px" :color="BRAND_CONFIG.primary" />
        <text>切换门店</text>
      </view>
    </view>

    <!-- === EXT:MALL:START === -->
    <view v-if="tenantStore.mallEnabled" class="flex flex-col gap-4">
      <view
        class="solid-card flex items-center gap-2 px-3 py-2.5 text-sm text-[#64748B]"
        @click="handleOpenSearch"
      >
        <wd-icon name="search-line" size="16px" color="#64748B" />
        <text>搜索心仪商品</text>
      </view>

      <EmptyState
        v-if="homeError"
        icon="exclamation-circle"
        title="首页加载失败"
        :description="homeError"
        action-text="重新加载"
        @action="loadMallHome(true)"
      />

      <template v-else>
        <view v-if="banners.length > 0" class="overflow-hidden rounded-xl">
          <swiper
            class="h-44 w-full"
            circular
            autoplay
            :interval="4000"
            indicator-dots
            :indicator-active-color="BRAND_CONFIG.primary"
          >
            <swiper-item
              v-for="banner in banners"
              :key="banner.id"
              @click="handleBannerClick(banner)"
            >
              <image
                :src="resolveMediaUrl(banner.imageUrl)"
                mode="aspectFill"
                class="h-full w-full bg-[#E2E8F0]"
              />
            </swiper-item>
          </swiper>
        </view>

        <view
          v-if="featuredCategories.length > 0"
          class="solid-card grid grid-cols-4 gap-3 p-4"
        >
          <view
            v-for="cat in featuredCategories"
            :key="cat.id"
            class="flex flex-col items-center gap-1.5"
            @click="handleCategoryClick(cat)"
          >
            <view
              class="h-11 w-11 flex items-center justify-center overflow-hidden rounded-full"
              :style="{ backgroundColor: BRAND_CONFIG.primarySoft }"
            >
              <image
                v-if="cat.iconUrl"
                :src="resolveMediaUrl(cat.iconUrl)"
                mode="aspectFill"
                class="h-full w-full"
              />
              <wd-icon v-else name="apps" size="20px" :color="BRAND_CONFIG.primary" />
            </view>
            <text class="w-full truncate text-center text-xs text-[#334155]">
              {{ cat.categoryName }}
            </text>
          </view>
        </view>

        <view class="flex items-center justify-between px-1">
          <text class="text-base text-[#0F172A] font-semibold">
            精品推荐
          </text>
          <text
            class="text-xs"
            :style="{ color: BRAND_CONFIG.primary }"
            @click="handleOpenSearch"
          >
            查看全部
          </text>
        </view>

        <view v-if="recommendedProducts.length > 0" class="grid grid-cols-2 gap-3">
          <view
            v-for="item in recommendedProducts"
            :key="item.id"
            :data-testid="`home-product-card-${item.id}`"
            class="solid-card flex flex-col overflow-hidden"
            @click="handleProductClick(item)"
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

        <EmptyState
          v-else-if="!homeLoading"
          title="暂无推荐商品"
          description="点击查看全部商品或切换其他门店浏览。"
          action-text="浏览商品"
          @action="handleOpenSearch"
        />
      </template>
    </view>
    <!-- === EXT:MALL:END === -->

    <view v-if="!tenantStore.mallEnabled" class="flex flex-col gap-4">
      <view class="solid-card flex flex-col items-center gap-3 px-6 py-8 text-center">
        <SolidBrandMark :size="44" :color="BRAND_CONFIG.primary" />
        <text class="text-lg text-[#0F172A] font-semibold">
          欢迎来到 {{ tenantStore.displayStoreName }}
        </text>
        <text class="text-sm text-[#475569] leading-relaxed">
          {{ authStore.isLoggedIn ? `你好，${authStore.profile?.nickname || '尊贵会员'}` : '登录后可管理个人资料、绑定手机号并畅享专属会员服务。' }}
        </text>
        <view class="mt-2 w-full flex gap-3">
          <wd-button
            v-if="!authStore.isLoggedIn"
            class="flex-1"
            type="primary"
            round
            block
            @click="handleGoLogin"
          >
            立即登录
          </wd-button>
          <wd-button
            v-else
            class="flex-1"
            type="primary"
            round
            block
            @click="handleGoProfile"
          >
            管理资料
          </wd-button>
          <wd-button
            class="flex-1"
            type="primary"
            variant="plain"
            round
            block
            @click="handleGoMine"
          >
            个人中心
          </wd-button>
        </view>
      </view>

      <wd-cell-group border>
        <wd-cell title="个人资料与手机号" is-link @click="handleGoProfile">
          <template #icon>
            <wd-icon name="user" size="18px" :color="BRAND_CONFIG.primary" />
          </template>
        </wd-cell>
        <wd-cell
          v-if="tenantStore.canSwitchStore"
          title="切换其他门店"
          is-link
          @click="handleOpenStoreSwitch"
        >
          <template #icon>
            <wd-icon name="store" size="18px" :color="BRAND_CONFIG.primary" />
          </template>
        </wd-cell>
      </wd-cell-group>
    </view>
  </view>
</template>
