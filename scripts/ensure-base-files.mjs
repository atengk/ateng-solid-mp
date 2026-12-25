/**
 * 初始化 UniApp 构建期所需的最小生成文件（首次克隆执行 typecheck/build 防缺失报错）。
 *
 * @author Ateng
 * @since 2026-12-25
 */

import fs from 'node:fs'
import path from 'node:path'
import process from 'node:process'

const srcDir = path.resolve(process.cwd(), 'src')
const manifestPath = path.join(srcDir, 'manifest.json')
const pagesPath = path.join(srcDir, 'pages.json')

const baseManifest = {
  h5: {
    router: {
      mode: 'hash',
      base: './',
    },
  },
}

// 预置至少 2 个页面：规避冷克隆首次 build 时 UniApp 提前读取空 pages.json 报错，
// 并防止 H5 端将 __UNI_FEATURE_PAGES__ 裁为 false 导致 vue-router 被 tree-shake。
const basePages = {
  globalStyle: {
    navigationStyle: 'default',
    navigationBarTitleText: 'Ateng Solid',
    navigationBarBackgroundColor: '#FFFFFF',
    navigationBarTextStyle: 'black',
    backgroundColor: '#F6F7F9',
  },
  easycom: {
    autoscan: true,
    custom: {
      '^wd-(.*)': '@wot-ui/ui/components/wd-$1/wd-$1.vue',
    },
  },
  pages: [
    {
      path: 'pages/home/index',
      type: 'home',
      style: {
        navigationBarTitleText: '首页',
      },
    },
    // === EXT:MALL:START ===
    {
      path: 'pages/category/index',
      type: 'page',
      style: {
        navigationBarTitleText: '分类',
      },
    },
    {
      path: 'pages/cart/index',
      type: 'page',
      style: {
        navigationBarTitleText: '购物车',
      },
    },
    // === EXT:MALL:END ===
    {
      path: 'pages/mine/index',
      type: 'page',
      style: {
        navigationBarTitleText: '我的',
      },
    },
    {
      path: 'pages/auth/login',
      type: 'page',
      style: {
        navigationBarTitleText: '会员登录',
      },
    },
  ],
  subPackages: [
    {
      root: 'pages-member',
      pages: [
        {
          path: 'profile/index',
          type: 'page',
          style: {
            navigationBarTitleText: '个人资料',
          },
        },
        {
          path: 'tenant-switch/index',
          type: 'page',
          style: {
            navigationBarTitleText: '切换门店',
          },
        },
        {
          path: 'about/index',
          type: 'page',
          style: {
            navigationBarTitleText: '关于与协议',
          },
        },
      ],
    },
    // === EXT:MALL:START ===
    {
      root: 'pages-mall',
      pages: [
        {
          path: 'product/list',
          type: 'page',
          style: {
            navigationBarTitleText: '商品列表',
            enablePullDownRefresh: true,
          },
        },
        {
          path: 'product/detail',
          type: 'page',
          style: {
            navigationBarTitleText: '商品详情',
          },
        },
        {
          path: 'address/list',
          type: 'page',
          style: {
            navigationBarTitleText: '收货地址',
          },
        },
        {
          path: 'address/edit',
          type: 'page',
          style: {
            navigationBarTitleText: '编辑收货地址',
          },
        },
        {
          path: 'order/confirm',
          type: 'page',
          style: {
            navigationBarTitleText: '确认订单',
          },
        },
        {
          path: 'order/pay-result',
          type: 'page',
          style: {
            navigationBarTitleText: '收银台',
          },
        },
        {
          path: 'order/list',
          type: 'page',
          style: {
            navigationBarTitleText: '我的订单',
            enablePullDownRefresh: true,
          },
        },
        {
          path: 'order/detail',
          type: 'page',
          style: {
            navigationBarTitleText: '订单详情',
          },
        },
        {
          path: 'after-sale/list',
          type: 'page',
          style: {
            navigationBarTitleText: '售后服务',
            enablePullDownRefresh: true,
          },
        },
        {
          path: 'after-sale/apply',
          type: 'page',
          style: {
            navigationBarTitleText: '申请售后',
          },
        },
        {
          path: 'after-sale/detail',
          type: 'page',
          style: {
            navigationBarTitleText: '售后详情',
          },
        },
      ],
    },
    // === EXT:MALL:END ===
  ],
}

fs.mkdirSync(srcDir, { recursive: true })

let needManifest = !fs.existsSync(manifestPath)
if (!needManifest) {
  try {
    const parsed = JSON.parse(fs.readFileSync(manifestPath, 'utf-8'))
    needManifest = !parsed || Object.keys(parsed).length === 0
  }
  catch {
    needManifest = true
  }
}
if (needManifest) {
  fs.writeFileSync(manifestPath, `${JSON.stringify(baseManifest, null, 2)}\n`, 'utf-8')
}

let needPages = !fs.existsSync(pagesPath)
if (!needPages) {
  try {
    const parsed = JSON.parse(fs.readFileSync(pagesPath, 'utf-8'))
    needPages = !Array.isArray(parsed?.pages) || parsed.pages.length === 0
  }
  catch {
    needPages = true
  }
}
if (needPages) {
  fs.writeFileSync(pagesPath, `${JSON.stringify(basePages, null, 2)}\n`, 'utf-8')
}
