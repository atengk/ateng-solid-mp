<script setup lang="ts">
/**
 * 两级联动商品分类导航页（可随 ext-mall 整体删除）。
 *
 * @author Ateng
 * @since 2026-12-25
 */

import { onShow } from '@dcloudio/uni-app'
import { computed, ref, watch } from 'vue'
import { getMallCategoryTree } from '@/api/mall'
import type { MallPublicCategoryTreeVO } from '@/api/mall'
import { resolveMediaUrl } from '@/api/request'
import { AppApiError } from '@/api/types'
import EmptyState from '@/components/EmptyState.vue'
import { BRAND_CONFIG } from '@/config/brand'
import { useTenantStore } from '@/stores/tenant'

definePage({
  style: {
    navigationBarTitleText: '分类',
  },
})

const tenantStore = useTenantStore()
const categories = ref<MallPublicCategoryTreeVO[]>([])
const activeParentId = ref<string>('')
const loading = ref<boolean>(false)
const errorText = ref<string>('')
let lastLoadedTenantId = ''

const activeCategory = computed<MallPublicCategoryTreeVO | null>(() => {
  if (categories.value.length === 0) {
    return null
  }
  return categories.value.find(item => item.id === activeParentId.value) ?? categories.value[0]
})

async function loadCategories(force = false): Promise<void> {
  if (tenantStore.bootStatus !== 'ready' || !tenantStore.mallEnabled) {
    categories.value = []
    activeParentId.value = ''
    lastLoadedTenantId = ''
    return
  }
  if (!force && lastLoadedTenantId === tenantStore.effectiveTenantId && categories.value.length > 0) {
    return
  }
  loading.value = true
  errorText.value = ''
  try {
    const list = await getMallCategoryTree()
    categories.value = list
    activeParentId.value = list[0]?.id ?? ''
    lastLoadedTenantId = tenantStore.effectiveTenantId
  }
  catch (err) {
    categories.value = []
    errorText.value = err instanceof AppApiError ? err.msg : '分类加载失败，请稍后重试'
  }
  finally {
    loading.value = false
  }
}

onShow(() => {
  loadCategories(lastLoadedTenantId !== tenantStore.effectiveTenantId)
})

// 冷启动直达分类页时 boot-config 往往晚于 onShow 返回，就绪后补拉分类树并消除误判闪屏
watch(
  () => [tenantStore.bootStatus, tenantStore.mallEnabled, tenantStore.effectiveTenantId] as const,
  ([status, enabled, tenantId]) => {
    if (status === 'ready' && enabled) {
      loadCategories(lastLoadedTenantId !== tenantId)
    }
  },
)

function handleSelectParent(category: MallPublicCategoryTreeVO): void {
  activeParentId.value = category.id
}

function handleOpenProductList(categoryId: string, title: string): void {
  uni.navigateTo({
    url: `/pages-mall/product/list?categoryId=${encodeURIComponent(categoryId)}&title=${encodeURIComponent(title)}`,
  })
}
</script>

<template>
  <view class="min-h-screen bg-canvas">
    <view
      v-if="tenantStore.bootStatus === 'idle' || tenantStore.bootStatus === 'loading'"
      class="flex items-center justify-center py-20 text-xs text-[#64748B]"
    >
      <wd-loading size="20px" />
      <text class="ml-2">
        正在加载门店配置...
      </text>
    </view>

    <view v-else-if="!tenantStore.mallEnabled" class="p-4">
      <EmptyState
        icon="info-circle"
        title="当前门店未开通商城服务"
        description="您仍可在首页与个人中心使用会员功能。"
      />
    </view>

    <view v-else-if="errorText" class="p-4">
      <EmptyState
        icon="exclamation-circle"
        title="分类加载失败"
        :description="errorText"
        action-text="重新加载"
        @action="loadCategories(true)"
      />
    </view>

    <view v-else-if="!loading && categories.length === 0" class="p-4">
      <EmptyState
        title="暂无商品分类"
        description="商家尚未配置启用分类，可先查看全部商品。"
        action-text="浏览全部商品"
        @action="handleOpenProductList('', '全部商品')"
      />
    </view>

    <view v-else class="min-h-screen flex">
      <scroll-view scroll-y class="w-24 flex-shrink-0 border-r border-[#E2E8F0] bg-[#F8FAFC]">
        <view
          v-for="item in categories"
          :key="item.id"
          class="relative px-2 py-4 text-center text-xs"
          :class="activeCategory?.id === item.id ? 'bg-white font-semibold' : 'text-[#475569]'"
          :style="activeCategory?.id === item.id ? { color: BRAND_CONFIG.primary } : {}"
          @click="handleSelectParent(item)"
        >
          <view
            v-if="activeCategory?.id === item.id"
            class="absolute left-0 top-3 h-5 w-1 rounded-r"
            :style="{ backgroundColor: BRAND_CONFIG.primary }"
          />
          <text class="line-clamp-2">
            {{ item.categoryName }}
          </text>
        </view>
      </scroll-view>

      <scroll-view scroll-y class="flex-1 bg-white p-4">
        <template v-if="activeCategory">
          <view
            class="mb-4 flex items-center justify-between rounded-lg px-3 py-2.5"
            :style="{ backgroundColor: BRAND_CONFIG.primarySoft }"
            @click="handleOpenProductList(activeCategory.id, activeCategory.categoryName)"
          >
            <text class="text-sm font-semibold" :style="{ color: BRAND_CONFIG.primary }">
              {{ activeCategory.categoryName }}
            </text>
            <view class="flex items-center gap-0.5 text-xs" :style="{ color: BRAND_CONFIG.primary }">
              <text>查看全部</text>
              <wd-icon name="right" size="12px" :color="BRAND_CONFIG.primary" />
            </view>
          </view>

          <view v-if="activeCategory.children.length > 0" class="grid grid-cols-3 gap-3">
            <view
              v-for="child in activeCategory.children"
              :key="child.id"
              class="flex flex-col items-center gap-1.5"
              @click="handleOpenProductList(child.id, child.categoryName)"
            >
              <view class="h-16 w-16 flex items-center justify-center overflow-hidden rounded-xl bg-[#F6F7F9]">
                <image
                  v-if="child.iconUrl"
                  :src="resolveMediaUrl(child.iconUrl)"
                  mode="aspectFill"
                  class="h-full w-full"
                />
                <wd-icon v-else name="apps" size="22px" color="#94A3B8" />
              </view>
              <text class="w-full truncate text-center text-xs text-[#334155]">
                {{ child.categoryName }}
              </text>
            </view>
          </view>

          <EmptyState
            v-else
            title="暂无子分类"
            description="可直接浏览该分类下全部在售商品。"
            action-text="查看商品"
            @action="handleOpenProductList(activeCategory.id, activeCategory.categoryName)"
          />
        </template>
      </scroll-view>
    </view>
  </view>
</template>
