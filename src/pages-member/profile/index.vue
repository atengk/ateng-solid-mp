<script setup lang="ts">
/**
 * 个人资料维护页（头像上传直刷本地资料、昵称性别编辑、微信/短信自助绑号与 127003 冲突提示）。
 *
 * @author Ateng
 * @since 2026-12-25
 */

import { onShow } from '@dcloudio/uni-app'
import { computed, onUnmounted, ref } from 'vue'
import {
  bindSmsPhone,
  bindWechatPhone,

  sendSmsCode,
  updateMemberProfile,
  uploadMemberAvatar,
} from '@/api/member'
import type { MemberGender } from '@/api/member'
import { resolveMediaUrl } from '@/api/request'
import { APP_ERROR_CODES, AppApiError } from '@/api/types'
import { BRAND_CONFIG } from '@/config/brand'
import { useAuthStore } from '@/stores/auth'
import { useTenantStore } from '@/stores/tenant'
import { formatGenderLabel, isValidChinaMobile, maskPhone } from '@/utils/format'
import { isWechatMiniProgram } from '@/utils/platform'

definePage({
  style: {
    navigationBarTitleText: '个人资料',
  },
})

const MAX_AVATAR_BYTES = 2 * 1024 * 1024

const authStore = useAuthStore()
const tenantStore = useTenantStore()

const isMpWeixin = isWechatMiniProgram()
const nickname = ref<string>('')
const gender = ref<MemberGender>(2)
const savingProfile = ref<boolean>(false)
const uploadingAvatar = ref<boolean>(false)

const showBindPhonePanel = ref<boolean>(false)
const bindPhoneInput = ref<string>('')
const bindCodeInput = ref<string>('')
const bindErrorText = ref<string>('')
const bindCountdown = ref<number>(0)
const bindingPhone = ref<boolean>(false)
const sendingBindCode = ref<boolean>(false)

let bindTimer: ReturnType<typeof setInterval> | null = null

const avatarDisplayUrl = computed(() => resolveMediaUrl(authStore.profile?.avatarUrl))
const genderOptions: Array<{ label: string, value: MemberGender }> = [
  { label: '男', value: 0 },
  { label: '女', value: 1 },
  { label: '保密', value: 2 },
]

function syncFormFromProfile(): void {
  if (!authStore.profile) {
    return
  }
  nickname.value = authStore.profile.nickname ?? ''
  gender.value = (authStore.profile.gender ?? 2) as MemberGender
}

function clearBindTimer(): void {
  if (bindTimer) {
    clearInterval(bindTimer)
    bindTimer = null
  }
}

onShow(async () => {
  if (!authStore.ensureLogin({ path: '/pages-member/profile/index', isTabBar: false })) {
    return
  }
  if (!authStore.profile) {
    await authStore.fetchProfile()
  }
  syncFormFromProfile()
})

onUnmounted(() => {
  clearBindTimer()
})

function startBindCountdown(seconds: number): void {
  clearBindTimer()
  bindCountdown.value = seconds > 0 ? seconds : 60
  bindTimer = setInterval(() => {
    bindCountdown.value -= 1
    if (bindCountdown.value <= 0) {
      bindCountdown.value = 0
      clearBindTimer()
    }
  }, 1000)
}

function handleBindPhoneError(err: unknown): void {
  if (err instanceof AppApiError && err.code === APP_ERROR_CODES.PHONE_ALREADY_BOUND) {
    const message = '该手机号已被当前门店其他会员绑定，无法合并'
    bindErrorText.value = message
    uni.showToast({ title: message, icon: 'none' })
    return
  }
  const message = err instanceof AppApiError
    ? err.msg
    : (err instanceof Error ? err.message : '手机号绑定失败')
  bindErrorText.value = message
  uni.showToast({ title: message, icon: 'none' })
}

function handleChooseAvatar(): void {
  if (uploadingAvatar.value) {
    return
  }
  uni.chooseImage({
    count: 1,
    sizeType: ['compressed'],
    sourceType: ['album', 'camera'],
    success: async (res) => {
      const filePath = res.tempFilePaths?.[0]
      const fileSize = Array.isArray(res.tempFiles) ? res.tempFiles[0]?.size : undefined
      if (!filePath) {
        return
      }
      if (typeof fileSize === 'number' && fileSize > MAX_AVATAR_BYTES) {
        uni.showToast({ title: '头像大小不能超过 2MB', icon: 'none' })
        return
      }
      uploadingAvatar.value = true
      try {
        const uploaded = await uploadMemberAvatar(filePath)
        // 后端头像上传事务已直接落库，此处仅局部刷新本地状态，不重复调用 PUT /app/member/profile
        authStore.patchProfileLocal({ avatarUrl: uploaded.avatarUrl })
        uni.showToast({ title: '头像已更新', icon: 'none' })
      }
      catch (err) {
        const message = err instanceof AppApiError ? err.msg : '头像上传失败'
        uni.showToast({ title: message, icon: 'none' })
      }
      finally {
        uploadingAvatar.value = false
      }
    },
  })
}

async function handleSaveProfile(): Promise<void> {
  if (savingProfile.value) {
    return
  }
  const trimmedNickname = nickname.value.trim()
  if (trimmedNickname.length < 1 || trimmedNickname.length > 64) {
    uni.showToast({ title: '昵称长度须在 1 到 64 个字符之间', icon: 'none' })
    return
  }
  savingProfile.value = true
  try {
    const updated = await updateMemberProfile({
      nickname: trimmedNickname,
      gender: gender.value,
    })
    authStore.profile = updated
    syncFormFromProfile()
    uni.showToast({ title: '资料已保存', icon: 'none' })
  }
  catch (err) {
    const message = err instanceof AppApiError ? err.msg : '保存资料失败'
    uni.showToast({ title: message, icon: 'none' })
  }
  finally {
    savingProfile.value = false
  }
}

async function handleBindWxPhone(event: unknown): Promise<void> {
  if (bindingPhone.value) {
    return
  }
  const payload = event as { code?: string, detail?: { code?: string } } | undefined
  const phoneCode = (payload?.detail?.code ?? payload?.code ?? '').trim()
  if (!phoneCode) {
    uni.showToast({ title: '已取消手机号授权', icon: 'none' })
    return
  }
  bindErrorText.value = ''
  bindingPhone.value = true
  try {
    const updated = await bindWechatPhone({ phoneCode })
    authStore.profile = updated
    syncFormFromProfile()
    uni.showToast({ title: '手机号已绑定', icon: 'none' })
  }
  catch (err) {
    handleBindPhoneError(err)
  }
  finally {
    bindingPhone.value = false
  }
}

async function handleSendBindCode(): Promise<void> {
  if (bindCountdown.value > 0 || sendingBindCode.value) {
    return
  }
  const phone = bindPhoneInput.value.trim()
  if (!isValidChinaMobile(phone)) {
    bindErrorText.value = '请输入有效的 11 位手机号'
    return
  }
  bindErrorText.value = ''
  sendingBindCode.value = true
  try {
    const res = await sendSmsCode({ phone, scene: 'BIND_PHONE' })
    startBindCountdown(res.cooldownSeconds || 60)
    uni.showToast({ title: '绑定验证码已发送', icon: 'none' })
  }
  catch (err) {
    handleBindPhoneError(err)
  }
  finally {
    sendingBindCode.value = false
  }
}

async function handleBindSmsPhone(): Promise<void> {
  if (bindingPhone.value) {
    return
  }
  const phone = bindPhoneInput.value.trim()
  const code = bindCodeInput.value.trim()
  if (!isValidChinaMobile(phone)) {
    bindErrorText.value = '请输入有效的 11 位手机号'
    return
  }
  if (!code) {
    bindErrorText.value = '请输入短信验证码'
    return
  }
  bindErrorText.value = ''
  bindingPhone.value = true
  try {
    const updated = await bindSmsPhone({ phone, code })
    authStore.profile = updated
    syncFormFromProfile()
    bindPhoneInput.value = ''
    bindCodeInput.value = ''
    showBindPhonePanel.value = false
    uni.showToast({ title: '手机号已更新', icon: 'none' })
  }
  catch (err) {
    handleBindPhoneError(err)
  }
  finally {
    bindingPhone.value = false
  }
}
</script>

<template>
  <view class="min-h-screen flex flex-col gap-4 bg-canvas p-4">
    <view class="solid-card flex items-center justify-between p-5" @click="handleChooseAvatar">
      <view class="flex items-center gap-3">
        <view
          class="h-14 w-14 flex items-center justify-center overflow-hidden rounded-full"
          :style="{ backgroundColor: BRAND_CONFIG.primarySoft }"
        >
          <image
            v-if="avatarDisplayUrl"
            :src="avatarDisplayUrl"
            mode="aspectFill"
            class="h-full w-full"
          />
          <wd-icon v-else name="user" size="26px" :color="BRAND_CONFIG.primary" />
        </view>
        <view class="flex flex-col gap-1">
          <text class="text-sm text-[#0F172A] font-medium">
            会员头像
          </text>
          <text class="text-xs text-[#64748B]">
            {{ uploadingAvatar ? '正在上传...' : '点击更换头像（不超过 2MB）' }}
          </text>
        </view>
      </view>
      <wd-icon name="camera" size="20px" :color="BRAND_CONFIG.primary" />
    </view>

    <view class="solid-card flex flex-col gap-4 p-5">
      <view class="flex flex-col gap-1.5">
        <text class="text-xs text-[#64748B]">
          昵称
        </text>
        <wd-input
          v-model="nickname"
          :maxlength="64"
          clearable
          placeholder="请输入会员昵称"
        />
      </view>

      <view class="flex flex-col gap-2">
        <text class="text-xs text-[#64748B]">
          性别（当前：{{ formatGenderLabel(gender) }}）
        </text>
        <view class="flex gap-2">
          <view
            v-for="item in genderOptions"
            :key="item.value"
            class="flex-1 border rounded-lg py-2 text-center text-sm"
            :style="gender === item.value
              ? { borderColor: BRAND_CONFIG.primary, backgroundColor: BRAND_CONFIG.primarySoft, color: BRAND_CONFIG.primary }
              : { borderColor: 'rgba(15, 23, 42, 0.1)', color: '#475569' }"
            @click="gender = item.value"
          >
            {{ item.label }}
          </view>
        </view>
      </view>

      <wd-button
        type="primary"

        round block
        :loading="savingProfile"
        @click="handleSaveProfile"
      >
        保存资料
      </wd-button>
    </view>

    <view class="solid-card flex flex-col gap-3 p-5">
      <view class="flex items-center justify-between">
        <view class="flex flex-col gap-0.5">
          <text class="text-sm text-[#0F172A] font-semibold">
            绑定手机号
          </text>
          <text class="text-xs text-[#64748B]">
            {{ authStore.profile?.phoneBound ? maskPhone(authStore.profile.phoneMasked) : '暂未绑定' }}
          </text>
        </view>

        <text
          v-if="tenantStore.smsLoginEnabled"
          class="text-xs"
          :style="{ color: BRAND_CONFIG.primary }"
          @click="showBindPhonePanel = !showBindPhonePanel"
        >
          {{ showBindPhonePanel ? '收起' : (authStore.profile?.phoneBound ? '更换手机号' : '短信绑定') }}
        </text>
      </view>

      <wd-button
        v-if="isMpWeixin && tenantStore.wechatMpEnabled"
        type="primary"
        variant="plain"

        round block
        :loading="bindingPhone"
        open-type="getPhoneNumber"
        @getphonenumber="handleBindWxPhone"
      >
        {{ authStore.profile?.phoneBound ? '微信一键更换手机号' : '微信一键绑定手机号' }}
      </wd-button>

      <view v-if="showBindPhonePanel && tenantStore.smsLoginEnabled" class="flex flex-col gap-3 pt-1">
        <wd-input
          v-model="bindPhoneInput"
          type="tel"
          :maxlength="11"
          clearable
          placeholder="请输入新的 11 位手机号"
        />
        <view class="flex items-center gap-2">
          <view class="flex-1">
            <wd-input
              v-model="bindCodeInput"
              type="number"
              :maxlength="6"
              placeholder="请输入短信验证码"
            />
          </view>
          <wd-button
            type="primary"
            variant="plain"
            size="small"
            :disabled="bindCountdown > 0 || sendingBindCode"
            @click="handleSendBindCode"
          >
            {{ bindCountdown > 0 ? `${bindCountdown}s` : '获取验证码' }}
          </wd-button>
        </view>
        <wd-button
          type="primary"

          round block
          :loading="bindingPhone"
          @click="handleBindSmsPhone"
        >
          确认绑定
        </wd-button>
      </view>

      <text v-if="bindErrorText" class="text-xs text-[#DC2626]">
        {{ bindErrorText }}
      </text>
    </view>
  </view>
</template>
