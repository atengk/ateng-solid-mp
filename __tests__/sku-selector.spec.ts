/**
 * 单多规格笛卡尔可售矩阵引擎离线单测（覆盖缺失/无货/停用置灰与默认选中）。
 *
 * @author Ateng
 * @since 2026-12-25
 */

import { describe, expect, it } from 'vitest'
import type { MallPublicSkuVO, MallSpecGroupDTO } from '@/api/mall'
import { clampPurchaseQty, computeSpecMatrixState, isSkuSellable } from '@/utils/sku'

const multiSchema: MallSpecGroupDTO[] = [
  { name: '颜色', values: ['曜石黑', '极光白'] },
  { name: '容量', values: ['128G', '256G'] },
]

const multiSkus: MallPublicSkuVO[] = [
  {
    id: '1001',
    skuCode: 'BLK-128',
    specLabel: '曜石黑 / 128G',
    specValues: [
      { name: '颜色', value: '曜石黑' },
      { name: '容量', value: '128G' },
    ],
    price: '3999.00',
    stock: 15,
    soldCount: 10,
    status: 0,
  },
  {
    id: '1002',
    skuCode: 'BLK-256',
    specLabel: '曜石黑 / 256G',
    specValues: [
      { name: '颜色', value: '曜石黑' },
      { name: '容量', value: '256G' },
    ],
    price: '4599.00',
    stock: 0, // 无库存
    soldCount: 20,
    status: 0,
  },
  {
    id: '1003',
    skuCode: 'WHT-128',
    specLabel: '极光白 / 128G',
    specValues: [
      { name: '颜色', value: '极光白' },
      { name: '容量', value: '128G' },
    ],
    price: '3999.00',
    stock: 8,
    soldCount: 5,
    status: 1, // 已停用（CommonStatusEnum.DISABLED = 1）
  },
  // 极光白 / 256G 刻意缺失组合
]

describe('utils/sku 单多规格矩阵计算', () => {
  it('sINGLE 模式自动选中首个可售 SKU 并受 stock 与 99 上限钳制', () => {
    const skus: MallPublicSkuVO[] = [
      {
        id: '2001',
        skuCode: 'SOLDOUT',
        specLabel: '默认',
        specValues: [],
        price: '99.00',
        stock: 0,
        soldCount: 3,
        status: 0,
      },
      {
        id: '2002',
        skuCode: 'AVAILABLE',
        specLabel: '标准版',
        specValues: [],
        price: '128.50',
        stock: 150,
        soldCount: 12,
        status: 0,
      },
    ]

    const state = computeSpecMatrixState('SINGLE', [], skus, {})
    expect(state.isComplete).toBe(true)
    expect(state.canBuy).toBe(true)
    expect(state.matchedSku?.id).toBe('2002')
    expect(state.maxQty).toBe(99)
    expect(clampPurchaseQty(120, 150)).toBe(99)
    expect(clampPurchaseQty(0, 5)).toBe(1)
    expect(clampPurchaseQty(1, 0)).toBe(0)
  })

  it('mULTI 模式对缺失、无货与停用(status=1)组合实时置灰禁用', () => {
    expect(isSkuSellable(multiSkus[0])).toBe(true)
    expect(isSkuSellable(multiSkus[1])).toBe(false)
    expect(isSkuSellable(multiSkus[2])).toBe(false)

    // 未选任何规格时，仅存在可售 SKU 的选项为 true
    const initial = computeSpecMatrixState('MULTI', multiSchema, multiSkus, {})
    expect(initial.isComplete).toBe(false)
    expect(initial.canBuy).toBe(false)
    expect(initial.optionAvailability['颜色']['曜石黑']).toBe(true)
    expect(initial.optionAvailability['颜色']['极光白']).toBe(false)
    expect(initial.optionAvailability['容量']['128G']).toBe(true)
    expect(initial.optionAvailability['容量']['256G']).toBe(false)

    // 选中完整可售组合后返回正确价格、库存与 skuId
    const selected = computeSpecMatrixState('MULTI', multiSchema, multiSkus, {
      颜色: '曜石黑',
      容量: '128G',
    })
    expect(selected.isComplete).toBe(true)
    expect(selected.canBuy).toBe(true)
    expect(selected.matchedSku?.id).toBe('1001')
    expect(selected.matchedSku?.price).toBe('3999.00')
    expect(selected.maxQty).toBe(15)
    expect(selected.missingGroupNames).toEqual([])
  })
})
