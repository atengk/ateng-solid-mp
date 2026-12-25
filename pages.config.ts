/**
 * UniApp 页面与自定义 TabBar 配置（配合 Wot UI v2 easycom 按需引入）。
 *
 * @author Ateng
 * @since 2026-12-25
 */

import { defineUniPages } from '@uni-helper/vite-plugin-uni-pages'

export default defineUniPages({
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
  tabBar: {
    custom: true,
    color: '#64748B',
    selectedColor: '#1D4ED8',
    backgroundColor: '#FFFFFF',
    borderStyle: 'black',
    list: [
      {
        pagePath: 'pages/home/index',
        text: '首页',
      },
      // === EXT:MALL:START ===
      {
        pagePath: 'pages/category/index',
        text: '分类',
      },
      {
        pagePath: 'pages/cart/index',
        text: '购物车',
      },
      // === EXT:MALL:END ===
      {
        pagePath: 'pages/mine/index',
        text: '我的',
      },
    ],
  },
})
