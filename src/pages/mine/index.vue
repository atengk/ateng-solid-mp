<script setup lang="ts">
/**
 * 个人中心（会员卡片、按 mallEnabled 与 EXT:MALL 围栏控制的订单入口、功能导航与登出）。
 *
 * @author Ateng
 * @since 2026-12-25
 */

import { onShow } from '@dcloudio/uni-app'
import { computed } from 'vue'
import { resolveMediaUrl } from '@/api/request'
import { BRAND_CONFIG } from '@/config/brand'
import { useAuthStore } from '@/stores/auth'
import { useTenantStore } from '@/stores/tenant'
import { maskPhone } from '@/utils/format'

definePage({
  style: {
    navigationBarTitleText: '我的',
  },
})

const authStore = useAuthStore()
const tenantStore = useTenantStore()

onShow(() => {
  if (authStore.isLoggedIn) {
    authStore.fetchProfile()
  }
})

const avatarDisplayUrl = computed(() => resolveMediaUrl(authStore.profile?.avatarUrl))
const phoneDisplay = computed(() => {
  if (!authStore.isLoggedIn) {
    return '点击登录会员账号'
  }
  return authStore.profile?.phoneBound
    ? maskPhone(authStore.profile.phoneMasked)
    : '未绑定手机号'
})

function handleMemberCardClick(): void {
  if (!authStore.isLoggedIn) {
    authStore.ensureLogin({ path: '/pages/mine/index', isTabBar: true })
    return
  }
  uni.navigateTo({ url: '/pages-member/profile/index' })
}

function handleOpenProfile(): void {
  if (!authStore.ensureLogin({ path: '/pages-member/profile/index', isTabBar: false })) {
    return
  }
  uni.navigateTo({ url: '/pages-member/profile/index' })
}

function handleOpenStoreSwitch(): void {
  uni.navigateTo({ url: '/pages-member/tenant-switch/index' })
}

function handleOpenAbout(): void {
  uni.navigateTo({ url: '/pages-member/about/index?tab=about' })
}

// === EXT:MALL:START ===
function handleOpenAddressList(): void {
  if (!authStore.ensureLogin({ path: '/pages-mall/address/list', isTabBar: false })) {
    return
  }
  uni.navigateTo({ url: '/pages-mall/address/list' })
}

function handleOpenOrderList(status?: string): void {
  const path = status
    ? `/pages-mall/order/list?status=${encodeURIComponent(status)}`
    : '/pages-mall/order/list'
  if (!authStore.ensureLogin({ path, isTabBar: false })) {
    return
  }
  uni.navigateTo({ url: path })
}

function handleOpenAfterSaleList(): void {
  if (!authStore.ensureLogin({ path: '/pages-mall/after-sale/list', isTabBar: false })) {
    return
  }
  uni.navigateTo({ url: '/pages-mall/after-sale/list' })
}
// === EXT:MALL:END ===

function handleLogout(): void {
  uni.showModal({
    title: '退出登录',
    content: '确认退出当前门店会员登录态？',
    success: async (res) => {
      if (!res.confirm) {
        return
      }
      await authStore.logout(true)
      uni.showToast({ title: '已退出登录', icon: 'none' })
    },
  })
}
</script>

<template>
  <view class="min-h-screen flex flex-col gap-4 bg-canvas p-4">
    <view
      class="solid-card flex items-center gap-4 p-5"
      @click="handleMemberCardClick"
    >
      <view
        class="h-14 w-14 flex flex-shrink-0 items-center justify-center overflow-hidden rounded-full"
        :style="{ backgroundColor: BRAND_CONFIG.primarySoft }"
      >
        <image
          v-if="avatarDisplayUrl"
          :src="avatarDisplayUrl"
          mode="aspectFill"
          class="h-full w-full"
        />
        <wd-icon v-else name="user" size="28px" :color="BRAND_CONFIG.primary" />
      </view>

      <view class="min-w-0 flex flex-1 flex-col gap-1">
        <text class="truncate text-base text-[#0F172A] font-semibold">
          {{ authStore.isLoggedIn ? (authStore.profile?.nickname || '尊贵会员') : '登录 / 注册' }}
        </text>
        <text class="text-xs text-[#64748B]">
          {{ phoneDisplay }}
        </text>
        <text v-if="authStore.isLoggedIn && authStore.profile?.memberNo" class="text-xs text-[#94A3B8]">
          会员号：{{ authStore.profile.memberNo }}
        </text>
      </view>

      <wd-icon name="right" size="16px" color="#94A3B8" />
    </view>

    <!-- === EXT:MALL:START === -->
    <view v-if="tenantStore.mallEnabled" class="solid-card flex flex-col gap-3 p-4">
      <view class="flex items-center justify-between">
        <text class="text-sm text-[#0F172A] font-semibold">
          我的订单
        </text>
        <text class="text-xs text-[#64748B]" @click="handleOpenOrderList()">
          全部订单
        </text>
      </view>
      <view class="grid grid-cols-4 gap-2 pt-1 text-center">
        <view
          v-for="item in [
            { label: '待付款', icon: 'clock-circle', status: 'PENDING_PAY', isAfterSale: false },
            { label: '待发货', icon: 'storage', status: 'PENDING_SHIP', isAfterSale: false },
            { label: '待收货', icon: 'location', status: 'SHIPPED', isAfterSale: false },
            { label: '售后', icon: 'headset', status: '', isAfterSale: true },
          ]"
          :key="item.label"
          class="flex flex-col items-center gap-1.5 py-2"
          @click="item.isAfterSale ? handleOpenAfterSaleList() : handleOpenOrderList(item.status)"
        >
          <wd-icon :name="item.icon" size="20px" :color="BRAND_CONFIG.primary" />
          <text class="text-xs text-[#475569]">
            {{ item.label }}
          </text>
        </view>
      </view>
    </view>
    <!-- === EXT:MALL:END === -->

    <view class="solid-card overflow-hidden">
      <wd-cell-group border>
        <wd-cell title="个人资料" value="头像与手机号" is-link @click="handleOpenProfile" />
        <!-- === EXT:MALL:START === -->
        <wd-cell
          v-if="tenantStore.mallEnabled"
          title="收货地址"
          is-link
          @click="handleOpenAddressList"
        />
        <wd-cell
          v-if="tenantStore.mallEnabled"
          title="售后记录"
          is-link
          @click="handleOpenAfterSaleList"
        />
        <!-- === EXT:MALL:END === -->
        <wd-cell
          v-if="tenantStore.canSwitchStore"
          title="切换门店"
          :value="tenantStore.displayStoreName"
          is-link
          @click="handleOpenStoreSwitch"
        />
        <wd-cell title="关于与协议" is-link @click="handleOpenAbout" />
      </wd-cell-group>
    </view>

    <wd-button
      v-if="authStore.isLoggedIn"
      type="danger"
      variant="plain"

      round block
      @click="handleLogout"
    >
      退出登录
    </wd-button>
  </view>
</template>
