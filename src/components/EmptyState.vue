<script setup lang="ts">
/**
 * 统一空状态与操作重试卡片组件。
 *
 * @author Ateng
 * @since 2026-12-25
 */

import { BRAND_CONFIG } from '@/config/brand'

interface Props {
  title: string
  description?: string
  icon?: string
  actionText?: string
}

const props = withDefaults(defineProps<Props>(), {
  description: '',
  icon: 'empty',
  actionText: '',
})

const emit = defineEmits<{
  (e: 'action'): void
}>()
</script>

<template>
  <view class="solid-card flex flex-col items-center gap-3 px-6 py-10 text-center">
    <view class="h-12 w-12 flex items-center justify-center rounded-full bg-[#F1F5F9]">
      <wd-icon :name="props.icon" size="26px" :color="BRAND_CONFIG.textSecondary" />
    </view>
    <text class="text-base text-[#0F172A] font-medium">
      {{ props.title }}
    </text>
    <text v-if="props.description" class="text-sm text-[#475569] leading-relaxed">
      {{ props.description }}
    </text>
    <wd-button
      v-if="props.actionText"
      class="mt-1"
      type="primary"
      size="small"
      round
      @click="emit('action')"
    >
      {{ props.actionText }}
    </wd-button>
  </view>
</template>
