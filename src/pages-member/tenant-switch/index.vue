<script setup lang="ts">
/**
 * 公开门店搜索与单活会话切换页（仅在公开门店清单开启时可达）。
 *
 * @author Ateng
 * @since 2026-12-25
 */

import { onShow } from '@dcloudio/uni-app'
import { ref } from 'vue'
import { listPublicTenants } from '@/api/member'
import type { TenantSummaryDTO } from '@/api/member'
import { APP_ERROR_CODES, AppApiError } from '@/api/types'
import EmptyState from '@/components/EmptyState.vue'
import { BRAND_CONFIG } from '@/config/brand'
import { useTenantStore } from '@/stores/tenant'

definePage({
  style: {
    navigationBarTitleText: '切换门店',
  },
})

const tenantStore = useTenantStore()
const keyword = ref<string>('')
const stores = ref<TenantSummaryDTO[]>([])
const loading = ref<boolean>(false)
const disabledByPolicy = ref<boolean>(false)

async function loadStores(): Promise<void> {
  loading.value = true
  disabledByPolicy.value = false
  try {
    stores.value = await listPublicTenants(keyword.value)
  }
  catch (err) {
    stores.value = []
    if (err instanceof AppApiError && err.code === APP_ERROR_CODES.PUBLIC_TENANT_LIST_DISABLED) {
      disabledByPolicy.value = true
    }
    else {
      uni.showToast({
        title: err instanceof AppApiError ? err.msg : '门店列表加载失败',
        icon: 'none',
      })
    }
  }
  finally {
    loading.value = false
  }
}

onShow(() => {
  loadStores()
})

async function handleSelectStore(item: TenantSummaryDTO): Promise<void> {
  if (!item.tenantId) {
    return
  }
  if (item.tenantId === tenantStore.effectiveTenantId && tenantStore.bootStatus === 'ready') {
    uni.switchTab({ url: '/pages/home/index' })
    return
  }
  await tenantStore.switchStore(item.tenantId, {
    confirmWhenLoggedIn: true,
    navigateHome: true,
  })
}
</script>

<template>
  <view class="min-h-screen flex flex-col gap-4 bg-canvas p-4">
    <view class="solid-card px-3 py-1">
      <wd-search
        v-model="keyword"
        hide-cancel
        placeholder="搜索门店名称或编码"
        @search="loadStores"
        @clear="loadStores"
      />
    </view>

    <EmptyState
      v-if="disabledByPolicy"
      icon="lock"
      title="暂未开放门店列表"
      description="当前终端已关闭匿名门店切换入口。"
    />

    <EmptyState
      v-else-if="!loading && stores.length === 0"
      title="未找到匹配门店"
      description="请调整关键字后重新搜索。"
      action-text="重新加载"
      @action="loadStores"
    />

    <view v-else class="flex flex-col gap-3">
      <view
        v-for="item in stores"
        :key="item.tenantId"
        :data-testid="`tenant-switch-item-${item.tenantId}`"
        class="solid-card flex items-center justify-between p-4"
        :style="item.tenantId === tenantStore.effectiveTenantId
          ? { borderColor: BRAND_CONFIG.primary, backgroundColor: BRAND_CONFIG.primarySoft }
          : {}"
        @click="handleSelectStore(item)"
      >
        <view class="flex flex-col gap-1">
          <text class="text-sm text-[#0F172A] font-semibold">
            {{ item.tenantName }}
          </text>
          <text class="text-xs text-[#64748B]">
            编码：{{ item.tenantCode }}
          </text>
        </view>
        <wd-icon
          v-if="item.tenantId === tenantStore.effectiveTenantId"
          name="check-circle-fill"
          size="20px"
          :color="BRAND_CONFIG.primary"
        />
        <wd-icon v-else name="right" size="16px" color="#94A3B8" />
      </view>
    </view>
  </view>
</template>
