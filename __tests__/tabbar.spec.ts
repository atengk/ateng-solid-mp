/**
 * 纯会员底栏动态收敛与路由辅助函数离线单测（行业中立，单裁商城后完整保留）。
 *
 * @author Ateng
 * @since 2026-12-25
 */

import { describe, expect, it } from 'vitest'
import {
  getVisibleTabBarItems,
  isTabBarRoute,
  normalizeRoutePath,
  stripQuery,
  TABBAR_ITEMS,
} from '@/tabbar/config'

describe('tabbar/config 动态底栏与路由辅助', () => {
  it('纯会员壳态下仅保留首页与我的且不包含任何 mallOnly 项', () => {
    const pureMemberTabs = getVisibleTabBarItems(false)
    expect(pureMemberTabs.map(item => item.pagePath)).toEqual([
      'pages/home/index',
      'pages/mine/index',
    ])
    expect(pureMemberTabs.every(item => !item.mallOnly)).toBe(true)
  })

  it('商城开启态下与当前 TABBAR_ITEMS 保持一致并正确控制 mallOnly 显隐', () => {
    const mallTabs = getVisibleTabBarItems(true)
    const pureMemberPaths = new Set(getVisibleTabBarItems(false).map(item => item.pagePath))

    expect(mallTabs.map(item => item.pagePath)).toEqual(TABBAR_ITEMS.map(item => item.pagePath))
    expect(mallTabs[0]?.pagePath).toBe('pages/home/index')
    expect(mallTabs[mallTabs.length - 1]?.pagePath).toBe('pages/mine/index')

    const mallOnlyItems = TABBAR_ITEMS.filter(item => item.mallOnly)
    for (const item of mallOnlyItems) {
      expect(mallTabs.some(tab => tab.pagePath === item.pagePath)).toBe(true)
      expect(pureMemberPaths.has(item.pagePath)).toBe(false)
    }
  })

  it('正确归一化路由路径、剥离查询串并识别 TabBar 页面', () => {
    expect(normalizeRoutePath('pages/home/index')).toBe('/pages/home/index')
    expect(normalizeRoutePath('  /pages/mine/index  ')).toBe('/pages/mine/index')
    expect(normalizeRoutePath('   ')).toBe('')

    expect(stripQuery('pages/home/index?tenantId=1001')).toBe('/pages/home/index')
    expect(stripQuery('/pages/mine/index')).toBe('/pages/mine/index')

    expect(isTabBarRoute('pages/home/index')).toBe(true)
    expect(isTabBarRoute('/pages/mine/index?from=login')).toBe(true)
    expect(isTabBarRoute('/pages-member/profile/index')).toBe(false)
  })
})
