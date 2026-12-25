<script setup lang="ts">
/**
 * 应用根组件（负责全局生命周期初始化）。
 *
 * @author Ateng
 * @since 2026-12-25
 */

import { onLaunch } from '@dcloudio/uni-app'

onLaunch(() => {
  // 后续工单在此挂载启动引导与 scene 短键解析
})
</script>

<style lang="scss">
@import '@/styles/main.scss';
</style>
