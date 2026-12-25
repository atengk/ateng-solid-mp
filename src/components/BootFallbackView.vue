<script setup lang="ts">
/**
 * 启动期与门店级全屏兜底视图（承载 101005 门店不可用与 127005/127006/127008/127023 服务不可用）。
 *
 * @author Ateng
 * @since 2026-12-25
 */

import type { BootErrorState } from '@/stores/tenant'
import { BRAND_CONFIG } from '@/config/brand'

interface Props {
  error: BootErrorState
  showSwitchStore?: boolean
  retrying?: boolean
}

const props = withDefaults(defineProps<Props>(), {
  showSwitchStore: false,
  retrying: false,
})

const emit = defineEmits<{
  (e: 'retry'): void
  (e: 'switchStore'): void
}>()
</script>

<template>
  <view class="min-h-screen flex flex-col items-center justify-center bg-canvas px-6 py-10">
    <view class="solid-card w-full flex flex-col items-center gap-4 px-6 py-8 text-center">
      <view
        class="h-14 w-14 flex items-center justify-center rounded-full"
        :style="{ backgroundColor: BRAND_CONFIG.primarySoft }"
      >
        <wd-icon
          name="exclamation-circle"
          size="32px"
          :color="props.error.kind === 'TENANT_UNAVAILABLE' ? BRAND_CONFIG.warning : BRAND_CONFIG.price"
        />
      </view>

      <text class="text-lg text-[#0F172A] font-semibold">
        {{ props.error.title }}
      </text>

      <text class="text-sm text-[#475569] leading-relaxed">
        {{ props.error.message }}
      </text>

      <text
        v-if="props.error.traceId"
        class="rounded-md bg-[#F1F5F9] px-2.5 py-1 text-xs text-[#64748B]"
      >
        追踪号：{{ props.error.traceId }}
      </text>

      <view class="mt-2 w-full flex flex-col gap-3">
        <wd-button
          type="primary"

          round block
          :loading="props.retrying"
          @click="emit('retry')"
        >
          重新加载
        </wd-button>

        <wd-button
          v-if="props.showSwitchStore"
          type="primary"
          variant="plain"

          round block
          @click="emit('switchStore')"
        >
          切换其他门店
        </wd-button>
      </view>
    </view>
  </view>
</template>
