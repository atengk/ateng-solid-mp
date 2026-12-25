<script setup lang="ts">
/**
 * 收货地址管理列表页（支持管理态与 ?select=1 结算选址回传态）。
 *
 * @author Ateng
 * @since 2026-12-25
 */

import { onLoad, onShow } from '@dcloudio/uni-app'
import { ref } from 'vue'
import {
  deleteMallAddress,
  listMallAddresses,

  setDefaultMallAddress,
} from '@/api/mall'
import type { MallAddressVO } from '@/api/mall'
import { AppApiError } from '@/api/types'
import EmptyState from '@/components/EmptyState.vue'
import { BRAND_CONFIG } from '@/config/brand'
import { setSelectedCheckoutAddress } from '@/pages-mall/data/checkout-session'
import { useAuthStore } from '@/stores/auth'

definePage({
  style: {
    navigationBarTitleText: '收货地址',
  },
})

const authStore = useAuthStore()
const addresses = ref<MallAddressVO[]>([])
const loading = ref<boolean>(false)
const selectMode = ref<boolean>(false)
const selectedId = ref<string>('')

async function loadAddresses(): Promise<void> {
  if (!authStore.isLoggedIn) {
    return
  }
  loading.value = true
  try {
    addresses.value = await listMallAddresses()
  }
  catch (err) {
    addresses.value = []
    uni.showToast({
      title: err instanceof AppApiError ? err.msg : '地址加载失败',
      icon: 'none',
    })
  }
  finally {
    loading.value = false
  }
}

onLoad((query) => {
  selectMode.value = query?.select === '1'
  selectedId.value = typeof query?.selectedId === 'string' ? decodeURIComponent(query.selectedId) : ''
  if (selectMode.value) {
    uni.setNavigationBarTitle({ title: '选择收货地址' })
  }
})

onShow(() => {
  const path = selectMode.value
    ? `/pages-mall/address/list?select=1${selectedId.value ? `&selectedId=${encodeURIComponent(selectedId.value)}` : ''}`
    : '/pages-mall/address/list'
  if (!authStore.ensureLogin({ path, isTabBar: false })) {
    return
  }
  loadAddresses()
})

function handleSelectAddress(addr: MallAddressVO): void {
  if (!selectMode.value) {
    return
  }
  setSelectedCheckoutAddress(addr)
  uni.navigateBack()
}

function handleAddAddress(): void {
  const suffix = selectMode.value ? '?select=1' : ''
  uni.navigateTo({ url: `/pages-mall/address/edit${suffix}` })
}

function handleEditAddress(addr: MallAddressVO): void {
  uni.navigateTo({ url: `/pages-mall/address/edit?id=${encodeURIComponent(addr.id)}` })
}

async function handleSetDefault(addr: MallAddressVO): Promise<void> {
  if (addr.isDefault === 1) {
    return
  }
  try {
    await setDefaultMallAddress(addr.id)
    uni.showToast({ title: '已设为默认地址', icon: 'none' })
    await loadAddresses()
  }
  catch (err) {
    uni.showToast({
      title: err instanceof AppApiError ? err.msg : '设置默认地址失败',
      icon: 'none',
    })
  }
}

function handleDeleteAddress(addr: MallAddressVO): void {
  uni.showModal({
    title: '删除地址',
    content: `确定删除收货人「${addr.receiverName}」的地址？`,
    success: async (res) => {
      if (!res.confirm) {
        return
      }
      try {
        await deleteMallAddress(addr.id)
        uni.showToast({ title: '已删除地址', icon: 'none' })
        await loadAddresses()
      }
      catch (err) {
        uni.showToast({
          title: err instanceof AppApiError ? err.msg : '删除地址失败',
          icon: 'none',
        })
      }
    },
  })
}
</script>

<template>
  <view class="min-h-screen bg-canvas p-4 pb-24">
    <EmptyState
      v-if="!loading && addresses.length === 0"
      icon="location"
      title="暂无收货地址"
      description="请先添加收货地址以方便快速下单。"
      action-text="新增收货地址"
      @action="handleAddAddress"
    />

    <view v-else class="flex flex-col gap-3">
      <view
        v-for="addr in addresses"
        :key="addr.id"
        class="solid-card flex flex-col gap-2.5 p-4"
        :style="selectMode && selectedId === addr.id
          ? { borderColor: BRAND_CONFIG.primary, backgroundColor: BRAND_CONFIG.primarySoft }
          : {}"
      >
        <view class="flex flex-col gap-1" @click="handleSelectAddress(addr)">
          <view class="flex items-center gap-2">
            <text class="text-sm text-[#0F172A] font-semibold">
              {{ addr.receiverName }}
            </text>
            <text class="text-sm text-[#475569] tabular-nums">
              {{ addr.receiverPhone }}
            </text>
            <text
              v-if="addr.isDefault === 1"
              class="rounded px-1.5 py-0.5 text-[10px] font-medium"
              :style="{ backgroundColor: BRAND_CONFIG.primarySoft, color: BRAND_CONFIG.primary }"
            >
              默认
            </text>
          </view>
          <text class="text-xs text-[#475569] leading-relaxed">
            {{ addr.provinceName }} {{ addr.cityName }} {{ addr.districtName }} {{ addr.detailAddress }}
          </text>
        </view>

        <view class="flex items-center justify-between border-t border-[#F1F5F9] pt-2.5 text-xs">
          <view
            class="flex items-center gap-1"
            :class="addr.isDefault === 1 ? 'font-medium' : 'text-[#64748B]'"
            :style="addr.isDefault === 1 ? { color: BRAND_CONFIG.primary } : undefined"
            @click="handleSetDefault(addr)"
          >
            <wd-icon
              :name="addr.isDefault === 1 ? 'check-circle-fill' : 'uncheck-circle'"
              size="15px"
              :color="addr.isDefault === 1 ? BRAND_CONFIG.primary : '#94A3B8'"
            />
            <text>{{ addr.isDefault === 1 ? '默认地址' : '设为默认' }}</text>
          </view>

          <view class="flex items-center gap-4 text-[#475569]">
            <text @click="handleEditAddress(addr)">
              编辑
            </text>
            <text class="text-[#DC2626]" @click="handleDeleteAddress(addr)">
              删除
            </text>
          </view>
        </view>
      </view>
    </view>

    <view class="safe-area-bottom fixed bottom-0 left-0 right-0 z-10 border-t border-[#E2E8F0] bg-white px-4 py-2.5">
      <wd-button type="primary" round block @click="handleAddAddress">
        新增收货地址
      </wd-button>
    </view>
  </view>
</template>
