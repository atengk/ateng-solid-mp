<script setup lang="ts">
/**
 * 应用根组件（负责冷启动与切回前台时的场景参数解码、跨店清态与引导配置初始化）。
 *
 * @author Ateng
 * @since 2026-12-25
 */

import { onLaunch, onShow } from '@dcloudio/uni-app'
import { useAuthStore } from '@/stores/auth'
// === EXT:MALL:START ===
import { useCartStore } from '@/stores/cart'
// === EXT:MALL:END ===
import { useTenantStore } from '@/stores/tenant'
import { parseEntrySceneAndQuery } from '@/utils/scene'

let hasBootstrapped = false

onLaunch(async (options) => {
  // 先激活认证 Store 以确保请求头钩子与会话桥接在首请求前就绪
  const authStore = useAuthStore()
  const tenantStore = useTenantStore()
  // === EXT:MALL:START ===
  const cartStore = useCartStore()
  // === EXT:MALL:END ===

  const ok = await tenantStore.bootstrap({
    launchOptions: {
      scene: options?.scene,
      query: options?.query,
    },
  })
  hasBootstrapped = true

  if (ok && authStore.isLoggedIn) {
    const tasks: Promise<unknown>[] = [authStore.fetchProfile()]
    // === EXT:MALL:START ===
    if (tenantStore.mallEnabled) {
      tasks.push(cartStore.fetchCart())
    }
    // === EXT:MALL:END ===
    await Promise.allSettled(tasks)
  }
})

// @dcloudio/uni-app 对页面/应用共用 onShow 类型签名为无参，运行时在 App.vue 会收到 LaunchShowOption
onShow((async (options?: { scene?: unknown, query?: Record<string, unknown> }) => {
  if (!hasBootstrapped) {
    return
  }
  const parsed = parseEntrySceneAndQuery({
    scene: options?.scene,
    query: options?.query,
  })
  const tenantStore = useTenantStore()
  if (parsed.tenantId && parsed.tenantId !== tenantStore.effectiveTenantId) {
    await tenantStore.bootstrap({
      launchOptions: {
        scene: options?.scene,
        query: options?.query,
      },
    })
  }
}) as () => void)
</script>

<style lang="scss">
@use '@/styles/main.scss';
</style>
