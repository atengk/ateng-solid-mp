/**
 * 结算选址跨页回传临时会话（仅归属 pages-mall 分包，兼容 H5 与微信小程序）。
 *
 * @author Ateng
 * @since 2026-12-25
 */

import type { MallAddressVO } from '@/api/mall'

let selectedCheckoutAddress: MallAddressVO | null = null

/**
 * 写入从地址列表或新增页选中的收货地址。
 */
export function setSelectedCheckoutAddress(address: MallAddressVO): void {
  selectedCheckoutAddress = { ...address }
}

/**
 * 读取并清空待回传的收货地址（单次消费防脏读）。
 */
export function consumeSelectedCheckoutAddress(): MallAddressVO | null {
  const current = selectedCheckoutAddress
  selectedCheckoutAddress = null
  return current
}

/**
 * 主动清空选址临时态。
 */
export function clearSelectedCheckoutAddress(): void {
  selectedCheckoutAddress = null
}
