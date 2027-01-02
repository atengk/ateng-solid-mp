/**
 * UniApp 应用清单配置（仅保留微信小程序与 H5，严禁引入 APP-PLUS 或其他非目标平台）。
 *
 * @author Ateng
 * @since 2026-12-25
 */

import process from 'node:process'
import { defineManifestConfig } from '@uni-helper/vite-plugin-uni-manifest'
import { loadEnv } from 'vite'

function resolveMode(): string {
  const args = process.argv.slice(2)
  const modeIndex = args.indexOf('--mode')
  if (modeIndex !== -1 && args[modeIndex + 1]) {
    return args[modeIndex + 1]
  }
  return args[0] === 'build' ? 'production' : 'development'
}

const env = loadEnv(resolveMode(), process.cwd(), '')

export default defineManifestConfig({
  'name': env.VITE_APP_TITLE || 'Ateng Solid 精品商城',
  'appid': '',
  'description': 'ateng-solid 官方 C 端移动端小程序与 H5 消费端',
  'versionName': '1.2.0',
  'versionCode': '10200',
  'transformPx': false,
  'locale': 'zh-Hans',
  'h5': {
    router: {
      mode: 'hash',
      base: '/',
    },
  },
  'mp-weixin': {
    appid: env.VITE_WX_APPID || '',
    setting: {
      urlCheck: false,
      es6: true,
      minified: true,
    },
    optimization: {
      subPackages: true,
    },
    mergeVirtualHostAttributes: true,
    usingComponents: true,
  },
  'uniStatistics': {
    enable: false,
  },
  'vueVersion': '3',
})
