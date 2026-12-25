<script setup lang="ts">
/**
 * 全局页面根包装壳（经 @uni-ku/root 在全页挂载全局提示与弹窗，兼容微信小程序）。
 *
 * @author Ateng
 * @since 2026-12-25
 */
</script>

<template>
  <view class="min-h-screen bg-canvas">
    <KuRootView />
    <wd-toast />
    <wd-dialog />
  </view>
</template>
