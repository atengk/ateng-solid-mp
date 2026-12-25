<script setup lang="ts">
/**
 * 四态登录页（协议勾选 + 微信小程序一键/静默 + 短信验证码 + 非生产 H5 演示模拟登录）。
 *
 * @author Ateng
 * @since 2026-12-25
 */

import { computed, onUnmounted, ref } from 'vue'
import {
  loginByMock,
  loginBySms,
  loginByWechatMp,
  sendSmsCode,
} from '@/api/member'
import { AppApiError } from '@/api/types'
import SolidBrandMark from '@/components/SolidBrandMark.vue'
import { BRAND_CONFIG } from '@/config/brand'
import { useAuthStore } from '@/stores/auth'
import { useTenantStore } from '@/stores/tenant'
import { isValidChinaMobile } from '@/utils/format'
import { isWechatMiniProgram, loginByWechat } from '@/utils/platform'

definePage({
  style: {
    navigationBarTitleText: '会员登录',
  },
})

const authStore = useAuthStore()
const tenantStore = useTenantStore()

const isMpWeixin = isWechatMiniProgram()
const agreed = ref<boolean>(false)
const activeTab = ref<'wechat' | 'sms'>(
  isMpWeixin && tenantStore.wechatMpEnabled ? 'wechat' : 'sms',
)

const phone = ref<string>('')
const smsCode = ref<string>('')
const countdown = ref<number>(0)
const sendingCode = ref<boolean>(false)
const submitting = ref<boolean>(false)

const showMockCustom = ref<boolean>(false)
const mockPhone = ref<string>('')
const mockNickname = ref<string>('')

let timer: ReturnType<typeof setInterval> | null = null

const canUseWechatTab = computed(() => isMpWeixin && tenantStore.wechatMpEnabled)
const canUseSmsTab = computed(() => tenantStore.smsLoginEnabled)
const canUseMock = computed(() => !isMpWeixin && tenantStore.mockLoginEnabled)

const effectiveTab = computed<'wechat' | 'sms'>(() => {
  if (activeTab.value === 'wechat' && canUseWechatTab.value) {
    return 'wechat'
  }
  if (canUseSmsTab.value) {
    return 'sms'
  }
  return canUseWechatTab.value ? 'wechat' : 'sms'
})

function clearCountdownTimer(): void {
  if (timer) {
    clearInterval(timer)
    timer = null
  }
}

onUnmounted(() => {
  clearCountdownTimer()
})

function startCountdown(seconds: number): void {
  clearCountdownTimer()
  countdown.value = seconds > 0 ? seconds : 60
  timer = setInterval(() => {
    countdown.value -= 1
    if (countdown.value <= 0) {
      countdown.value = 0
      clearCountdownTimer()
    }
  }, 1000)
}

function ensureAgreed(): boolean {
  if (agreed.value) {
    return true
  }
  uni.showToast({
    title: '请先阅读并勾选用户协议与隐私政策',
    icon: 'none',
  })
  return false
}

function getErrorMessage(err: unknown, fallback: string): string {
  if (err instanceof AppApiError) {
    return err.msg
  }
  return err instanceof Error && err.message ? err.message : fallback
}

function openAgreementPage(tab: 'terms' | 'privacy'): void {
  uni.navigateTo({ url: `/pages-member/about/index?tab=${tab}` })
}

function extractPhoneCode(event: unknown): string {
  const payload = event as { code?: string, detail?: { code?: string } } | undefined
  return (payload?.detail?.code ?? payload?.code ?? '').trim()
}

async function handleWechatQuickLogin(event: unknown): Promise<void> {
  if (!ensureAgreed() || submitting.value) {
    return
  }
  const phoneCode = extractPhoneCode(event)
  if (!phoneCode) {
    uni.showToast({ title: '已取消手机号授权，可使用静默登录', icon: 'none' })
    return
  }
  submitting.value = true
  try {
    const jsCode = await loginByWechat()
    const result = await loginByWechatMp({ jsCode, phoneCode })
    await authStore.applyLoginResult(result)
  }
  catch (err) {
    uni.showToast({ title: getErrorMessage(err, '微信一键登录失败'), icon: 'none' })
  }
  finally {
    submitting.value = false
  }
}

async function handleWechatSilentLogin(): Promise<void> {
  if (!ensureAgreed() || submitting.value) {
    return
  }
  submitting.value = true
  try {
    const jsCode = await loginByWechat()
    const result = await loginByWechatMp({ jsCode })
    await authStore.applyLoginResult(result)
  }
  catch (err) {
    uni.showToast({ title: getErrorMessage(err, '微信静默登录失败'), icon: 'none' })
  }
  finally {
    submitting.value = false
  }
}

async function handleSendSms(): Promise<void> {
  if (countdown.value > 0 || sendingCode.value) {
    return
  }
  const normalizedPhone = phone.value.trim()
  if (!isValidChinaMobile(normalizedPhone)) {
    uni.showToast({ title: '请输入有效的 11 位手机号', icon: 'none' })
    return
  }
  sendingCode.value = true
  try {
    const res = await sendSmsCode({ phone: normalizedPhone, scene: 'LOGIN' })
    startCountdown(res.cooldownSeconds || 60)
    uni.showToast({ title: '验证码已发送', icon: 'none' })
  }
  catch (err) {
    uni.showToast({ title: getErrorMessage(err, '验证码发送失败'), icon: 'none' })
  }
  finally {
    sendingCode.value = false
  }
}

async function handleSmsLogin(): Promise<void> {
  if (!ensureAgreed() || submitting.value) {
    return
  }
  const normalizedPhone = phone.value.trim()
  const normalizedCode = smsCode.value.trim()
  if (!isValidChinaMobile(normalizedPhone)) {
    uni.showToast({ title: '请输入有效的 11 位手机号', icon: 'none' })
    return
  }
  if (!normalizedCode) {
    uni.showToast({ title: '请输入短信验证码', icon: 'none' })
    return
  }
  submitting.value = true
  try {
    const result = await loginBySms({
      phone: normalizedPhone,
      code: normalizedCode,
      deviceType: isMpWeixin ? 'MP-WEIXIN' : 'H5',
    })
    await authStore.applyLoginResult(result)
  }
  catch (err) {
    uni.showToast({ title: getErrorMessage(err, '短信登录失败'), icon: 'none' })
  }
  finally {
    submitting.value = false
  }
}

async function handleMockLogin(): Promise<void> {
  if (!ensureAgreed() || submitting.value) {
    return
  }
  const payload: { phone?: string, nickname?: string } = {}
  const customPhone = mockPhone.value.trim()
  const customNickname = mockNickname.value.trim()
  if (customPhone) {
    if (!isValidChinaMobile(customPhone)) {
      uni.showToast({ title: '自定义演示手机号须为 11 位', icon: 'none' })
      return
    }
    payload.phone = customPhone
  }
  if (customNickname) {
    payload.nickname = customNickname
  }
  submitting.value = true
  try {
    const result = await loginByMock(payload)
    await authStore.applyLoginResult(result)
  }
  catch (err) {
    uni.showToast({ title: getErrorMessage(err, '模拟登录失败'), icon: 'none' })
  }
  finally {
    submitting.value = false
  }
}
</script>

<template>
  <view class="min-h-screen flex flex-col justify-between bg-canvas px-5 py-8">
    <view class="flex flex-col gap-5">
      <view class="flex flex-col items-center gap-2 pt-2">
        <SolidBrandMark :size="44" :color="BRAND_CONFIG.primary" />
        <text class="text-xl text-[#0F172A] font-semibold">
          {{ tenantStore.displayStoreName }}
        </text>
        <text class="text-xs text-[#64748B]">
          登录会员账号，同步个人资料与门店权益
        </text>
      </view>

      <view
        v-if="canUseWechatTab || canUseSmsTab"
        class="solid-card flex flex-col gap-4 p-5"
      >
        <view
          v-if="canUseWechatTab && canUseSmsTab"
          class="flex gap-2 rounded-lg bg-[#F1F5F9] p-1"
        >
          <view
            class="flex-1 rounded-md py-2 text-center text-sm font-medium"
            :class="effectiveTab === 'wechat' ? 'bg-white' : 'text-[#475569]'"
            :style="effectiveTab === 'wechat' ? { color: BRAND_CONFIG.primary } : undefined"
            @click="activeTab = 'wechat'"
          >
            微信登录
          </view>
          <view
            data-testid="auth-tab-sms"
            class="flex-1 rounded-md py-2 text-center text-sm font-medium"
            :class="effectiveTab === 'sms' ? 'bg-white' : 'text-[#475569]'"
            :style="effectiveTab === 'sms' ? { color: BRAND_CONFIG.primary } : undefined"
            @click="activeTab = 'sms'"
          >
            短信登录
          </view>
        </view>
        <view
          v-else-if="canUseSmsTab"
          data-testid="auth-tab-sms"
          class="text-sm text-[#0F172A] font-medium"
        >
          短信验证码登录
        </view>

        <view v-if="effectiveTab === 'wechat' && canUseWechatTab" class="flex flex-col gap-3">
          <wd-button
            type="primary"

            round block
            :loading="submitting"
            :open-type="agreed ? 'getPhoneNumber' : undefined"
            @getphonenumber="handleWechatQuickLogin"
            @click="!agreed && ensureAgreed()"
          >
            微信手机号一键登录
          </wd-button>

          <wd-button
            type="primary"
            variant="plain"

            round block
            :loading="submitting"
            @click="handleWechatSilentLogin"
          >
            微信静默快捷登录
          </wd-button>
        </view>

        <view v-else-if="canUseSmsTab" class="flex flex-col gap-3">
          <wd-input
            v-model="phone"
            type="tel"
            :maxlength="11"
            clearable
            placeholder="请输入 11 位手机号"
          />
          <view class="flex items-center gap-2">
            <view class="flex-1">
              <wd-input
                v-model="smsCode"
                type="number"
                :maxlength="6"
                placeholder="请输入短信验证码"
              />
            </view>
            <wd-button
              type="primary"
              variant="plain"
              size="small"
              :disabled="countdown > 0 || sendingCode"
              @click="handleSendSms"
            >
              {{ countdown > 0 ? `${countdown}s 后重发` : '获取验证码' }}
            </wd-button>
          </view>
          <wd-button
            type="primary"

            round block
            :loading="submitting"
            @click="handleSmsLogin"
          >
            登录 / 注册
          </wd-button>
        </view>
      </view>

      <view
        v-if="canUseMock"
        data-testid="auth-mock-card"
        class="solid-card flex flex-col gap-3 p-5"
      >
        <view class="flex items-center justify-between">
          <text class="text-sm text-[#0F172A] font-semibold">
            演示模拟登录（仅非生产）
          </text>
          <text
            class="text-xs"
            :style="{ color: BRAND_CONFIG.primary }"
            @click="showMockCustom = !showMockCustom"
          >
            {{ showMockCustom ? '收起参数' : '自定义手机号/昵称' }}
          </text>
        </view>

        <view v-if="showMockCustom" class="flex flex-col gap-2">
          <wd-input
            v-model="mockPhone"
            type="tel"
            :maxlength="11"
            clearable
            placeholder="可选：自定义 11 位演示手机号"
          />
          <wd-input
            v-model="mockNickname"
            :maxlength="32"
            clearable
            placeholder="可选：自定义演示会员昵称"
          />
        </view>

        <wd-button
          data-testid="auth-mock-submit"
          type="primary"
          variant="soft"

          round block
          :loading="submitting"
          @click="handleMockLogin"
        >
          一键演示登录
        </wd-button>
      </view>

      <view
        v-if="!canUseWechatTab && !canUseSmsTab && !canUseMock"
        class="solid-card p-6 text-center text-sm text-[#475569]"
      >
        当前门店暂未开放可用的登录方式，请稍后重试或联系门店管理员。
      </view>
    </view>

    <view class="mt-8 flex items-center justify-center gap-1.5 text-xs text-[#64748B]">
      <view data-testid="auth-agreement-checkbox" class="flex items-center">
        <wd-checkbox v-model="agreed" shape="circle" />
      </view>
      <text @click="agreed = !agreed">
        我已阅读并同意
      </text>
      <text :style="{ color: BRAND_CONFIG.primary }" @click="openAgreementPage('terms')">
        《用户协议》
      </text>
      <text>与</text>
      <text :style="{ color: BRAND_CONFIG.primary }" @click="openAgreementPage('privacy')">
        《隐私政策》
      </text>
    </view>
  </view>
</template>
