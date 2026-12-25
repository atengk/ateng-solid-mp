/**
 * Vite 构建与双端代理配置（仅面向微信小程序与 H5，保留本机回环原始 Host 免 CORS 403）。
 *
 * @author Ateng
 * @since 2026-12-25
 */

import fs from 'node:fs'
import path from 'node:path'
import process from 'node:process'
import Uni from '@uni-helper/plugin-uni'
import UniManifest from '@uni-helper/vite-plugin-uni-manifest'
import UniPages from '@uni-helper/vite-plugin-uni-pages'
import UniKuRoot from '@uni-ku/root'
import UnoCSS from 'unocss/vite'
import AutoImport from 'unplugin-auto-import/vite'
import { defineConfig, loadEnv } from 'vite'

const LOCAL_PROXY_HOSTS = new Set(['127.0.0.1', '::1', '[::1]', 'localhost'])

/**
 * 判断代理目标是否需要覆写 Host 头。
 * 指向本机后端时保留浏览器原始 Host，使单体/网关同源校验一致，避免本地联调触发 CORS 403。
 */
function shouldChangeProxyOrigin(target: string): boolean {
  try {
    const { hostname } = new URL(target)
    return !LOCAL_PROXY_HOSTS.has(hostname.toLowerCase())
  }
  catch {
    return true
  }
}

export default defineConfig(({ mode }) => {
  const { UNI_PLATFORM } = process.env
  const env = loadEnv(mode, process.cwd(), '')
  const webPort = Number(env.VITE_PORT || 28002)
  const proxyTarget = env.VITE_PROXY_TARGET || 'http://127.0.0.1:28100'
  const proxyChangeOrigin = shouldChangeProxyOrigin(proxyTarget)
  const appTitle = env.VITE_APP_TITLE || 'Ateng Solid 精品商城'

  const appProxy = {
    '/app': {
      target: proxyTarget,
      changeOrigin: proxyChangeOrigin,
      timeout: 60_000,
      proxyTimeout: 60_000,
    },
    '/storage/local/download': {
      target: proxyTarget,
      changeOrigin: proxyChangeOrigin,
      timeout: 60_000,
      proxyTimeout: 60_000,
    },
  }

  return {
    plugins: [
      UniManifest(),
      UniPages({
        exclude: ['**/components/**/**.*', '**/sections/**/**.*'],
        subPackages: [
          'src/pages-member',
          // === EXT:MALL:START ===
          'src/pages-mall',
          // === EXT:MALL:END ===
        ].filter(dir => fs.existsSync(path.join(process.cwd(), dir))),
        dts: 'src/types/uni-pages.d.ts',
      }),
      UniKuRoot({
        excludePages: ['**/components/**/**.*', '**/sections/**/**.*'],
      }),
      Uni(),
      {
        // 规避 @dcloudio/uni-mp-compiler 在 devToolsEnabled=true 下的模板内联编译缺陷
        name: 'fix-vite-plugin-vue',
        configResolved(config) {
          const plugin = config.plugins.find(p => p.name === 'vite:vue')
          if (plugin && plugin.api && plugin.api.options) {
            plugin.api.options.devToolsEnabled = false
          }
        },
      },
      UnoCSS(),
      AutoImport({
        imports: ['vue', 'uni-app'],
        dts: 'src/types/auto-import.d.ts',
        vueTemplate: true,
      }),
      UNI_PLATFORM === 'h5' && {
        name: 'html-transform',
        transformIndexHtml(html: string) {
          return html
            .replace('%BUILD_TIME%', new Date().toISOString())
            .replace('%VITE_APP_TITLE%', appTitle)
        },
      },
    ],
    css: {
      preprocessorOptions: {
        scss: {
          api: 'modern-compiler',
          silenceDeprecations: ['legacy-js-api'],
        },
      },
    },
    resolve: {
      alias: {
        '@': path.join(process.cwd(), './src'),
      },
    },
    server: {
      host: true,
      port: webPort,
      proxy: appProxy,
    },
    preview: {
      host: true,
      port: webPort,
      proxy: appProxy,
    },
    build: {
      sourcemap: false,
      target: 'es6',
      minify: mode === 'development' ? false : 'esbuild',
    },
  }
})
