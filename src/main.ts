/**
 * UniApp Vue 3 应用入口（装配 Pinia 与兼容小程序/H5 的统一持久化插件）。
 *
 * @author Ateng
 * @since 2026-12-25
 */

import { createSSRApp } from 'vue'
import { createUniPinia } from '@/stores/pinia'
import App from './App.vue'
import 'virtual:uno.css'

export { createUniPinia }

export function createApp() {
  const app = createSSRApp(App)
  const pinia = createUniPinia()
  app.use(pinia)
  return {
    app,
    pinia,
  }
}
