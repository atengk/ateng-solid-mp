<script setup lang="ts">
/**
 * 首页（pure member 态渲染纯净门户欢迎卡且零商城请求；预留 EXT:MALL 围栏接入商城首页态）。
 *
 * @author Ateng
 * @since 2026-12-25
 */

import { onShow } from '@dcloudio/uni-app'
import SolidBrandMark from '@/components/SolidBrandMark.vue'
import { BRAND_CONFIG } from '@/config/brand'
import { useAuthStore } from '@/stores/auth'
import { useTenantStore } from '@/stores/tenant'

definePage({
  type: 'home',
  style: {
    navigationBarTitleText: '首页',
  },
})

const authStore = useAuthStore()
const tenantStore = useTenantStore()

onShow(() => {
  if (tenantStore.bootStatus === 'idle') {
    tenantStore.bootstrap()
  }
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
    <view v-if="tenantStore.mallEnabled" class="solid-card flex flex-col items-center gap-3 p-6 text-center">
      <SolidBrandMark :size="40" :color="BRAND_CONFIG.primary" />
      <text class="text-lg text-[#0F172A] font-semibold">
        {{ BRAND_CONFIG.appTitle }}
      </text>
      <text class="text-sm text-[#475569]">
        当前门店已开通商城服务，商城浏览首页将在下一切片接入。
      </text>
    </view>
    <!-- === EXT:MALL:END === -->

    <view v-else class="flex flex-col gap-4">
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
