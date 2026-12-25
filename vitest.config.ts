/**
 * Vitest 离线单元测试配置（happy-dom + 全局 uni 运行时边界替身）。
 *
 * @author Ateng
 * @since 2026-12-25
 */

import path from 'node:path'
import process from 'node:process'
import vue from '@vitejs/plugin-vue'
import { defineConfig } from 'vitest/config'

export default defineConfig({
  plugins: [vue()],
  test: {
    environment: 'happy-dom',
    globals: true,
    setupFiles: ['./__tests__/setup/uni-mock.ts'],
    include: ['__tests__/**/*.spec.ts'],
    exclude: ['node_modules', 'dist'],
  },
  resolve: {
    alias: {
      '@': path.resolve(process.cwd(), 'src'),
    },
  },
})
