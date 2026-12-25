<script setup lang="ts">
/**
 * 收货地址新增/编辑页（内置分包三级省市区联动 + 微信小程序一键导入原生地址）。
 *
 * @author Ateng
 * @since 2026-12-25
 */

import { onLoad } from '@dcloudio/uni-app'
import type { CascaderOption } from '@wot-ui/ui/components/wd-cascader/types'
import { computed, ref } from 'vue'
import {
  createMallAddress,
  listMallAddresses,
  updateMallAddress,
} from '@/api/mall'
import { AppApiError } from '@/api/types'
import { BRAND_CONFIG } from '@/config/brand'
import { setSelectedCheckoutAddress } from '@/pages-mall/data/checkout-session'
import { findRegionCodesByNames, PCA_REGIONS } from '@/pages-mall/data/pca-regions'
import { useAuthStore } from '@/stores/auth'
import { isValidChinaMobile } from '@/utils/format'
import { chooseWechatAddress, isWechatMiniProgram } from '@/utils/platform'

definePage({
  style: {
    navigationBarTitleText: '编辑收货地址',
  },
})

const authStore = useAuthStore()
const isMpWeixin = isWechatMiniProgram()
const regionOptions = PCA_REGIONS as unknown as CascaderOption[]

const addressId = ref<string>('')
const returnToCheckout = ref<boolean>(false)
const saving = ref<boolean>(false)
const regionPickerVisible = ref<boolean>(false)

const receiverName = ref<string>('')
const receiverPhone = ref<string>('')
const provinceName = ref<string>('')
const provinceCode = ref<string>('')
const cityName = ref<string>('')
const cityCode = ref<string>('')
const districtName = ref<string>('')
const districtCode = ref<string>('')
const detailAddress = ref<string>('')
const isDefault = ref<boolean>(false)

const isEditing = computed(() => Boolean(addressId.value))
const regionDisplayText = computed(() => {
  const parts = [provinceName.value, cityName.value, districtName.value].filter(Boolean)
  return parts.length > 0 ? parts.join(' / ') : '请选择省市区'
})

async function loadEditingAddress(): Promise<void> {
  if (!addressId.value) {
    return
  }
  try {
    const list = await listMallAddresses()
    const target = list.find(item => item.id === addressId.value)
    if (!target) {
      uni.showToast({ title: '地址不存在或已删除', icon: 'none' })
      return
    }
    receiverName.value = target.receiverName
    receiverPhone.value = target.receiverPhone
    provinceName.value = target.provinceName
    cityName.value = target.cityName
    districtName.value = target.districtName
    detailAddress.value = target.detailAddress
    isDefault.value = target.isDefault === 1

    const matchedCodes = findRegionCodesByNames(target.provinceName, target.cityName, target.districtName)
    provinceCode.value = target.provinceCode || matchedCodes.provinceCode
    cityCode.value = target.cityCode || matchedCodes.cityCode
    districtCode.value = target.districtCode || matchedCodes.districtCode
  }
  catch (err) {
    uni.showToast({
      title: err instanceof AppApiError ? err.msg : '地址读取失败',
      icon: 'none',
    })
  }
}

onLoad((query) => {
  returnToCheckout.value = query?.select === '1'
  addressId.value = typeof query?.id === 'string' ? decodeURIComponent(query.id) : ''
  uni.setNavigationBarTitle({ title: isEditing.value ? '编辑收货地址' : '新增收货地址' })
  if (!authStore.ensureLogin({
    path: isEditing.value ? `/pages-mall/address/edit?id=${encodeURIComponent(addressId.value)}` : '/pages-mall/address/edit',
    isTabBar: false,
  })) {
    return
  }
  loadEditingAddress()
})

function handleRegionConfirm(event: { value?: string | number | Array<string | number>, selectedOptions?: CascaderOption[] }): void {
  const options = Array.isArray(event?.selectedOptions) ? event.selectedOptions : []
  const [prov, city, dist] = options
  if (prov) {
    provinceName.value = String(prov.text ?? '')
    provinceCode.value = String(prov.value ?? '')
  }
  if (city) {
    cityName.value = String(city.text ?? '')
    cityCode.value = String(city.value ?? '')
  }
  if (dist) {
    districtName.value = String(dist.text ?? '')
    districtCode.value = String(dist.value ?? '')
  }
}

async function handleImportWechatAddress(): Promise<void> {
  const imported = await chooseWechatAddress()
  if (!imported) {
    return
  }
  receiverName.value = imported.receiverName
  receiverPhone.value = imported.receiverPhone
  provinceName.value = imported.provinceName
  cityName.value = imported.cityName
  districtName.value = imported.districtName
  detailAddress.value = imported.detailAddress
  const matchedCodes = findRegionCodesByNames(
    imported.provinceName,
    imported.cityName,
    imported.districtName,
  )
  provinceCode.value = matchedCodes.provinceCode
  cityCode.value = matchedCodes.cityCode
  districtCode.value = matchedCodes.districtCode
  uni.showToast({ title: '已导入微信收货地址', icon: 'none' })
}

async function handleSave(): Promise<void> {
  if (saving.value) {
    return
  }
  const name = receiverName.value.trim()
  const phone = receiverPhone.value.trim()
  const detail = detailAddress.value.trim()
  if (!name) {
    uni.showToast({ title: '请输入收货人姓名', icon: 'none' })
    return
  }
  if (!isValidChinaMobile(phone)) {
    uni.showToast({ title: '请输入有效的 11 位手机号', icon: 'none' })
    return
  }
  if (!provinceName.value || !cityName.value || !districtName.value) {
    uni.showToast({ title: '请选择完整省市区', icon: 'none' })
    return
  }
  if (!detail) {
    uni.showToast({ title: '请输入详细门牌地址', icon: 'none' })
    return
  }

  saving.value = true
  try {
    const payload = {
      receiverName: name,
      receiverPhone: phone,
      provinceName: provinceName.value,
      provinceCode: provinceCode.value || undefined,
      cityName: cityName.value,
      cityCode: cityCode.value || undefined,
      districtName: districtName.value,
      districtCode: districtCode.value || undefined,
      detailAddress: detail,
      isDefault: (isDefault.value ? 1 : 0) as 0 | 1,
    }
    const saved = isEditing.value
      ? await updateMallAddress(addressId.value, payload)
      : await createMallAddress(payload)

    if (returnToCheckout.value) {
      setSelectedCheckoutAddress(saved)
    }
    uni.showToast({ title: '地址已保存', icon: 'none' })
    uni.navigateBack()
  }
  catch (err) {
    uni.showToast({
      title: err instanceof AppApiError ? err.msg : '保存地址失败',
      icon: 'none',
    })
  }
  finally {
    saving.value = false
  }
}
</script>

<template>
  <view class="min-h-screen flex flex-col gap-4 bg-canvas p-4 pb-24">
    <view
      v-if="isMpWeixin"
      class="solid-card flex items-center justify-between px-4 py-3"
      @click="handleImportWechatAddress"
    >
      <view class="flex items-center gap-2">
        <wd-icon name="location" size="18px" :color="BRAND_CONFIG.primary" />
        <text class="text-sm font-medium" :style="{ color: BRAND_CONFIG.primary }">
          一键导入微信收货地址
        </text>
      </view>
      <wd-icon name="right" size="16px" :color="BRAND_CONFIG.primary" />
    </view>

    <view class="solid-card flex flex-col gap-3 p-4">
      <view class="flex flex-col gap-1">
        <text class="text-xs text-[#64748B]">
          收货人
        </text>
        <wd-input
          v-model="receiverName"
          :maxlength="64"
          clearable
          placeholder="请输入收货人姓名"
        />
      </view>

      <view class="flex flex-col gap-1">
        <text class="text-xs text-[#64748B]">
          手机号码
        </text>
        <wd-input
          v-model="receiverPhone"
          type="tel"
          :maxlength="11"
          clearable
          placeholder="请输入 11 位联系手机号"
        />
      </view>

      <view class="flex flex-col gap-1">
        <text class="text-xs text-[#64748B]">
          所在地区
        </text>
        <view
          class="flex items-center justify-between border border-[#E2E8F0] rounded-lg px-3 py-2.5 text-sm"
          @click="regionPickerVisible = true"
        >
          <text :class="provinceName ? 'text-[#0F172A]' : 'text-[#94A3B8]'">
            {{ regionDisplayText }}
          </text>
          <wd-icon name="right" size="15px" color="#94A3B8" />
        </view>
      </view>

      <view class="flex flex-col gap-1">
        <text class="text-xs text-[#64748B]">
          详细地址
        </text>
        <wd-textarea
          v-model="detailAddress"
          :maxlength="255"
          placeholder="街道、楼栋、单元与门牌号"
        />
      </view>

      <view class="flex items-center justify-between border-t border-[#F1F5F9] pt-3">
        <text class="text-sm text-[#0F172A]">
          设为默认收货地址
        </text>
        <wd-switch v-model="isDefault" />
      </view>
    </view>

    <wd-cascader
      v-model="districtCode"
      v-model:visible="regionPickerVisible"
      :options="regionOptions"
      title="选择所在省市区"
      @confirm="handleRegionConfirm"
    />

    <view class="safe-area-bottom fixed bottom-0 left-0 right-0 z-10 border-t border-[#E2E8F0] bg-white px-4 py-2.5">
      <wd-button type="primary" round block :loading="saving" @click="handleSave">
        保存地址
      </wd-button>
    </view>
  </view>
</template>
