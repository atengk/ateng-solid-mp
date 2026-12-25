/**
 * UniApp Vue 3 应用入口（装配 Pinia 与本地持久化插件）。
 *
 * @author Ateng
 * @since 2026-12-25
 */

import { createPinia } from 'pinia'
import piniaPluginPersistedstate from 'pinia-plugin-persistedstate'
import { createSSRApp } from 'vue'
import App from './App.vue'
import 'virtual:uno.css'

export function createApp() {
  const app = createSSRApp(App)
  const pinia = createPinia()
  pinia.use(piniaPluginPersistedstate)
  app.use(pinia)
  return {
    app,
    pinia,
  }
}
