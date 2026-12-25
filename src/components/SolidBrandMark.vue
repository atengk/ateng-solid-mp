<script setup lang="ts">
/**
 * 三阶精密基座品牌图形主标（纯 CSS 几何块实现，双端无 SVG 兼容风险）。
 *
 * @author Ateng
 * @since 2026-12-25
 */

import { computed } from 'vue'

interface Props {
  size?: number
  color?: string
}

const props = withDefaults(defineProps<Props>(), {
  size: 32,
  color: '#1D4ED8',
})

const scaleStyle = computed(() => ({
  width: `${props.size}px`,
  height: `${props.size}px`,
  color: props.color,
}))
</script>

<template>
  <view class="solid-mark" :style="scaleStyle" aria-label="Ateng Solid 品牌标识">
    <view class="solid-mark__layer solid-mark__layer--top" />
    <view class="solid-mark__layer solid-mark__layer--mid" />
    <view class="solid-mark__layer solid-mark__layer--base" />
  </view>
</template>

<style scoped lang="scss">
.solid-mark {
  display: inline-flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 10%;
}

.solid-mark__layer {
  height: 18%;
  border-radius: 2px;
  background-color: currentColor;
  transform: skewX(-28deg);
}

.solid-mark__layer--top {
  width: 48%;
  opacity: 1;
}

.solid-mark__layer--mid {
  width: 64%;
  opacity: 0.8;
}

.solid-mark__layer--base {
  width: 80%;
  opacity: 0.62;
}
</style>
