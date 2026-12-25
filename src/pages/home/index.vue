<script setup lang="ts">
/**
 * 首页空壳占位（将在后续业务工单中接入引导配置、纯会员门户与商城首页态）。
 *
 * @author Ateng
 * @since 2026-12-25
 */

import SolidBrandMark from '@/components/SolidBrandMark.vue'
import { BRAND_CONFIG } from '@/config/brand'

definePage({
  type: 'home',
  style: {
    navigationBarTitleText: '首页',
  },
})
</script>

<template>
  <view class="min-h-screen bg-canvas p-4">
    <view class="solid-card flex flex-col items-center gap-3 p-6">
      <SolidBrandMark :size="40" :color="BRAND_CONFIG.primary" />
      <text class="text-lg text-[#0F172A] font-semibold">
        {{ BRAND_CONFIG.appTitle }}
      </text>
      <text class="text-sm text-[#475569]">
        移动端工程骨架已就绪
      </text>
    </view>
  </view>
</template>
