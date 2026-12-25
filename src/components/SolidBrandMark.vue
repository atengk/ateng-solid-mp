<script setup lang="ts">
/**
 * 三阶精密基座品牌图形主标（纯 CSS 几何块实现，双端无 SVG 兼容风险）。
 *
 * @author Ateng
 * @since 2026-12-25
 */

import { computed } from 'vue'
import type { BrandMarkMode } from '@/config/brand'
import { BRAND_CONFIG, resolveBrandMonogram } from '@/config/brand'

interface Props {
  size?: number
  color?: string
  markMode?: BrandMarkMode
  customLogoUrl?: string
  shortName?: string
}

const props = withDefaults(defineProps<Props>(), {
  size: 32,
  color: BRAND_CONFIG.primary,
  markMode: BRAND_CONFIG.markMode,
  customLogoUrl: BRAND_CONFIG.customLogoUrl,
  shortName: BRAND_CONFIG.shortName,
})

const resolvedCustomLogoUrl = computed(() => props.customLogoUrl.trim())

const resolvedMarkMode = computed<BrandMarkMode>(() => {
  if (props.markMode === 'custom' && !resolvedCustomLogoUrl.value) {
    return 'monogram'
  }
  return props.markMode
})

const monogramGlyph = computed(() => resolveBrandMonogram(props.shortName))

const ariaLabel = computed(() => `${props.shortName} 品牌标识`)

const scaleStyle = computed(() => ({
  width: `${props.size}px`,
  height: `${props.size}px`,
  color: props.color,
}))

const monogramStyle = computed(() => ({
  width: `${props.size}px`,
  height: `${props.size}px`,
  borderRadius: `${Math.max(6, Math.round(props.size * 0.24))}px`,
  backgroundColor: props.color,
  fontSize: `${Math.max(12, Math.round(props.size * 0.52))}px`,
}))

const customImageStyle = computed(() => ({
  width: `${props.size}px`,
  height: `${props.size}px`,
  borderRadius: `${Math.max(6, Math.round(props.size * 0.22))}px`,
}))
</script>

<template>
  <image
    v-if="resolvedMarkMode === 'custom'"
    class="solid-mark-image"
    :src="resolvedCustomLogoUrl"
    mode="aspectFit"
    :style="customImageStyle"
    :aria-label="ariaLabel"
  />
  <view
    v-else-if="resolvedMarkMode === 'monogram'"
    class="solid-mark-monogram"
    :style="monogramStyle"
    :aria-label="ariaLabel"
  >
    <text class="solid-mark-monogram__glyph">
      {{ monogramGlyph }}
    </text>
  </view>
  <view v-else class="solid-mark" :style="scaleStyle" :aria-label="ariaLabel">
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

.solid-mark-monogram {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
}

.solid-mark-monogram__glyph {
  color: #ffffff;
  font-weight: 700;
  line-height: 1;
}

.solid-mark-image {
  display: block;
  flex-shrink: 0;
}
</style>
