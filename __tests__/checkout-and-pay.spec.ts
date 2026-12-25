/**
 * 收货地址三级区划、防重防跳价下单与双态收银流离线行为单测。
 *
 * @author Ateng
 * @since 2026-12-25
 */

import { setActivePinia } from 'pinia'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { MallAddressVO, MallOrderVO } from '@/api/mall'
import { resetRequestRuntime } from '@/api/request'
import { APP_ERROR_CODES, AppApiError } from '@/api/types'
import { createUniPinia } from '@/stores/pinia'
import {
  executeMockSandboxPay,
  executeWechatJsapiPayAndPoll,
  generateClientOrderToken,
  pickDefaultAddress,
  submitOrderWithGuards,
} from '@/pages-mall/data/checkout-flow'
import {
  clearSelectedCheckoutAddress,
  consumeSelectedCheckoutAddress,
  setSelectedCheckoutAddress,
} from '@/pages-mall/data/checkout-session'
import { findRegionCodesByNames, PCA_REGIONS } from '@/pages-mall/data/pca-regions'
import { useAuthStore } from '@/stores/auth'
import { resetSessionHooks } from '@/stores/session-hooks'
import { useTenantStore } from '@/stores/tenant'
import { setPlatformOverrideForTest } from '@/utils/platform'
import { fakeUniState } from './setup/uni-mock'

const sampleAddresses: MallAddressVO[] = [
  {
    id: 'addr-1',
    receiverName: '张三',
    receiverPhone: '13800138000',
    provinceName: '浙江省',
    cityName: '杭州市',
    districtName: '西湖区',
    detailAddress: '文三路 100 号',
    isDefault: 0,
  },
  {
    id: 'addr-2',
    receiverName: '李四',
    receiverPhone: '13900139000',
    provinceName: '广东省',
    cityName: '深圳市',
    districtName: '南山区',
    detailAddress: '科技园 8 号',
    isDefault: 1,
  },
]

const sampleOrder: MallOrderVO = {
  id: '9001',
  orderNo: 'ORD202612250001',
  status: 'PENDING_PAY',
  afterSaleStatus: 'NONE',
  goodsAmount: '128.00',
  freightAmount: '0.00',
  payAmount: '128.00',
  receiverName: '李四',
  receiverPhone: '13900139000',
  receiverRegion: '广东省深圳市南山区',
  receiverAddress: '科技园 8 号',
  expireTime: '2026-12-25 12:00:00',
  createTime: '2026-12-25 11:30:00',
  payAvailable: true,
  mockPayEnabled: true,
  items: [],
}

describe('pages-mall 地址区划、结算与双态收银流', () => {
  beforeEach(() => {
    fakeUniState.reset()
    resetRequestRuntime()
    resetSessionHooks()
    clearSelectedCheckoutAddress()
    setPlatformOverrideForTest('H5')
    setActivePinia(createUniPinia())
  })

  it('分包三级区划覆盖全国 34 个省级行政区且支持名称反查编码与选址回传', () => {
    expect(PCA_REGIONS.length).toBeGreaterThanOrEqual(34)
    expect(findRegionCodesByNames('广东省', '深圳市', '南山区')).toEqual({
      provinceCode: '440000',
      cityCode: '440300',
      districtCode: '440305',
    })
    expect(findRegionCodesByNames('浙江', '杭州', '滨江')).toEqual({
      provinceCode: '330000',
      cityCode: '330100',
      districtCode: '330108',
    })

    expect(pickDefaultAddress(sampleAddresses)?.id).toBe('addr-2')
    expect(pickDefaultAddress(sampleAddresses, 'addr-1')?.id).toBe('addr-1')
    expect(pickDefaultAddress([])).toBeNull()

    setSelectedCheckoutAddress(sampleAddresses[0])
    expect(consumeSelectedCheckoutAddress()?.id).toBe('addr-1')
    expect(consumeSelectedCheckoutAddress()).toBeNull()
  })

  it('submitOrderWithGuards 正常成单刷新购物车并重定向收银页，拦截 128023 与 128024', async () => {
    const tenantStore = useTenantStore()
    const authStore = useAuthStore()
    tenantStore.mallEnabled = true
    authStore.tokenValue = 'member-token'

    const token = generateClientOrderToken()
    expect(token.length).toBeLessThanOrEqual(64)

    fakeUniState.requestHandler = (call) => {
      if (call.url === '/app/mall/orders' && call.method === 'POST') {
        return {
          statusCode: 200,
          data: { code: 200, msg: 'ok', data: sampleOrder, success: true },
        }
      }
      return {
        statusCode: 200,
        data: {
          code: 200,
          msg: 'ok',
          success: true,
          data: { items: [], selectedAmount: '0.00', selectedQty: 0, totalQty: 0, allSelected: false },
        },
      }
    }

    const okResult = await submitOrderWithGuards({
      request: {
        source: 'CART',
        addressId: 'addr-2',
        expectedPayAmount: '128.00',
        clientOrderToken: token,
      },
    })
    expect(okResult.status).toBe('SUCCESS')
    expect(fakeUniState.requestCalls[0]?.data).toMatchObject({
      expectedPayAmount: '128.00',
      clientOrderToken: token,
    })
    expect(fakeUniState.requestCalls.some(call => call.url === '/app/mall/cart')).toBe(true)
    expect(fakeUniState.navigationCalls.at(-1)).toEqual({
      type: 'redirectTo',
      url: '/pages-mall/order/pay-result?orderNo=ORD202612250001',
    })

    // 128023 价格变动触发重拉回调
    const onPriceChanged = vi.fn()
    fakeUniState.requestHandler = () => ({
      statusCode: 200,
      data: { code: APP_ERROR_CODES.ORDER_PRICE_CHANGED, msg: '价格已变动', data: null, traceId: 't-price' },
    })
    const priceRes = await submitOrderWithGuards({
      request: { source: 'DIRECT_BUY', skuId: '1001', qty: 1, addressId: 'addr-2' },
      onPriceChanged,
    })
    expect(priceRes.status).toBe('PRICE_CHANGED')
    expect(onPriceChanged).toHaveBeenCalledTimes(1)

    // 128024 重复提交提示防重
    const onDuplicateSubmit = vi.fn()
    fakeUniState.requestHandler = () => ({
      statusCode: 200,
      data: { code: APP_ERROR_CODES.ORDER_DUPLICATE_SUBMIT, msg: '请勿重复提交', data: null, traceId: 't-dup' },
    })
    const dupRes = await submitOrderWithGuards({
      request: { source: 'CART', addressId: 'addr-2' },
      onDuplicateSubmit,
    })
    expect(dupRes.status).toBe('DUPLICATE')
    expect(onDuplicateSubmit).toHaveBeenCalledTimes(1)
  })

  it('微信 JSAPI 支付调起后轮询最多 6 次收敛状态，H5 模拟支付直调 mock-pay 并透传 128025', async () => {
    setPlatformOverrideForTest('MP-WEIXIN')
    fakeUniState.miniProgramAppId = 'wx-demo-appid'
    let detailCalls = 0
    fakeUniState.requestHandler = (call) => {
      if (call.url.endsWith('/pay')) {
        return {
          statusCode: 200,
          data: {
            code: 200,
            msg: 'ok',
            success: true,
            data: {
              available: true,
              payOrderNo: 'PAY001',
              jsapiParamsJson: JSON.stringify({
                timeStamp: '1700000000',
                nonceStr: 'nonce',
                package: 'prepay_id=mock',
                signType: 'RSA',
                paySign: 'sign',
              }),
            },
          },
        }
      }
      detailCalls += 1
      return {
        statusCode: 200,
        data: {
          code: 200,
          msg: 'ok',
          success: true,
          data: {
            ...sampleOrder,
            status: detailCalls >= 3 ? 'PENDING_SHIP' : 'PENDING_PAY',
          },
        },
      }
    }

    const sleep = vi.fn(async () => {})
    const payFlow = await executeWechatJsapiPayAndPoll(sampleOrder.orderNo, { sleep })
    expect(payFlow.paid).toBe(true)
    expect(payFlow.attempts).toBe(3)
    expect(payFlow.order?.status).toBe('PENDING_SHIP')
    expect(sleep).toHaveBeenCalledTimes(2)

    // H5 模拟支付成功
    setPlatformOverrideForTest('H5')
    fakeUniState.requestHandler = () => ({
      statusCode: 200,
      data: {
        code: 200,
        msg: 'ok',
        success: true,
        data: {
          orderNo: sampleOrder.orderNo,
          payOrderNo: 'MOCKPAY001',
          confirmed: true,
          orderStatus: 'PENDING_SHIP',
          payStatus: 'SUCCESS',
        },
      },
    })
    const mockRes = await executeMockSandboxPay(sampleOrder.orderNo)
    expect(mockRes.confirmed).toBe(true)
    expect(mockRes.orderStatus).toBe('PENDING_SHIP')

    // 128025 超时错码透传
    fakeUniState.requestHandler = () => ({
      statusCode: 200,
      data: { code: APP_ERROR_CODES.ORDER_TIMEOUT_CLOSED, msg: '订单已超时关闭', data: null, traceId: 't-exp' },
    })
    await expect(executeMockSandboxPay(sampleOrder.orderNo)).rejects.toBeInstanceOf(AppApiError)
  })
})
