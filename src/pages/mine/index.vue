<script setup lang="ts">
/**
 * 个人中心空壳占位（将在后续业务工单中接入会员卡片与商城入口）。
 *
 * @author Ateng
 * @since 2026-12-25
 */

import { BRAND_CONFIG } from '@/config/brand'

definePage({
  style: {
    navigationBarTitleText: '我的',
  },
})
</script>

<template>
  <view class="min-h-screen bg-canvas p-4">
    <view class="solid-card flex flex-col gap-2 p-6">
      <text class="text-base text-[#0F172A] font-semibold">
        个人中心
      </text>
      <text class="text-sm text-[#475569]">
        {{ BRAND_CONFIG.shortName }} 会员服务
      </text>
    </view>
  </view>
</template>
