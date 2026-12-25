/**
 * 购物车状态机（可随 ext-mall 整体删除，严格受 mallEnabled && isLoggedIn 双门控）。
 *
 * @author Ateng
 * @since 2026-12-25
 */

import { defineStore } from 'pinia'
import { computed, ref } from 'vue'
import {
  addMallCartItem,
  deleteMallCartItems,
  getMallCart,

  updateMallCartItems,
} from '@/api/mall'
import type { MallCartItemVO, MallCartVO } from '@/api/mall'
import { useAuthStore } from './auth'
import { registerCartLifecycleHooks } from './session-hooks'
import { useTenantStore } from './tenant'

export const useCartStore = defineStore('cart', () => {
  const items = ref<MallCartItemVO[]>([])
  const selectedAmount = ref<string>('0.00')
  const selectedQty = ref<number>(0)
  const totalQty = ref<number>(0)
  const allSelected = ref<boolean>(false)
  const loading = ref<boolean>(false)

  const tenantStore = useTenantStore()
  const authStore = useAuthStore()

  const canSyncCart = computed(() => tenantStore.mallEnabled && authStore.isLoggedIn)
  const validItems = computed(() => items.value.filter(item => !item.invalid))
  const invalidItems = computed(() => items.value.filter(item => item.invalid))
  const validCount = computed(() => validItems.value.length)
  const invalidCount = computed(() => invalidItems.value.length)
  const hasSelectedItems = computed(() => selectedQty.value > 0)
  const badgeCount = computed(() => (canSyncCart.value ? totalQty.value : 0))

  function applyCartVO(vo: MallCartVO): void {
    items.value = Array.isArray(vo.items) ? vo.items : []
    selectedAmount.value = String(vo.selectedAmount ?? '0.00')
    selectedQty.value = Number(vo.selectedQty ?? 0)
    totalQty.value = Number(vo.totalQty ?? 0)
    allSelected.value = Boolean(vo.allSelected)
  }

  function clear(): void {
    items.value = []
    selectedAmount.value = '0.00'
    selectedQty.value = 0
    totalQty.value = 0
    allSelected.value = false
  }

  async function fetchCart(): Promise<void> {
    if (!canSyncCart.value) {
      clear()
      return
    }
    loading.value = true
    try {
      const vo = await getMallCart()
      applyCartVO(vo)
    }
    finally {
      loading.value = false
    }
  }

  async function addItem(skuId: string, qty: number): Promise<MallCartVO | null> {
    if (!canSyncCart.value) {
      return null
    }
    const vo = await addMallCartItem({ skuId, qty })
    applyCartVO(vo)
    return vo
  }

  async function updateItemQty(skuId: string, qty: number): Promise<MallCartVO | null> {
    if (!canSyncCart.value) {
      return null
    }
    const vo = await updateMallCartItems({ skuId, qty })
    applyCartVO(vo)
    return vo
  }

  async function toggleItemSelected(skuId: string, selected: boolean): Promise<MallCartVO | null> {
    if (!canSyncCart.value) {
      return null
    }
    const vo = await updateMallCartItems({ skuId, selected: selected ? 1 : 0 })
    applyCartVO(vo)
    return vo
  }

  async function toggleSelectAll(selectAll: boolean): Promise<MallCartVO | null> {
    if (!canSyncCart.value) {
      return null
    }
    const vo = await updateMallCartItems({ selectAll })
    applyCartVO(vo)
    return vo
  }

  async function deleteItems(skuIds: string[]): Promise<MallCartVO | null> {
    if (!canSyncCart.value || skuIds.length === 0) {
      return null
    }
    const vo = await deleteMallCartItems({ skuIds })
    applyCartVO(vo)
    return vo
  }

  async function clearInvalidItems(): Promise<MallCartVO | null> {
    const invalidSkuIds = invalidItems.value.map(item => item.skuId).filter(Boolean)
    if (invalidSkuIds.length === 0) {
      return null
    }
    return deleteItems(invalidSkuIds)
  }

  registerCartLifecycleHooks({
    fetchCart,
    clearCart: clear,
    getCartBadgeCount: () => badgeCount.value,
  })

  return {
    items,
    selectedAmount,
    selectedQty,
    totalQty,
    allSelected,
    loading,
    canSyncCart,
    validItems,
    invalidItems,
    validCount,
    invalidCount,
    hasSelectedItems,
    badgeCount,
    applyCartVO,
    clear,
    fetchCart,
    addItem,
    updateItemQty,
    toggleItemSelected,
    toggleSelectAll,
    deleteItems,
    clearInvalidItems,
  }
})
