/**
 * 纯净 Pinia 实例工厂（装配兼容小程序/H5 的 uni 存储持久化插件，脱离 App.vue 与 virtual:uno.css 以便离线单测直引）。
 *
 * @author Ateng
 * @since 2026-12-25
 */

import { createPinia } from 'pinia'
import { createPersistedState } from 'pinia-plugin-persistedstate'
import type { StorageLike } from 'pinia-plugin-persistedstate'
import { brandStorageKey } from '@/config/brand'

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
