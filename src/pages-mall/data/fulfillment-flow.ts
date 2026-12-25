/**
 * 订单履约与整单售后退款业务编排层（仅归属 pages-mall 分包，主包零增重）。
 * 状态流转判定 1:1 对齐后端 MallOrderService / MallAfterSaleService 冻结规则。
 *
 * @author Ateng
 * @since 2026-12-25
 */

import {
  applyMallAfterSale,
  cancelMallAfterSale,
  cancelMallOrder,
  confirmMallOrderReceive,
  submitMallAfterSaleReturnLogistics,
  uploadMallAfterSaleEvidence,
} from '@/api/mall'
import type {
  MallAfterSaleReturnLogisticsRequest,
  MallAfterSaleStatus,
  MallAfterSaleType,
  MallAfterSaleVO,
  MallOrderAfterSaleStatus,
  MallOrderStatus,
  MallOrderVO,
} from '@/api/mall'
import { APP_ERROR_CODES, AppApiError } from '@/api/types'
import { BRAND_CONFIG } from '@/config/brand'

export const MAX_AFTER_SALE_EVIDENCE_COUNT = 6
export const MAX_AFTER_SALE_EVIDENCE_BYTES = 5 * 1024 * 1024

const ABSOLUTE_URL_REGEX = /^(?:https?:\/\/|data:)/i

export interface OrderStatusTabItem {
  key: 'ALL' | MallOrderStatus
  label: string
  status: '' | MallOrderStatus
}

export interface AfterSaleStatusTabItem {
  key: 'ALL' | MallAfterSaleStatus
  label: string
  status: '' | MallAfterSaleStatus
}

export interface StatusVisualMeta {
  label: string
  description: string
  color: string
  bgColor: string
}

export interface UploadedEvidenceItem {
  objectKey: string
  previewUrl: string
}

export interface EvidenceCandidateFile {
  filePath: string
  size?: number
}

export const ORDER_STATUS_TABS: OrderStatusTabItem[] = [
  { key: 'ALL', label: '全部', status: '' },
  { key: 'PENDING_PAY', label: '待付款', status: 'PENDING_PAY' },
  { key: 'PENDING_SHIP', label: '待发货', status: 'PENDING_SHIP' },
  { key: 'SHIPPED', label: '待收货', status: 'SHIPPED' },
  { key: 'COMPLETED', label: '已完成', status: 'COMPLETED' },
]

export const AFTER_SALE_STATUS_TABS: AfterSaleStatusTabItem[] = [
  { key: 'ALL', label: '全部', status: '' },
  { key: 'APPLIED', label: '待审核', status: 'APPLIED' },
  { key: 'APPROVED', label: '待退货', status: 'APPROVED' },
  { key: 'REFUNDING', label: '退款中', status: 'REFUNDING' },
  { key: 'REFUNDED', label: '已退款', status: 'REFUNDED' },
  { key: 'REJECTED', label: '已驳回', status: 'REJECTED' },
  { key: 'CANCELED', label: '已撤销', status: 'CANCELED' },
]

export const AFTER_SALE_QUICK_REASONS: Record<MallAfterSaleType, string[]> = {
  REFUND_ONLY: [
    '拍错了 / 不想要了',
    '收货信息填写有误',
    '长时间未发货',
    '协商一致取消',
  ],
  RETURN_REFUND: [
    '商品质量问题 / 破损',
    '实物与商品描述不符',
    '规格 / 款式发错货',
    '包装损坏 / 少件漏发',
    '七天无理由退货',
  ],
}

export const COMMON_LOGISTICS_COMPANIES: string[] = [
  '顺丰速运',
  '中通快递',
  '圆通速递',
  '韵达快递',
  '京东物流',
]

const ORDER_STATUS_META_MAP: Record<MallOrderStatus, StatusVisualMeta> = {
  PENDING_PAY: {
    label: '待付款',
    description: '请尽快完成支付，超时订单将自动关闭。',
    color: '#92400E',
    bgColor: '#FEF3C7',
  },
  PENDING_SHIP: {
    label: '待发货',
    description: '商家正在为您备货打包，请耐心等待发货。',
    color: BRAND_CONFIG.primary,
    bgColor: BRAND_CONFIG.primarySoft,
  },
  SHIPPED: {
    label: '待收货',
    description: '商品已发出，收到货确认无误后再点击确认收货。',
    color: BRAND_CONFIG.primary,
    bgColor: BRAND_CONFIG.primarySoft,
  },
  COMPLETED: {
    label: '已完成',
    description: '订单已完成，感谢您的支持。',
    color: '#047857',
    bgColor: '#ECFDF5',
  },
  CLOSED: {
    label: '已关闭',
    description: '订单已取消或超时关闭。',
    color: '#475569',
    bgColor: '#F1F5F9',
  },
}

const AFTER_SALE_STATUS_META_MAP: Record<MallAfterSaleStatus, StatusVisualMeta> = {
  APPLIED: {
    label: '待审核',
    description: '售后申请已提交，等待商家审核处理。',
    color: '#92400E',
    bgColor: '#FEF3C7',
  },
  APPROVED: {
    label: '待退货 / 待处理',
    description: '商家已审核通过，请留意退货说明并及时回填物流。',
    color: BRAND_CONFIG.primary,
    bgColor: BRAND_CONFIG.primarySoft,
  },
  REJECTED: {
    label: '已驳回',
    description: '商家已驳回本次售后申请，可查看审核意见了解详情。',
    color: '#DC2626',
    bgColor: '#FEF2F2',
  },
  REFUNDING: {
    label: '退款中',
    description: '原路退款已发起，资金预计在渠道规定时间内到账。',
    color: BRAND_CONFIG.primary,
    bgColor: BRAND_CONFIG.primarySoft,
  },
  REFUNDED: {
    label: '已退款',
    description: '整单退款已完成，资金已原路退回。',
    color: '#047857',
    bgColor: '#ECFDF5',
  },
  CANCELED: {
    label: '已撤销',
    description: '您已主动撤销本次售后申请。',
    color: '#475569',
    bgColor: '#F1F5F9',
  },
}

export function getOrderStatusMeta(status: MallOrderStatus): StatusVisualMeta {
  return ORDER_STATUS_META_MAP[status] ?? {
    label: status || '未知状态',
    description: '',
    color: '#475569',
    bgColor: '#F1F5F9',
  }
}

export function getOrderAfterSaleStatusLabel(status?: MallOrderAfterSaleStatus | null): string {
  if (status === 'IN_PROGRESS') {
    return '售后处理中'
  }
  if (status === 'REFUNDED') {
    return '已整单退款'
  }
  return ''
}

export function getAfterSaleTypeLabel(type: MallAfterSaleType): string {
  return type === 'REFUND_ONLY' ? '仅退款' : '退货退款'
}

export function getAfterSaleStatusMeta(status: MallAfterSaleStatus): StatusVisualMeta {
  return AFTER_SALE_STATUS_META_MAP[status] ?? {
    label: status || '未知状态',
    description: '',
    color: '#475569',
    bgColor: '#F1F5F9',
  }
}

export function canCancelOrder(order: Pick<MallOrderVO, 'status'>): boolean {
  return order.status === 'PENDING_PAY'
}

export function canPayOrder(order: Pick<MallOrderVO, 'status'>): boolean {
  return order.status === 'PENDING_PAY'
}

/**
 * 仅已发货且无进行中售后的订单允许买家确认收货（对齐后端 MallOrderService.confirmReceive）。
 */
export function canConfirmReceiveOrder(
  order: Pick<MallOrderVO, 'status' | 'afterSaleStatus'>,
): boolean {
  return order.status === 'SHIPPED' && order.afterSaleStatus !== 'IN_PROGRESS'
}

/**
 * 依据订单主状态锁定整单售后类型（对齐后端 MallAfterSaleService.validateOrderStateAndTypeMatch）。
 */
export function resolveOrderAfterSaleType(
  order: Pick<MallOrderVO, 'status'>,
): MallAfterSaleType | null {
  if (order.status === 'PENDING_SHIP') {
    return 'REFUND_ONLY'
  }
  if (order.status === 'SHIPPED' || order.status === 'COMPLETED') {
    return 'RETURN_REFUND'
  }
  return null
}

/**
 * 解析订单卡片/详情页的售后动作入口：
 * 存在进行中或已整单退款记录且有最新售后单号时查看进度；无售后且主态允许时发起申请。
 */
export function resolveOrderAfterSaleAction(
  order: Pick<MallOrderVO, 'status' | 'afterSaleStatus' | 'latestAfterSale'>,
): 'VIEW_PROGRESS' | 'APPLY' | 'NONE' {
  const hasLatestNo = Boolean(order.latestAfterSale?.afterSaleNo)
  if ((order.afterSaleStatus === 'IN_PROGRESS' || order.afterSaleStatus === 'REFUNDED') && hasLatestNo) {
    return 'VIEW_PROGRESS'
  }
  if (order.afterSaleStatus === 'NONE' && resolveOrderAfterSaleType(order) !== null) {
    return 'APPLY'
  }
  return 'NONE'
}

/**
 * 仅退货退款审核通过态允许回填或更新退货物流单号。
 */
export function canSubmitReturnLogistics(
  afterSale: Pick<MallAfterSaleVO, 'afterSaleType' | 'status'>,
): boolean {
  return afterSale.afterSaleType === 'RETURN_REFUND' && afterSale.status === 'APPROVED'
}

/**
 * 仅待审核态或退货退款审核通过态允许退款前主动撤销售后。
 */
export function canCancelAfterSale(
  afterSale: Pick<MallAfterSaleVO, 'afterSaleType' | 'status'>,
): boolean {
  return afterSale.status === 'APPLIED'
    || (afterSale.afterSaleType === 'RETURN_REFUND' && afterSale.status === 'APPROVED')
}

export function validateEvidenceFile(
  fileSize: number | undefined,
  currentCount: number,
): { valid: boolean, message?: string } {
  if (currentCount >= MAX_AFTER_SALE_EVIDENCE_COUNT) {
    return {
      valid: false,
      message: `最多上传 ${MAX_AFTER_SALE_EVIDENCE_COUNT} 张私有凭证图片`,
    }
  }
  if (typeof fileSize === 'number' && fileSize > MAX_AFTER_SALE_EVIDENCE_BYTES) {
    return {
      valid: false,
      message: '单张凭证图片大小不能超过 5MB',
    }
  }
  return { valid: true }
}

/**
 * 严格提取提交用的相对对象键数组，杜绝将临时预签名 URL 或 data URI 误提交至后端。
 */
export function extractSubmitEvidenceKeys(items: UploadedEvidenceItem[]): string[] {
  if (!Array.isArray(items) || items.length === 0) {
    return []
  }
  const result: string[] = []
  for (const item of items) {
    const key = (item?.objectKey ?? '').trim()
    if (!key || ABSOLUTE_URL_REGEX.test(key)) {
      continue
    }
    result.push(key)
    if (result.length >= MAX_AFTER_SALE_EVIDENCE_COUNT) {
      break
    }
  }
  return result
}

/**
 * 逐张校验并上传私有售后凭证图片，仅记录后端返回的有效相对对象键与预览地址。
 */
export async function uploadEvidenceBatch(
  files: EvidenceCandidateFile[],
  existing: UploadedEvidenceItem[],
): Promise<{ added: UploadedEvidenceItem[], skippedMessages: string[] }> {
  const added: UploadedEvidenceItem[] = []
  const skippedMessages: string[] = []
  let currentCount = existing.length

  for (const file of files) {
    const filePath = (file.filePath ?? '').trim()
    if (!filePath) {
      continue
    }
    const check = validateEvidenceFile(file.size, currentCount)
    if (!check.valid) {
      if (check.message) {
        skippedMessages.push(check.message)
      }
      if (currentCount >= MAX_AFTER_SALE_EVIDENCE_COUNT) {
        break
      }
      continue
    }
    const uploaded = await uploadMallAfterSaleEvidence(filePath)
    const objectKey = uploaded.objectKey.trim()
    if (!objectKey || ABSOLUTE_URL_REGEX.test(objectKey)) {
      skippedMessages.push('上传返回的凭证对象键无效，请重试')
      continue
    }
    added.push({
      objectKey,
      previewUrl: uploaded.url || filePath,
    })
    currentCount += 1
  }

  return { added, skippedMessages }
}

export function confirmModal(title: string, content: string): Promise<boolean> {
  return new Promise((resolve) => {
    uni.showModal({
      title,
      content,
      success: res => resolve(Boolean(res?.confirm)),
      fail: () => resolve(false),
    })
  })
}

export function copyTextWithToast(value: string, label = '单号'): Promise<boolean> {
  const trimmed = value.trim()
  if (!trimmed) {
    return Promise.resolve(false)
  }
  return new Promise((resolve) => {
    uni.setClipboardData({
      data: trimmed,
      success: () => {
        uni.showToast({ title: `已复制${label}`, icon: 'none' })
        resolve(true)
      },
      fail: () => {
        uni.showToast({ title: `复制${label}失败`, icon: 'none' })
        resolve(false)
      },
    })
  })
}

export async function confirmAndCancelOrder(orderNo: string): Promise<MallOrderVO | null> {
  const confirmed = await confirmModal('取消订单', '确认取消该待付款订单？取消后库存将自动释放。')
  if (!confirmed) {
    return null
  }
  const updated = await cancelMallOrder(orderNo)
  uni.showToast({ title: '订单已取消', icon: 'none' })
  return updated
}

export async function confirmAndReceiveOrder(orderNo: string): Promise<MallOrderVO | null> {
  const confirmed = await confirmModal('确认收货', '请确认您已收到商品且核验无误。确认收货后订单将完成。')
  if (!confirmed) {
    return null
  }
  const updated = await confirmMallOrderReceive(orderNo)
  uni.showToast({ title: '已确认收货', icon: 'none' })
  return updated
}

export async function submitOrderAfterSale(options: {
  order: MallOrderVO
  reason: string
  description?: string
  evidences: UploadedEvidenceItem[]
}): Promise<MallAfterSaleVO> {
  const lockedType = resolveOrderAfterSaleType(options.order)
  if (!lockedType) {
    throw new AppApiError({
      code: APP_ERROR_CODES.AFTER_SALE_STATE_NOT_ALLOWED,
      msg: '当前订单状态暂不支持申请售后',
    })
  }
  const reason = options.reason.trim()
  if (!reason) {
    throw new Error('请选择或填写申请原因')
  }
  if (reason.length > 255) {
    throw new Error('申请原因长度不能超过 255 个字符')
  }
  const description = options.description?.trim() ?? ''
  if (description.length > 500) {
    throw new Error('补充说明长度不能超过 500 个字符')
  }
  const evidenceKeys = extractSubmitEvidenceKeys(options.evidences)
  return applyMallAfterSale({
    orderNo: options.order.orderNo,
    afterSaleType: lockedType,
    reason,
    description: description || undefined,
    evidenceKeys,
  })
}

export async function submitAfterSaleReturnLogisticsFlow(
  afterSale: MallAfterSaleVO,
  payload: MallAfterSaleReturnLogisticsRequest,
): Promise<MallAfterSaleVO> {
  if (!canSubmitReturnLogistics(afterSale)) {
    throw new AppApiError({
      code: APP_ERROR_CODES.AFTER_SALE_STATE_NOT_ALLOWED,
      msg: '仅退货退款审核通过后可回填退货物流',
    })
  }
  const returnCompany = payload.returnCompany.trim()
  const returnNo = payload.returnNo.trim()
  if (!returnCompany) {
    throw new Error('请填写退货物流公司')
  }
  if (returnCompany.length > 64) {
    throw new Error('退货物流公司长度不能超过 64 个字符')
  }
  if (!returnNo) {
    throw new Error('请填写退货物流运单号')
  }
  if (returnNo.length > 64) {
    throw new Error('退货物流运单号长度不能超过 64 个字符')
  }
  return submitMallAfterSaleReturnLogistics(afterSale.afterSaleNo, {
    returnCompany,
    returnNo,
  })
}

export async function confirmAndCancelAfterSale(
  afterSale: MallAfterSaleVO,
): Promise<MallAfterSaleVO | null> {
  if (!canCancelAfterSale(afterSale)) {
    throw new AppApiError({
      code: APP_ERROR_CODES.AFTER_SALE_STATE_NOT_ALLOWED,
      msg: '当前售后状态不支持撤销申请',
    })
  }
  const confirmed = await confirmModal('撤销申请', '确认撤销本次售后申请？撤销后订单售后状态将恢复正常。')
  if (!confirmed) {
    return null
  }
  const updated = await cancelMallAfterSale(afterSale.afterSaleNo)
  uni.showToast({ title: '已撤销售后申请', icon: 'none' })
  return updated
}
