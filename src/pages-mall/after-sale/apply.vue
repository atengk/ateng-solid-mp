<script setup lang="ts">
/**
 * 独立整单售后申请页（依据订单主态锁定仅退款或退货退款，最多 6 张 <=5MB 私有凭证仅传相对对象键）。
 *
 * @author Ateng
 * @since 2026-12-25
 */

import { onLoad } from '@dcloudio/uni-app'
import { computed, ref } from 'vue'
import { getMallOrderDetail } from '@/api/mall'
import type { MallOrderVO } from '@/api/mall'
import { resolveMediaUrl } from '@/api/request'
import { AppApiError } from '@/api/types'
import EmptyState from '@/components/EmptyState.vue'
import { BRAND_CONFIG } from '@/config/brand'
import {
  AFTER_SALE_QUICK_REASONS,
  getAfterSaleTypeLabel,
  MAX_AFTER_SALE_EVIDENCE_COUNT,
  resolveOrderAfterSaleType,
  submitOrderAfterSale,
  uploadEvidenceBatch,
} from '@/pages-mall/data/fulfillment-flow'
import type { UploadedEvidenceItem } from '@/pages-mall/data/fulfillment-flow'
import { useAuthStore } from '@/stores/auth'
import { formatMoney } from '@/utils/format'

definePage({
  style: {
    navigationBarTitleText: '申请售后',
  },
})

const authStore = useAuthStore()

const orderNo = ref<string>('')
const order = ref<MallOrderVO | null>(null)
const loading = ref<boolean>(false)
const errorText = ref<string>('')
const blockedMessage = ref<string>('')

const reason = ref<string>('')
const description = ref<string>('')
const evidences = ref<UploadedEvidenceItem[]>([])
const uploading = ref<boolean>(false)
const submitting = ref<boolean>(false)

const lockedAfterSaleType = computed(() => {
  if (!order.value) {
    return null
  }
  return resolveOrderAfterSaleType(order.value)
})

const quickReasons = computed(() => {
  if (!lockedAfterSaleType.value) {
    return []
  }
  return AFTER_SALE_QUICK_REASONS[lockedAfterSaleType.value]
})

const canChooseMoreEvidence = computed(
  () => evidences.value.length < MAX_AFTER_SALE_EVIDENCE_COUNT,
)

async function loadOrder(): Promise<void> {
  if (!orderNo.value) {
    errorText.value = '缺少关联订单号'
    return
  }
  loading.value = true
  errorText.value = ''
  blockedMessage.value = ''
  try {
    const detail = await getMallOrderDetail(orderNo.value)
    order.value = detail
    if (detail.afterSaleStatus === 'IN_PROGRESS') {
      blockedMessage.value = '该订单已存在处理中的售后申请，请勿重复提交。'
    }
    else if (detail.afterSaleStatus === 'REFUNDED') {
      blockedMessage.value = '该订单已完成整单退款，无需重复申请售后。'
    }
    else if (!resolveOrderAfterSaleType(detail)) {
      blockedMessage.value = '当前订单状态不支持发起售后申请。'
    }
  }
  catch (err) {
    order.value = null
    errorText.value = err instanceof AppApiError ? err.msg : '加载订单信息失败'
  }
  finally {
    loading.value = false
  }
}

onLoad((query) => {
  orderNo.value = typeof query?.orderNo === 'string' ? decodeURIComponent(query.orderNo).trim() : ''
  if (!authStore.ensureLogin({
    path: `/pages-mall/after-sale/apply?orderNo=${encodeURIComponent(orderNo.value)}`,
    isTabBar: false,
  })) {
    return
  }
  loadOrder()
})

function handleSelectQuickReason(text: string): void {
  reason.value = text
}

function handleChooseEvidence(): void {
  if (uploading.value || !canChooseMoreEvidence.value) {
    return
  }
  const remain = MAX_AFTER_SALE_EVIDENCE_COUNT - evidences.value.length
  uni.chooseImage({
    count: remain,
    sizeType: ['compressed'],
    sourceType: ['album', 'camera'],
    success: async (res) => {
      const paths = Array.isArray(res.tempFilePaths) ? res.tempFilePaths : []
      if (paths.length === 0) {
        return
      }
      const files = paths.map((filePath, index) => ({
        filePath,
        size: Array.isArray(res.tempFiles) ? res.tempFiles[index]?.size : undefined,
      }))
      uploading.value = true
      try {
        const result = await uploadEvidenceBatch(files, evidences.value)
        if (result.added.length > 0) {
          evidences.value = [...evidences.value, ...result.added]
        }
        if (result.skippedMessages.length > 0) {
          uni.showToast({ title: result.skippedMessages[0], icon: 'none' })
        }
        else if (result.added.length > 0) {
          uni.showToast({ title: `已上传 ${result.added.length} 张凭证`, icon: 'none' })
        }
      }
      catch (err) {
        uni.showToast({
          title: err instanceof AppApiError ? err.msg : '凭证上传失败，请稍后重试',
          icon: 'none',
        })
      }
      finally {
        uploading.value = false
      }
    },
  })
}

function handleRemoveEvidence(index: number): void {
  evidences.value = evidences.value.filter((_, idx) => idx !== index)
}

function handlePreviewEvidence(index: number): void {
  const urls = evidences.value.map(item => resolveMediaUrl(item.previewUrl)).filter(Boolean)
  if (urls.length === 0) {
    return
  }
  uni.previewImage({
    urls,
    current: urls[index] || urls[0],
  })
}

function handleBlockedAction(): void {
  const afterSaleNo = order.value?.latestAfterSale?.afterSaleNo
  if (afterSaleNo) {
    uni.redirectTo({
      url: `/pages-mall/after-sale/detail?afterSaleNo=${encodeURIComponent(afterSaleNo)}`,
    })
    return
  }
  uni.navigateBack()
}

async function handleSubmit(): Promise<void> {
  if (submitting.value || uploading.value || !order.value) {
    return
  }
  submitting.value = true
  try {
    const created = await submitOrderAfterSale({
      order: order.value,
      reason: reason.value,
      description: description.value,
      evidences: evidences.value,
    })
    uni.showToast({ title: '售后申请已提交', icon: 'none' })
    uni.redirectTo({
      url: `/pages-mall/after-sale/detail?afterSaleNo=${encodeURIComponent(created.afterSaleNo)}`,
    })
  }
  catch (err) {
    uni.showToast({
      title: err instanceof AppApiError ? err.msg : (err instanceof Error ? err.message : '提交售后失败'),
      icon: 'none',
    })
  }
  finally {
    submitting.value = false
  }
}
</script>

<template>
  <view class="min-h-screen bg-canvas p-4 pb-28">
    <EmptyState
      v-if="errorText"
      icon="exclamation-circle"
      title="加载失败"
      :description="errorText"
      action-text="重新加载"
      @action="loadOrder"
    />

    <EmptyState
      v-else-if="order && blockedMessage"
      icon="info-circle"
      title="暂不可申请售后"
      :description="blockedMessage"
      :action-text="order.latestAfterSale?.afterSaleNo ? '查看售后进度' : '返回上一页'"
      @action="handleBlockedAction"
    />

    <template v-else-if="order && lockedAfterSaleType">
      <view class="solid-card mb-3 flex flex-col gap-3 p-4">
        <view class="flex items-center justify-between gap-2">
          <text class="text-sm text-[#0F172A] font-semibold">
            关联商品快照
          </text>
          <text class="text-xs text-[#64748B] tabular-nums">
            订单号：{{ order.orderNo }}
          </text>
        </view>
        <view
          v-for="item in order.items"
          :key="item.id || item.skuId"
          class="flex items-center gap-3 border-t border-[#F1F5F9] pt-2.5"
        >
          <image
            :src="resolveMediaUrl(item.imageUrl)"
            mode="aspectFill"
            class="h-14 w-14 flex-shrink-0 rounded-lg bg-[#F1F5F9]"
          />
          <view class="min-w-0 flex flex-1 flex-col gap-1">
            <text class="truncate text-sm text-[#0F172A]">
              {{ item.spuName }}
            </text>
            <text class="truncate text-xs text-[#64748B]">
              {{ item.specLabel || '默认规格' }} · x{{ item.qty }}
            </text>
          </view>
        </view>
      </view>

      <view class="solid-card mb-3 flex flex-col gap-2.5 p-4">
        <view class="flex items-center justify-between">
          <text class="text-xs text-[#64748B]">
            售后类型（按订单状态自动锁定）
          </text>
          <text
            class="rounded-full px-2.5 py-0.5 text-xs font-semibold"
            :style="{ color: BRAND_CONFIG.primary, backgroundColor: BRAND_CONFIG.primarySoft }"
          >
            {{ getAfterSaleTypeLabel(lockedAfterSaleType) }}
          </text>
        </view>
        <text class="text-xs text-[#64748B] leading-relaxed">
          {{ lockedAfterSaleType === 'REFUND_ONLY'
            ? '当前订单尚未发货，仅支持整单仅退款；退款完成后库存将自动回补。'
            : '当前订单已发货或已完成，仅支持整单退货退款；审核通过后请按说明寄回商品并回填单号。' }}
        </text>
        <view class="flex items-center justify-between border-t border-[#F1F5F9] pt-2.5">
          <text class="text-sm text-[#0F172A] font-medium">
            整单退款金额
          </text>
          <text class="text-lg font-bold tabular-nums" :style="{ color: BRAND_CONFIG.price }">
            {{ formatMoney(order.payAmount) }}
          </text>
        </view>
      </view>

      <view class="solid-card mb-3 flex flex-col gap-3 p-4">
        <text class="text-sm text-[#0F172A] font-semibold">
          申请原因
        </text>
        <view class="flex flex-wrap gap-2">
          <view
            v-for="item in quickReasons"
            :key="item"
            class="border rounded-full px-3 py-1 text-xs"
            :style="reason === item
              ? { borderColor: BRAND_CONFIG.primary, backgroundColor: BRAND_CONFIG.primarySoft, color: BRAND_CONFIG.primary }
              : { borderColor: 'rgba(15, 23, 42, 0.12)', color: '#475569' }"
            @click="handleSelectQuickReason(item)"
          >
            {{ item }}
          </view>
        </view>
        <wd-input
          v-model="reason"
          :maxlength="255"
          clearable
          placeholder="点击上方快捷原因或手动输入具体原因"
        />
      </view>

      <view class="solid-card mb-3 flex flex-col gap-2 p-4">
        <text class="text-sm text-[#0F172A] font-semibold">
          补充说明（选填）
        </text>
        <wd-textarea
          v-model="description"
          :maxlength="500"
          show-word-limit
          placeholder="请补充描述商品问题或诉求细节，便于商家快速审核"
        />
      </view>

      <view class="solid-card flex flex-col gap-3 p-4">
        <view class="flex items-center justify-between">
          <text class="text-sm text-[#0F172A] font-semibold">
            凭证图片（{{ evidences.length }}/{{ MAX_AFTER_SALE_EVIDENCE_COUNT }}）
          </text>
          <text class="text-xs text-[#94A3B8]">
            私有存储 · 单张 ≤ 5MB
          </text>
        </view>
        <view class="grid grid-cols-3 gap-2.5">
          <view
            v-for="(item, index) in evidences"
            :key="item.objectKey"
            class="relative aspect-square overflow-hidden border border-[#E2E8F0] rounded-lg bg-[#F8FAFC]"
          >
            <image
              :src="resolveMediaUrl(item.previewUrl)"
              mode="aspectFill"
              class="h-full w-full"
              @click="handlePreviewEvidence(index)"
            />
            <view
              class="absolute right-1 top-1 h-5 w-5 flex items-center justify-center rounded-full bg-black/60"
              @click.stop="handleRemoveEvidence(index)"
            >
              <wd-icon name="close" size="12px" color="#FFFFFF" />
            </view>
          </view>

          <view
            v-if="canChooseMoreEvidence"
            data-testid="after-sale-evidence-upload"
            class="aspect-square flex flex-col items-center justify-center gap-1 border border-[#CBD5E1] rounded-lg border-dashed bg-[#F8FAFC]"
            @click="handleChooseEvidence"
          >
            <wd-icon :name="uploading ? 'refresh' : 'camera'" size="24px" color="#64748B" />
            <text class="text-xs text-[#64748B]">
              {{ uploading ? '上传中...' : '上传凭证' }}
            </text>
          </view>
        </view>
        <text class="text-xs text-[#94A3B8] leading-relaxed">
          最多上传 6 张私有凭证图片，单张不超过 5MB。凭证仅对您与门店客服可见。
        </text>
      </view>

      <view class="safe-area-bottom fixed bottom-0 left-0 right-0 z-20 border-t border-[#E2E8F0] bg-white px-4 py-2.5">
        <wd-button
          data-testid="after-sale-apply-submit"
          type="primary"
          round
          block
          :loading="submitting || uploading"
          :disabled="loading"
          @click="handleSubmit"
        >
          提交售后申请
        </wd-button>
      </view>
    </template>
  </view>
</template>
