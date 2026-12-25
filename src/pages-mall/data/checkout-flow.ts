/**
 * 结算下单防重/防跳价与双态收银编排器（仅归属 pages-mall 分包，便于页面复用与离线单测验证）。
 *
 * @author Ateng
 * @since 2026-12-25
 */

import {
  confirmMallOrderMockPay,
  createMallOrder,
  getMallOrderDetail,
  initiateMallOrderPay,

} from '@/api/mall'
import type { MallAddressVO, MallMockPayResultVO, MallOrderCreateRequest, MallOrderVO } from '@/api/mall'
import { APP_ERROR_CODES, AppApiError } from '@/api/types'
import { useCartStore } from '@/stores/cart'
import { getMiniProgramAppId, requestWechatPay } from '@/utils/platform'

export interface SubmitOrderWithGuardsOptions {
  request: MallOrderCreateRequest
  onPriceChanged?: () => void | Promise<void>
  onDuplicateSubmit?: () => void
}

export interface SubmitOrderResult {
  status: 'SUCCESS' | 'PRICE_CHANGED' | 'DUPLICATE' | 'ERROR'
  order?: MallOrderVO
  error?: unknown
}

export interface PollOrderOptions {
  maxAttempts?: number
  intervalMs?: number
  sleep?: (ms: number) => Promise<void>
}

export interface WechatPayFlowResult {
  order: MallOrderVO | null
  paid: boolean
  attempts: number
}

/**
 * 生成不超过 64 字符的客户端下单防重令牌。
 */
export function generateClientOrderToken(): string {
  const timePart = Date.now().toString(36)
  const randA = Math.random().toString(36).slice(2, 12)
  const randB = Math.random().toString(36).slice(2, 12)
  return `ord-${timePart}-${randA}-${randB}`.slice(0, 64)
}

/**
 * 按优先级选中默认地址：显式指定 ID > isDefault===1 > 列表首条。
 */
export function pickDefaultAddress(
  addresses: MallAddressVO[],
  preferredId?: string,
): MallAddressVO | null {
  if (!Array.isArray(addresses) || addresses.length === 0) {
    return null
  }
  if (preferredId) {
    const matched = addresses.find(item => item.id === preferredId)
    if (matched) {
      return matched
    }
  }
  return addresses.find(item => item.isDefault === 1) ?? addresses[0] ?? null
}

/**
 * 提交订单并统一处置 128023 跳价重拉、128024 防重拦截与成单后刷新购物车重定向收银页。
 */
export async function submitOrderWithGuards(
  options: SubmitOrderWithGuardsOptions,
): Promise<SubmitOrderResult> {
  try {
    const order = await createMallOrder(options.request)
    if (options.request.source === 'CART') {
      try {
        const cartStore = useCartStore()
        await cartStore.fetchCart()
      }
      catch {
        // 刷新购物车失败不阻断已成功创建订单跳转收银台
      }
    }
    uni.redirectTo({
      url: `/pages-mall/order/pay-result?orderNo=${encodeURIComponent(order.orderNo)}`,
    })
    return { status: 'SUCCESS', order }
  }
  catch (err) {
    if (err instanceof AppApiError && err.code === APP_ERROR_CODES.ORDER_PRICE_CHANGED) {
      await new Promise<void>((resolve) => {
        uni.showModal({
          title: '价格已变动',
          content: err.msg || '商品价格已变动，已为您刷新最新金额，请重新确认提交。',
          showCancel: false,
          success: () => resolve(),
          fail: () => resolve(),
        })
      })
      await options.onPriceChanged?.()
      return { status: 'PRICE_CHANGED', error: err }
    }
    if (err instanceof AppApiError && err.code === APP_ERROR_CODES.ORDER_DUPLICATE_SUBMIT) {
      uni.showToast({
        title: '订单正在处理中，请勿重复提交',
        icon: 'none',
      })
      options.onDuplicateSubmit?.()
      return { status: 'DUPLICATE', error: err }
    }
    uni.showToast({
      title: err instanceof AppApiError ? err.msg : '提交订单失败，请稍后重试',
      icon: 'none',
    })
    return { status: 'ERROR', error: err }
  }
}

function defaultSleep(ms: number): Promise<void> {
  return new Promise(resolve => setTimeout(resolve, ms))
}

/**
 * 支付调起后轮询订单详情，最多 6 次、间隔 1.5s，状态脱离 PENDING_PAY 即收敛返回。
 */
export async function pollOrderUntilPaid(
  orderNo: string,
  options: PollOrderOptions = {},
): Promise<WechatPayFlowResult> {
  const maxAttempts = options.maxAttempts ?? 6
  const intervalMs = options.intervalMs ?? 1500
  const sleep = options.sleep ?? defaultSleep

  let lastOrder: MallOrderVO | null = null
  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    lastOrder = await getMallOrderDetail(orderNo)
    if (lastOrder.status !== 'PENDING_PAY') {
      const paid = lastOrder.status === 'PENDING_SHIP'
        || lastOrder.status === 'SHIPPED'
        || lastOrder.status === 'COMPLETED'
      return { order: lastOrder, paid, attempts: attempt }
    }
    if (attempt < maxAttempts) {
      await sleep(intervalMs)
    }
  }
  return { order: lastOrder, paid: false, attempts: maxAttempts }
}

/**
 * 微信小程序端发起 JSAPI 支付、调起原生收银台并轮询收敛订单状态。
 */
export async function executeWechatJsapiPayAndPoll(
  orderNo: string,
  pollOptions?: PollOrderOptions,
): Promise<WechatPayFlowResult> {
  const appId = getMiniProgramAppId()
  const unified = await initiateMallOrderPay(orderNo, {
    channel: 'WECHAT_PAY',
    tradeScene: 'JSAPI',
    appId: appId || undefined,
  })
  if (!unified.available || !unified.jsapiParamsJson) {
    throw new AppApiError({
      code: 128027,
      msg: '当前暂不支持微信支付，请稍后重试',
    })
  }
  await requestWechatPay(unified.jsapiParamsJson)
  return pollOrderUntilPaid(orderNo, pollOptions)
}

/**
 * H5 / 非生产沙箱模拟确认支付（直调后端受控 mock-pay 穿透真实 HMAC 回调闭环）。
 */
export function executeMockSandboxPay(
  orderNo: string,
  reason = '移动端沙箱模拟确认支付',
): Promise<MallMockPayResultVO> {
  return confirmMallOrderMockPay(orderNo, { reason })
}
