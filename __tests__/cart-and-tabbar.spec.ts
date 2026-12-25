/**
 * 购物车双门控状态机、有效/失效分组与双态底栏动态收敛离线单测。
 *
 * @author Ateng
 * @since 2026-12-25
 */

import { setActivePinia } from 'pinia'
import { beforeEach, describe, expect, it } from 'vitest'
import type { MallCartVO } from '@/api/mall'
import { resetRequestRuntime } from '@/api/request'
import { createUniPinia } from '@/stores/pinia'
import { useAuthStore } from '@/stores/auth'
import { useCartStore } from '@/stores/cart'
import { getCartLifecycleHooks, resetSessionHooks } from '@/stores/session-hooks'
import { useTenantStore } from '@/stores/tenant'
import { getVisibleTabBarItems } from '@/tabbar/config'
import { setPlatformOverrideForTest } from '@/utils/platform'
import { fakeUniState } from './setup/uni-mock'

const sampleCartVo: MallCartVO = {
  items: [
    {
      id: '1',
      spuId: '100',
      skuId: '1001',
      spuName: '曜石智能手表',
      specLabel: '黑色 / 44mm',
      imageUrl: 'https://cdn.example.com/watch.png',
      price: '1299.00',
      stock: 10,
      qty: 2,
      selected: 1,
      subtotal: '2598.00',
      invalid: false,
    },
    {
      id: '2',
      spuId: '200',
      skuId: '2001',
      spuName: '下架限定保护壳',
      specLabel: '透明款',
      imageUrl: 'https://cdn.example.com/case.png',
      price: '59.00',
      stock: 0,
      qty: 1,
      selected: 0,
      subtotal: '59.00',
      invalid: true,
      invalidReason: '商品已下架',
    },
  ],
  selectedAmount: '2598.00',
  selectedQty: 2,
  totalQty: 3,
  allSelected: true,
}

describe('stores/cart 与双态底栏', () => {
  beforeEach(() => {
    fakeUniState.reset()
    resetRequestRuntime()
    resetSessionHooks()
    setPlatformOverrideForTest('H5')
    setActivePinia(createUniPinia())
  })

  it('双态底栏按 mallEnabled 在 4 Tab 与 2 Tab 间动态收敛', () => {
    const mallTabs = getVisibleTabBarItems(true)
    expect(mallTabs.map(item => item.pagePath)).toEqual([
      'pages/home/index',
      'pages/category/index',
      'pages/cart/index',
      'pages/mine/index',
    ])
    expect(mallTabs.find(item => item.pagePath === 'pages/cart/index')?.showCartBadge).toBe(true)

    const pureMemberTabs = getVisibleTabBarItems(false)
    expect(pureMemberTabs.map(item => item.pagePath)).toEqual([
      'pages/home/index',
      'pages/mine/index',
    ])
  })

  it('购物车严格受 mallEnabled && isLoggedIn 双门控，未满足时零请求且角标归零', async () => {
    const tenantStore = useTenantStore()
    const authStore = useAuthStore()
    const cartStore = useCartStore()

    // 未登录且未开商城
    await cartStore.fetchCart()
    expect(fakeUniState.requestCalls).toHaveLength(0)
    expect(cartStore.badgeCount).toBe(0)

    // 已登录但纯会员态
    authStore.tokenValue = 'token-1'
    tenantStore.mallEnabled = false
    await cartStore.fetchCart()
    expect(fakeUniState.requestCalls).toHaveLength(0)
    expect(getCartLifecycleHooks().getCartBadgeCount()).toBe(0)

    // 双门控同时满足时才请求并驱动底栏角标
    tenantStore.mallEnabled = true
    fakeUniState.requestHandler = () => ({
      statusCode: 200,
      data: { code: 200, msg: 'ok', data: sampleCartVo, success: true },
    })
    await cartStore.fetchCart()
    expect(fakeUniState.requestCalls).toHaveLength(1)
    expect(cartStore.validCount).toBe(1)
    expect(cartStore.invalidCount).toBe(1)
    expect(cartStore.badgeCount).toBe(3)
    expect(getCartLifecycleHooks().getCartBadgeCount()).toBe(3)
  })

  it('支持一键清空失效商品、全选切换并在关闭商城时清零', async () => {
    const tenantStore = useTenantStore()
    const authStore = useAuthStore()
    const cartStore = useCartStore()

    tenantStore.mallEnabled = true
    authStore.tokenValue = 'token-1'
    cartStore.applyCartVO(sampleCartVo)

    fakeUniState.requestHandler = (call) => {
      if (call.method === 'DELETE') {
        return {
          statusCode: 200,
          data: {
            code: 200,
            msg: 'ok',
            success: true,
            data: {
              ...sampleCartVo,
              items: [sampleCartVo.items[0]],
              totalQty: 2,
            },
          },
        }
      }
      return {
        statusCode: 200,
        data: {
          code: 200,
          msg: 'ok',
          success: true,
          data: {
            ...sampleCartVo,
            items: [{ ...sampleCartVo.items[0], selected: 0 }],
            selectedQty: 0,
            selectedAmount: '0.00',
            totalQty: 2,
            allSelected: false,
          },
        },
      }
    }

    await cartStore.clearInvalidItems()
    const deleteCall = fakeUniState.requestCalls[0]
    expect(deleteCall?.method).toBe('DELETE')
    expect(deleteCall?.data).toEqual({ skuIds: ['2001'] })
    expect(cartStore.invalidCount).toBe(0)
    expect(cartStore.badgeCount).toBe(2)

    await cartStore.toggleSelectAll(false)
    expect(fakeUniState.requestCalls[1]?.method).toBe('PUT')
    expect(fakeUniState.requestCalls[1]?.data).toEqual({ selectAll: false })
    expect(cartStore.allSelected).toBe(false)

    // 切店或关闭商城通过钩子清空购物车
    getCartLifecycleHooks().clearCart()
    expect(cartStore.items).toHaveLength(0)
    expect(cartStore.badgeCount).toBe(0)
  })
})
