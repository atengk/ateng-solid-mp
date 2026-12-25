/**
 * 订单履约管理、私有售后凭证上传与整单售后状态流转离线行为单测。
 *
 * @author Ateng
 * @since 2026-12-25
 */

import { setActivePinia } from 'pinia'
import { beforeEach, describe, expect, it } from 'vitest'
import {
  cancelMallAfterSale,
  cancelMallOrder,
  confirmMallOrderReceive,
  getMallAfterSaleDetail,
  pageMallAfterSales,
  pageMallOrders,
  submitMallAfterSaleReturnLogistics,
} from '@/api/mall'
import type { MallAfterSaleVO, MallOrderVO } from '@/api/mall'
import { resetRequestRuntime } from '@/api/request'
import { AppApiError } from '@/api/types'
import { createUniPinia } from '@/stores/pinia'
import {
  canCancelAfterSale,
  canConfirmReceiveOrder,
  canSubmitReturnLogistics,
  confirmAndCancelAfterSale,
  confirmAndCancelOrder,
  confirmAndReceiveOrder,
  copyTextWithToast,
  extractSubmitEvidenceKeys,
  MAX_AFTER_SALE_EVIDENCE_BYTES,
  MAX_AFTER_SALE_EVIDENCE_COUNT,
  resolveOrderAfterSaleAction,
  resolveOrderAfterSaleType,
  submitAfterSaleReturnLogisticsFlow,
  submitOrderAfterSale,
  uploadEvidenceBatch,
  validateEvidenceFile,
} from '@/pages-mall/data/fulfillment-flow'
import { useAuthStore } from '@/stores/auth'
import { resetSessionHooks } from '@/stores/session-hooks'
import { useTenantStore } from '@/stores/tenant'
import { setPlatformOverrideForTest } from '@/utils/platform'
import { fakeUniState } from './setup/uni-mock'

function buildOrder(overrides: Partial<MallOrderVO> = {}): MallOrderVO {
  return {
    id: '90001',
    orderNo: 'MO202612250001',
    status: 'PENDING_PAY',
    afterSaleStatus: 'NONE',
    goodsAmount: '199.00',
    freightAmount: '0.00',
    payAmount: '199.00',
    receiverName: '张三',
    receiverPhone: '13800138000',
    receiverRegion: '浙江省杭州市西湖区',
    receiverAddress: '文三路 100 号',
    expireTime: '2026-12-25 18:00:00',
    createTime: '2026-12-25 17:30:00',
    payAvailable: true,
    mockPayEnabled: true,
    items: [],
    latestAfterSale: null,
    ...overrides,
  }
}

function buildAfterSale(overrides: Partial<MallAfterSaleVO> = {}): MallAfterSaleVO {
  return {
    id: '70001',
    afterSaleNo: 'MA202612250001',
    orderId: '90001',
    orderNo: 'MO202612250001',
    afterSaleType: 'RETURN_REFUND',
    status: 'APPLIED',
    refundAmount: '199.00',
    reason: '商品质量问题 / 破损',
    description: '外包装破损',
    evidenceKeys: ['mall-after-sale/0/100/a.png'],
    evidenceUrls: ['https://signed.example.com/a.png?token=exp2h'],
    createTime: '2026-12-25 18:00:00',
    items: [],
    ...overrides,
  }
}

describe('pages-mall 订单履约与整单售后闭环', () => {
  beforeEach(() => {
    fakeUniState.reset()
    resetRequestRuntime()
    resetSessionHooks()
    setPlatformOverrideForTest('H5')
    setActivePinia(createUniPinia())
    const tenantStore = useTenantStore()
    const authStore = useAuthStore()
    tenantStore.mallEnabled = true
    authStore.tokenValue = 'member-token'
  })

  it('订单分页/取消/确认收货与售后查询接口路径、参数与标准化正确', async () => {
    fakeUniState.requestHandler = (call) => {
      if (call.url.startsWith('/app/mall/orders/page')) {
        return {
          statusCode: 200,
          data: {
            code: 200,
            msg: 'ok',
            success: true,
            data: {
              records: [{ ...buildOrder({ status: 'SHIPPED', afterSaleStatus: 'IN_PROGRESS' }), id: 90002 as unknown as string }],
              total: 1,
              size: 10,
              current: 1,
              pages: 1,
            },
          },
        }
      }
      if (call.url.startsWith('/app/mall/after-sales/page')) {
        return {
          statusCode: 200,
          data: {
            code: 200,
            msg: 'ok',
            success: true,
            data: {
              records: [{ ...buildAfterSale(), id: 70002 as unknown as string, orderId: 90002 as unknown as string }],
              total: 1,
              size: 10,
              current: 1,
              pages: 1,
            },
          },
        }
      }
      if (call.url.includes('/after-sales/')) {
        return {
          statusCode: 200,
          data: { code: 200, msg: 'ok', success: true, data: buildAfterSale({ evidenceKeys: null as unknown as string[], evidenceUrls: null as unknown as string[], items: null as unknown as [] }) },
        }
      }
      return {
        statusCode: 200,
        data: { code: 200, msg: 'ok', success: true, data: buildOrder({ status: 'CLOSED' }) },
      }
    }

    const orderPage = await pageMallOrders({ current: 1, size: 10, status: 'SHIPPED' })
    expect(orderPage.records[0]?.id).toBe('90002')
    expect(orderPage.records[0]?.afterSaleStatus).toBe('IN_PROGRESS')
    expect(fakeUniState.requestCalls[0]?.url).toBe('/app/mall/orders/page?current=1&size=10&status=SHIPPED')

    await cancelMallOrder('MO202612250001')
    await confirmMallOrderReceive('MO202612250001')
    expect(fakeUniState.requestCalls[1]?.url).toBe('/app/mall/orders/MO202612250001/cancel')
    expect(fakeUniState.requestCalls[1]?.method).toBe('POST')
    expect(fakeUniState.requestCalls[2]?.url).toBe('/app/mall/orders/MO202612250001/confirm-receive')
    expect(fakeUniState.requestCalls[2]?.method).toBe('POST')

    const asPage = await pageMallAfterSales({ current: 2, size: 5, status: 'APPROVED', afterSaleType: 'RETURN_REFUND' })
    expect(asPage.records[0]?.id).toBe('70002')
    expect(asPage.records[0]?.orderId).toBe('90002')
    expect(fakeUniState.requestCalls[3]?.url).toBe('/app/mall/after-sales/page?current=2&size=5&status=APPROVED&afterSaleType=RETURN_REFUND')

    const asDetail = await getMallAfterSaleDetail('MA202612250001')
    expect(asDetail.evidenceKeys).toEqual([])
    expect(asDetail.evidenceUrls).toEqual([])
    expect(asDetail.items).toEqual([])

    await submitMallAfterSaleReturnLogistics('MA202612250001', { returnCompany: '顺丰速运', returnNo: 'SF123456' })
    await cancelMallAfterSale('MA202612250001')
    expect(fakeUniState.requestCalls[5]?.url).toBe('/app/mall/after-sales/MA202612250001/return-logistics')
    expect(fakeUniState.requestCalls[6]?.url).toBe('/app/mall/after-sales/MA202612250001/cancel')
  })

  it('取消订单、确认收货与售后入口分流遵循后端冻结规则及二次确认', async () => {
    expect(canConfirmReceiveOrder(buildOrder({ status: 'SHIPPED', afterSaleStatus: 'NONE' }))).toBe(true)
    expect(canConfirmReceiveOrder(buildOrder({ status: 'SHIPPED', afterSaleStatus: 'IN_PROGRESS' }))).toBe(false)
    expect(canConfirmReceiveOrder(buildOrder({ status: 'PENDING_SHIP', afterSaleStatus: 'NONE' }))).toBe(false)

    expect(resolveOrderAfterSaleType(buildOrder({ status: 'PENDING_SHIP' }))).toBe('REFUND_ONLY')
    expect(resolveOrderAfterSaleType(buildOrder({ status: 'SHIPPED' }))).toBe('RETURN_REFUND')
    expect(resolveOrderAfterSaleType(buildOrder({ status: 'COMPLETED' }))).toBe('RETURN_REFUND')
    expect(resolveOrderAfterSaleType(buildOrder({ status: 'PENDING_PAY' }))).toBeNull()
    expect(resolveOrderAfterSaleType(buildOrder({ status: 'CLOSED' }))).toBeNull()

    expect(resolveOrderAfterSaleAction(buildOrder({ status: 'PENDING_SHIP', afterSaleStatus: 'NONE' }))).toBe('APPLY')
    expect(resolveOrderAfterSaleAction(buildOrder({
      status: 'SHIPPED',
      afterSaleStatus: 'IN_PROGRESS',
      latestAfterSale: {
        id: '1',
        afterSaleNo: 'MA001',
        afterSaleType: 'RETURN_REFUND',
        status: 'APPLIED',
        refundAmount: '199.00',
        createTime: '2026-12-25 18:00:00',
      },
    }))).toBe('VIEW_PROGRESS')
    expect(resolveOrderAfterSaleAction(buildOrder({ status: 'PENDING_PAY', afterSaleStatus: 'NONE' }))).toBe('NONE')

    // 用户取消确认弹窗时不发起网络请求
    fakeUniState.modalConfirmResult = false
    expect(await confirmAndCancelOrder('MO202612250001')).toBeNull()
    expect(await confirmAndReceiveOrder('MO202612250001')).toBeNull()
    expect(fakeUniState.requestCalls).toHaveLength(0)

    // 用户确认后正常调用并复制单号
    fakeUniState.modalConfirmResult = true
    fakeUniState.requestHandler = () => ({
      statusCode: 200,
      data: { code: 200, msg: 'ok', success: true, data: buildOrder({ status: 'COMPLETED' }) },
    })
    const received = await confirmAndReceiveOrder('MO202612250001')
    expect(received?.status).toBe('COMPLETED')
    expect(await copyTextWithToast('SF998877', '物流单号')).toBe(true)
    expect(fakeUniState.clipboardData).toEqual(['SF998877'])
  })

  it('私有凭证上传校验 6 张与 5MB 上限，提交售后严格仅传相对 evidenceKeys', async () => {
    expect(validateEvidenceFile(MAX_AFTER_SALE_EVIDENCE_BYTES + 1, 0).valid).toBe(false)
    expect(validateEvidenceFile(1024, MAX_AFTER_SALE_EVIDENCE_COUNT).valid).toBe(false)
    expect(validateEvidenceFile(MAX_AFTER_SALE_EVIDENCE_BYTES, 0).valid).toBe(true)

    let uploadSeq = 0
    fakeUniState.uploadHandler = () => {
      uploadSeq += 1
      return {
        statusCode: 200,
        data: {
          code: 200,
          msg: 'ok',
          success: true,
          data: {
            objectKey: `mall-after-sale/0/100/evidence-${uploadSeq}.png`,
            url: `https://signed.example.com/evidence-${uploadSeq}.png?X-Amz-Expires=7200`,
          },
        },
      }
    }

    const batchRes = await uploadEvidenceBatch([
      { filePath: 'tmp/big.png', size: MAX_AFTER_SALE_EVIDENCE_BYTES + 10 },
      { filePath: 'tmp/ok-1.png', size: 1024 },
      { filePath: 'tmp/ok-2.png', size: 2048 },
    ], [])
    expect(fakeUniState.uploadCalls).toHaveLength(2)
    expect(fakeUniState.uploadCalls[0]?.url).toBe('/app/mall/after-sales/evidence/upload')
    expect(batchRes.added).toHaveLength(2)
    expect(batchRes.skippedMessages).toHaveLength(1)

    // 过滤误混入的预签名 URL 或 data URI
    const cleanedKeys = extractSubmitEvidenceKeys([
      ...batchRes.added,
      { objectKey: 'https://signed.example.com/should-not-submit.png', previewUrl: 'https://signed.example.com/should-not-submit.png' },
      { objectKey: 'data:image/png;base64,abc', previewUrl: 'data:image/png;base64,abc' },
    ])
    expect(cleanedKeys).toEqual([
      'mall-after-sale/0/100/evidence-1.png',
      'mall-after-sale/0/100/evidence-2.png',
    ])

    fakeUniState.requestHandler = () => ({
      statusCode: 200,
      data: { code: 200, msg: 'ok', success: true, data: buildAfterSale({ afterSaleType: 'REFUND_ONLY' }) },
    })
    await submitOrderAfterSale({
      order: buildOrder({ status: 'PENDING_SHIP' }),
      reason: '长时间未发货',
      description: '请尽快处理退款',
      evidences: [
        ...batchRes.added,
        { objectKey: 'https://signed.example.com/bad.png', previewUrl: 'https://signed.example.com/bad.png' },
      ],
    })
    expect(fakeUniState.requestCalls[0]?.url).toBe('/app/mall/after-sales')
    expect(fakeUniState.requestCalls[0]?.data).toEqual({
      orderNo: 'MO202612250001',
      afterSaleType: 'REFUND_ONLY',
      reason: '长时间未发货',
      description: '请尽快处理退款',
      evidenceKeys: [
        'mall-after-sale/0/100/evidence-1.png',
        'mall-after-sale/0/100/evidence-2.png',
      ],
    })
  })

  it('退货物流回填更新与主动撤销严格受售后类型与状态门禁约束', async () => {
    expect(canSubmitReturnLogistics(buildAfterSale({ afterSaleType: 'RETURN_REFUND', status: 'APPROVED' }))).toBe(true)
    expect(canSubmitReturnLogistics(buildAfterSale({ afterSaleType: 'REFUND_ONLY', status: 'APPROVED' }))).toBe(false)
    expect(canSubmitReturnLogistics(buildAfterSale({ afterSaleType: 'RETURN_REFUND', status: 'APPLIED' }))).toBe(false)

    expect(canCancelAfterSale(buildAfterSale({ afterSaleType: 'REFUND_ONLY', status: 'APPLIED' }))).toBe(true)
    expect(canCancelAfterSale(buildAfterSale({ afterSaleType: 'RETURN_REFUND', status: 'APPROVED' }))).toBe(true)
    expect(canCancelAfterSale(buildAfterSale({ afterSaleType: 'REFUND_ONLY', status: 'APPROVED' }))).toBe(false)
    expect(canCancelAfterSale(buildAfterSale({ afterSaleType: 'RETURN_REFUND', status: 'REFUNDING' }))).toBe(false)
    expect(canCancelAfterSale(buildAfterSale({ afterSaleType: 'RETURN_REFUND', status: 'REFUNDED' }))).toBe(false)

    await expect(
      submitAfterSaleReturnLogisticsFlow(
        buildAfterSale({ afterSaleType: 'REFUND_ONLY', status: 'APPROVED' }),
        { returnCompany: '顺丰速运', returnNo: 'SF001' },
      ),
    ).rejects.toBeInstanceOf(AppApiError)

    await expect(
      confirmAndCancelAfterSale(buildAfterSale({ afterSaleType: 'REFUND_ONLY', status: 'APPROVED' })),
    ).rejects.toBeInstanceOf(AppApiError)

    fakeUniState.requestHandler = () => ({
      statusCode: 200,
      data: {
        code: 200,
        msg: 'ok',
        success: true,
        data: buildAfterSale({ afterSaleType: 'RETURN_REFUND', status: 'APPROVED', returnCompany: '顺丰速运', returnNo: 'SF002' }),
      },
    })
    const saved = await submitAfterSaleReturnLogisticsFlow(
      buildAfterSale({ afterSaleType: 'RETURN_REFUND', status: 'APPROVED' }),
      { returnCompany: '顺丰速运', returnNo: 'SF002' },
    )
    expect(saved.returnNo).toBe('SF002')

    fakeUniState.modalConfirmResult = true
    fakeUniState.requestHandler = () => ({
      statusCode: 200,
      data: { code: 200, msg: 'ok', success: true, data: buildAfterSale({ status: 'CANCELED' }) },
    })
    const canceled = await confirmAndCancelAfterSale(
      buildAfterSale({ afterSaleType: 'RETURN_REFUND', status: 'APPROVED' }),
    )
    expect(canceled?.status).toBe('CANCELED')
  })
})
