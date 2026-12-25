<script setup lang="ts">
/**
 * 独立售后详情页（预签名凭证大图预览、审核意见/退货说明/失败原因、退货物流回填更新与退款前撤销）。
 *
 * @author Ateng
 * @since 2026-12-25
 */

import { onLoad, onShow } from '@dcloudio/uni-app'
import { computed, ref } from 'vue'
import { getMallAfterSaleDetail } from '@/api/mall'
import type { MallAfterSaleVO } from '@/api/mall'
import { resolveMediaUrl } from '@/api/request'
import { AppApiError } from '@/api/types'
import EmptyState from '@/components/EmptyState.vue'
import { BRAND_CONFIG } from '@/config/brand'
import {
  canCancelAfterSale,
  canSubmitReturnLogistics,
  COMMON_LOGISTICS_COMPANIES,
  confirmAndCancelAfterSale,
  copyTextWithToast,
  getAfterSaleStatusMeta,
  getAfterSaleTypeLabel,
  submitAfterSaleReturnLogisticsFlow,
} from '@/pages-mall/data/fulfillment-flow'
import { useAuthStore } from '@/stores/auth'
import { formatMoney } from '@/utils/format'

definePage({
  style: {
    navigationBarTitleText: '售后详情',
  },
})

const authStore = useAuthStore()

const afterSaleNo = ref<string>('')
const detail = ref<MallAfterSaleVO | null>(null)
const loading = ref<boolean>(false)
const savingLogistics = ref<boolean>(false)
const canceling = ref<boolean>(false)
const errorText = ref<string>('')

const returnCompany = ref<string>('')
const returnNo = ref<string>('')

const statusMeta = computed(() => {
  if (!detail.value) {
    return null
  }
  return getAfterSaleStatusMeta(detail.value.status)
})

const editableReturnLogistics = computed(() => {
  return detail.value ? canSubmitReturnLogistics(detail.value) : false
})

const cancelable = computed(() => {
  return detail.value ? canCancelAfterSale(detail.value) : false
})

const hasReturnLogisticsReadonly = computed(() => {
  if (!detail.value || editableReturnLogistics.value) {
    return false
  }
  return Boolean(detail.value.returnCompany || detail.value.returnNo)
})

function syncLogisticsForm(vo: MallAfterSaleVO): void {
  returnCompany.value = vo.returnCompany ?? ''
  returnNo.value = vo.returnNo ?? ''
}

async function loadDetail(): Promise<void> {
  if (!afterSaleNo.value) {
    errorText.value = '缺少售后单号'
    return
  }
  loading.value = true
  errorText.value = ''
  try {
    const vo = await getMallAfterSaleDetail(afterSaleNo.value)
    detail.value = vo
    syncLogisticsForm(vo)
  }
  catch (err) {
    detail.value = null
    errorText.value = err instanceof AppApiError ? err.msg : '售后详情加载失败'
  }
  finally {
    loading.value = false
  }
}

onLoad((query) => {
  afterSaleNo.value = typeof query?.afterSaleNo === 'string' ? decodeURIComponent(query.afterSaleNo).trim() : ''
})

onShow(() => {
  if (!authStore.ensureLogin({
    path: `/pages-mall/after-sale/detail?afterSaleNo=${encodeURIComponent(afterSaleNo.value)}`,
    isTabBar: false,
  })) {
    return
  }
  loadDetail()
})

function handlePreviewEvidence(index: number): void {
  const urls = (detail.value?.evidenceUrls ?? [])
    .map(url => resolveMediaUrl(url))
    .filter(Boolean)
  if (urls.length === 0) {
    return
  }
  uni.previewImage({
    urls,
    current: urls[index] || urls[0],
  })
}

async function handleSubmitLogistics(): Promise<void> {
  if (savingLogistics.value || !detail.value) {
    return
  }
  savingLogistics.value = true
  try {
    const updated = await submitAfterSaleReturnLogisticsFlow(detail.value, {
      returnCompany: returnCompany.value,
      returnNo: returnNo.value,
    })
    detail.value = updated
    syncLogisticsForm(updated)
    uni.showToast({ title: '退货物流已保存', icon: 'none' })
  }
  catch (err) {
    uni.showToast({
      title: err instanceof AppApiError ? err.msg : (err instanceof Error ? err.message : '保存退货物流失败'),
      icon: 'none',
    })
  }
  finally {
    savingLogistics.value = false
  }
}

async function handleCancelAfterSale(): Promise<void> {
  if (canceling.value || !detail.value) {
    return
  }
  canceling.value = true
  try {
    const updated = await confirmAndCancelAfterSale(detail.value)
    if (updated) {
      detail.value = updated
      syncLogisticsForm(updated)
    }
  }
  catch (err) {
    uni.showToast({
      title: err instanceof AppApiError ? err.msg : '撤销售后失败',
      icon: 'none',
    })
  }
  finally {
    canceling.value = false
  }
}

function handleOpenOrder(): void {
  if (!detail.value?.orderNo) {
    return
  }
  uni.navigateTo({
    url: `/pages-mall/order/detail?orderNo=${encodeURIComponent(detail.value.orderNo)}`,
  })
}
</script>

<template>
  <view class="min-h-screen bg-canvas p-4 pb-28">
    <EmptyState
      v-if="errorText"
      icon="exclamation-circle"
      title="售后详情加载失败"
      :description="errorText"
      action-text="重新加载"
      @action="loadDetail"
    />

    <template v-else-if="detail && statusMeta">
      <view
        class="mb-3 rounded-xl px-5 py-4"
        :style="{ backgroundColor: statusMeta.bgColor }"
      >
        <view class="flex items-center justify-between gap-2">
          <text class="text-lg font-bold" :style="{ color: statusMeta.color }">
            {{ statusMeta.label }}
          </text>
          <text
            class="rounded-full bg-white/80 px-2.5 py-0.5 text-xs font-medium"
            :style="{ color: statusMeta.color }"
          >
            {{ getAfterSaleTypeLabel(detail.afterSaleType) }}
          </text>
        </view>
        <text class="mt-1 block text-xs leading-relaxed" :style="{ color: statusMeta.color }">
          {{ statusMeta.description }}
        </text>
        <view class="mt-2.5 flex items-baseline justify-between border-t border-black/10 pt-2">
          <text class="text-xs" :style="{ color: statusMeta.color }">
            退款金额
          </text>
          <text class="text-lg font-bold tabular-nums" :style="{ color: BRAND_CONFIG.price }">
            {{ formatMoney(detail.refundAmount) }}
          </text>
        </view>
      </view>

      <view
        v-if="detail.refundFailReason"
        class="mb-3 border border-[#FECACA] rounded-xl bg-[#FEF2F2] p-4"
      >
        <view class="flex items-center gap-1.5">
          <wd-icon name="exclamation-circle" size="16px" color="#DC2626" />
          <text class="text-sm text-[#DC2626] font-semibold">
            退款失败原因
          </text>
        </view>
        <text class="mt-1.5 block text-xs text-[#991B1B] leading-relaxed">
          {{ detail.refundFailReason }}
        </text>
      </view>

      <view
        v-if="detail.auditRemark || detail.auditTime"
        class="solid-card mb-3 flex flex-col gap-1.5 p-4"
      >
        <text class="text-sm text-[#0F172A] font-semibold">
          商家审核意见
        </text>
        <text v-if="detail.auditRemark" class="text-xs text-[#475569] leading-relaxed">
          {{ detail.auditRemark }}
        </text>
        <text v-if="detail.auditTime" class="text-xs text-[#94A3B8] tabular-nums">
          审核时间：{{ detail.auditTime }}
        </text>
      </view>

      <view
        v-if="detail.returnInstructions"
        class="solid-card mb-3 flex flex-col gap-2 p-4"
      >
        <view class="flex items-center justify-between gap-2">
          <text class="text-sm text-[#0F172A] font-semibold">
            商家退货地址与说明
          </text>
          <text
            class="text-xs font-medium"
            :style="{ color: BRAND_CONFIG.primary }"
            @click="copyTextWithToast(detail.returnInstructions || '', '退货信息')"
          >
            复制
          </text>
        </view>
        <text class="whitespace-pre-wrap text-xs text-[#475569] leading-relaxed">
          {{ detail.returnInstructions }}
        </text>
      </view>

      <view
        v-if="editableReturnLogistics"
        class="solid-card mb-3 flex flex-col gap-3 p-4"
      >
        <view class="flex items-center justify-between">
          <text class="text-sm text-[#0F172A] font-semibold">
            {{ detail.returnNo ? '更新退货物流' : '回填退货物流' }}
          </text>
          <text class="text-xs text-[#64748B]">
            寄出后请填写运单信息
          </text>
        </view>

        <view class="flex flex-wrap gap-2">
          <view
            v-for="company in COMMON_LOGISTICS_COMPANIES"
            :key="company"
            class="border rounded-full px-2.5 py-1 text-xs"
            :style="returnCompany === company
              ? { borderColor: BRAND_CONFIG.primary, backgroundColor: BRAND_CONFIG.primarySoft, color: BRAND_CONFIG.primary }
              : { borderColor: 'rgba(15, 23, 42, 0.12)', color: '#475569' }"
            @click="returnCompany = company"
          >
            {{ company }}
          </view>
        </view>

        <view class="flex flex-col gap-1">
          <text class="text-xs text-[#64748B]">
            退货物流公司
          </text>
          <wd-input
            v-model="returnCompany"
            :maxlength="64"
            clearable
            placeholder="请输入退货物流公司名称"
          />
        </view>

        <view class="flex flex-col gap-1">
          <text class="text-xs text-[#64748B]">
            退货物流运单号
          </text>
          <wd-input
            v-model="returnNo"
            :maxlength="64"
            clearable
            placeholder="请输入退货快递运单号"
          />
        </view>

        <wd-button
          data-testid="after-sale-return-submit"
          type="primary"
          round
          block
          :loading="savingLogistics"
          @click="handleSubmitLogistics"
        >
          {{ detail.returnNo ? '更新退货物流' : '提交退货物流' }}
        </wd-button>
      </view>

      <view
        v-else-if="hasReturnLogisticsReadonly"
        class="solid-card mb-3 flex items-center justify-between gap-3 p-4"
      >
        <view class="min-w-0 flex flex-1 flex-col gap-1">
          <text class="text-sm text-[#0F172A] font-semibold">
            退货物流信息
          </text>
          <text class="text-xs text-[#475569]">
            物流公司：{{ detail.returnCompany || '-' }}
          </text>
          <text class="truncate text-xs text-[#475569] tabular-nums">
            物流单号：{{ detail.returnNo || '-' }}
          </text>
        </view>
        <wd-button
          v-if="detail.returnNo"
          type="primary"
          variant="plain"
          size="small"
          round
          @click="copyTextWithToast(detail.returnNo, '退货单号')"
        >
          复制单号
        </wd-button>
      </view>

      <view class="solid-card mb-3 flex flex-col gap-2.5 p-4 text-xs text-[#475569]">
        <text class="text-sm text-[#0F172A] font-semibold">
          申请信息与凭证
        </text>
        <view class="flex items-center justify-between gap-2">
          <text class="text-[#64748B]">
            售后单号
          </text>
          <view class="flex items-center gap-1.5">
            <text class="text-[#0F172A] tabular-nums">
              {{ detail.afterSaleNo }}
            </text>
            <text
              class="font-medium"
              :style="{ color: BRAND_CONFIG.primary }"
              @click="copyTextWithToast(detail.afterSaleNo, '售后单号')"
            >
              复制
            </text>
          </view>
        </view>
        <view class="flex items-center justify-between gap-2">
          <text class="text-[#64748B]">
            关联订单
          </text>
          <text
            class="font-medium tabular-nums"
            :style="{ color: BRAND_CONFIG.primary }"
            @click="handleOpenOrder"
          >
            {{ detail.orderNo }} ›
          </text>
        </view>
        <view class="flex items-start justify-between gap-4">
          <text class="flex-shrink-0 text-[#64748B]">
            申请原因
          </text>
          <text class="text-right text-[#0F172A]">
            {{ detail.reason }}
          </text>
        </view>
        <view v-if="detail.description" class="flex items-start justify-between gap-4">
          <text class="flex-shrink-0 text-[#64748B]">
            补充说明
          </text>
          <text class="text-right text-[#0F172A]">
            {{ detail.description }}
          </text>
        </view>
        <view class="flex items-center justify-between gap-2">
          <text class="text-[#64748B]">
            申请时间
          </text>
          <text class="text-[#0F172A] tabular-nums">
            {{ detail.createTime || '-' }}
          </text>
        </view>
        <view v-if="detail.payRefundNo" class="flex items-center justify-between gap-2">
          <text class="text-[#64748B]">
            退款单号
          </text>
          <text class="truncate text-[#0F172A] tabular-nums">
            {{ detail.payRefundNo }}
          </text>
        </view>
        <view v-if="detail.refundTime" class="flex items-center justify-between gap-2">
          <text class="text-[#64748B]">
            退款时间
          </text>
          <text class="text-[#0F172A] tabular-nums">
            {{ detail.refundTime }}
          </text>
        </view>

        <view v-if="detail.evidenceUrls.length > 0" class="border-t border-[#F1F5F9] pt-2.5">
          <text class="mb-2 block text-[#64748B]">
            私有凭证图片（点击查看大图）
          </text>
          <view class="grid grid-cols-3 gap-2.5">
            <image
              v-for="(url, index) in detail.evidenceUrls"
              :key="detail.evidenceKeys[index] || url"
              :src="resolveMediaUrl(url)"
              mode="aspectFill"
              class="aspect-square w-full border border-[#E2E8F0] rounded-lg bg-[#F8FAFC]"
              @click="handlePreviewEvidence(index)"
            />
          </view>
        </view>
      </view>

      <view class="solid-card flex flex-col gap-3 p-4">
        <text class="text-sm text-[#0F172A] font-semibold">
          关联商品快照
        </text>
        <view
          v-for="item in detail.items"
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
          <text class="text-sm text-[#0F172A] font-medium tabular-nums">
            {{ formatMoney(item.subtotal) }}
          </text>
        </view>
      </view>

      <view class="safe-area-bottom fixed bottom-0 left-0 right-0 z-20 flex items-center justify-end gap-2 border-t border-[#E2E8F0] bg-white px-4 py-2.5">
        <wd-button
          v-if="cancelable"
          data-testid="after-sale-cancel-btn"
          type="danger"
          variant="plain"
          size="small"
          round
          :loading="canceling"
          @click="handleCancelAfterSale"
        >
          撤销申请
        </wd-button>

        <wd-button
          type="primary"
          variant="plain"
          size="small"
          round
          @click="handleOpenOrder"
        >
          查看关联订单
        </wd-button>
      </view>
    </template>
  </view>
</template>
