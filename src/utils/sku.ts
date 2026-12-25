/**
 * 单多规格笛卡尔可售矩阵引擎（可随 ext-mall 整体删除）。
 * 对齐后端 CommonStatusEnum：status === 0 为正常启用，status === 1 为停用。
 *
 * @author Ateng
 * @since 2026-12-25
 */

import type { MallPublicSkuVO, MallSpecGroupDTO, MallSpecMode } from '@/api/mall'

export const SKU_STATUS_NORMAL = 0
export const MAX_PURCHASE_QTY = 99

export interface SpecMatrixState {
  matchedSku: MallPublicSkuVO | null
  isComplete: boolean
  maxQty: number
  canBuy: boolean
  optionAvailability: Record<string, Record<string, boolean>>
  missingGroupNames: string[]
}

/**
 * 判断单个 SKU 是否可售（启用态且库存大于 0）。
 */
export function isSkuSellable(sku: MallPublicSkuVO): boolean {
  const statusEnabled = sku.status == null || Number(sku.status) === SKU_STATUS_NORMAL
  return statusEnabled && Number(sku.stock ?? 0) > 0
}

/**
 * 将购买数量钳制至 1 ~ min(stock, 99)；无库存时返回 0。
 */
export function clampPurchaseQty(qty: number, stock: number): number {
  const safeStock = Math.max(0, Math.floor(Number(stock) || 0))
  if (safeStock <= 0) {
    return 0
  }
  const maxQty = Math.min(safeStock, MAX_PURCHASE_QTY)
  const safeQty = Math.floor(Number(qty) || 1)
  return Math.max(1, Math.min(safeQty, maxQty))
}

function skuMatchesSelections(
  sku: MallPublicSkuVO,
  selections: Record<string, string>,
): boolean {
  const specMap = new Map<string, string>()
  for (const pair of sku.specValues ?? []) {
    specMap.set(pair.name, pair.value)
  }
  for (const [name, value] of Object.entries(selections)) {
    if (!value) {
      continue
    }
    if (specMap.get(name) !== value) {
      return false
    }
  }
  return true
}

/**
 * 根据规格模式与当前选择查找匹配 SKU。
 * SINGLE 自动返回首个可售 SKU（全售罄时兜底首个启用 SKU）；MULTI 需选齐全部维度。
 */
export function findMatchedSku(
  specMode: MallSpecMode,
  specSchema: MallSpecGroupDTO[],
  skus: MallPublicSkuVO[],
  selectedSpecs: Record<string, string>,
): MallPublicSkuVO | null {
  if (!Array.isArray(skus) || skus.length === 0) {
    return null
  }
  if (specMode === 'SINGLE' || !Array.isArray(specSchema) || specSchema.length === 0) {
    return skus.find(isSkuSellable)
      ?? skus.find(sku => sku.status == null || Number(sku.status) === SKU_STATUS_NORMAL)
      ?? skus[0]
      ?? null
  }
  const allSelected = specSchema.every(group => Boolean(selectedSpecs[group.name]))
  if (!allSelected) {
    return null
  }
  const exactSelection: Record<string, string> = {}
  for (const group of specSchema) {
    exactSelection[group.name] = selectedSpecs[group.name]
  }
  return skus.find(sku => skuMatchesSelections(sku, exactSelection)) ?? null
}

/**
 * 判断候选规格值在当前其余已选维度约束下是否存在至少一条可售 SKU。
 */
export function isSpecOptionAvailable(
  _specSchema: MallSpecGroupDTO[],
  skus: MallPublicSkuVO[],
  selectedSpecs: Record<string, string>,
  groupName: string,
  optionValue: string,
): boolean {
  const candidate: Record<string, string> = {
    ...selectedSpecs,
    [groupName]: optionValue,
  }
  return skus.some(sku => isSkuSellable(sku) && skuMatchesSelections(sku, candidate))
}

/**
 * 计算完整规格矩阵态，供详情页弹层直接驱动置灰、缺项提示与提交校验。
 */
export function computeSpecMatrixState(
  specMode: MallSpecMode,
  specSchema: MallSpecGroupDTO[],
  skus: MallPublicSkuVO[],
  selectedSpecs: Record<string, string>,
): SpecMatrixState {
  const safeSchema = Array.isArray(specSchema) ? specSchema : []
  const safeSkus = Array.isArray(skus) ? skus : []
  const missingGroupNames = specMode === 'MULTI'
    ? safeSchema.filter(group => !selectedSpecs[group.name]).map(group => group.name)
    : []
  const isComplete = missingGroupNames.length === 0
  const matchedSku = findMatchedSku(specMode, safeSchema, safeSkus, selectedSpecs)
  const maxQty = matchedSku && isSkuSellable(matchedSku)
    ? Math.min(Math.floor(Number(matchedSku.stock)), MAX_PURCHASE_QTY)
    : 0

  const optionAvailability: Record<string, Record<string, boolean>> = {}
  if (specMode === 'MULTI') {
    for (const group of safeSchema) {
      const valueMap: Record<string, boolean> = {}
      for (const optionValue of group.values ?? []) {
        valueMap[optionValue] = isSpecOptionAvailable(
          safeSchema,
          safeSkus,
          selectedSpecs,
          group.name,
          optionValue,
        )
      }
      optionAvailability[group.name] = valueMap
    }
  }

  return {
    matchedSku,
    isComplete,
    maxQty,
    canBuy: Boolean(isComplete && matchedSku && isSkuSellable(matchedSku)),
    optionAvailability,
    missingGroupNames,
  }
}
