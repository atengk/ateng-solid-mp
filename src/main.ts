/**
 * UniApp Vue 3 应用入口（装配 Pinia 与兼容小程序/H5 的统一持久化插件）。
 *
 * @author Ateng
 * @since 2026-12-25
 */

import { createPinia } from 'pinia'
import { createPersistedState } from 'pinia-plugin-persistedstate'
import type { StorageLike } from 'pinia-plugin-persistedstate'
import { createSSRApp } from 'vue'
import { brandStorageKey } from '@/config/brand'
import App from './App.vue'
import 'virtual:uno.css'

const uniStorageAdapter: StorageLike = {
  getItem(key: string): string | null {
    const value = uni.getStorageSync(key)
    if (value == null || value === '') {
      return null
    }
    return typeof value === 'string' ? value : JSON.stringify(value)
  },
  setItem(key: string, value: string): void {
    uni.setStorageSync(key, value)
  },
}

/**
 * 创建统一配置 uni.getStorageSync/setStorageSync 持久化引擎的 Pinia 实例。
 */
export function createUniPinia() {
  const pinia = createPinia()
  pinia.use(
    createPersistedState({
      key: id => brandStorageKey(id),
      storage: uniStorageAdapter,
    }),
  )
  return pinia
}

export function createApp() {
  const app = createSSRApp(App)
  const pinia = createUniPinia()
  app.use(pinia)
  return {
    app,
    pinia,
  }
}
