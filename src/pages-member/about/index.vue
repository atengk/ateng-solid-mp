<script setup lang="ts">
/**
 * 关于我们、用户协议与隐私政策页（支持 ?tab=about|terms|privacy 直达）。
 *
 * @author Ateng
 * @since 2026-12-25
 */

import { onLoad } from '@dcloudio/uni-app'
import { ref } from 'vue'
import SolidBrandMark from '@/components/SolidBrandMark.vue'
import { BRAND_CONFIG } from '@/config/brand'

definePage({
  style: {
    navigationBarTitleText: '关于与协议',
  },
})

type AboutTab = 'about' | 'terms' | 'privacy'

const activeTab = ref<AboutTab>('about')

onLoad((query) => {
  const tab = query?.tab
  if (tab === 'terms' || tab === 'privacy' || tab === 'about') {
    activeTab.value = tab
  }
})
</script>

<template>
  <view class="min-h-screen bg-canvas">
    <wd-tabs v-model="activeTab" sticky>
      <wd-tab name="about" title="关于我们">
        <view class="p-4">
          <view class="solid-card flex flex-col items-center gap-3 p-6 text-center">
            <SolidBrandMark :size="44" :color="BRAND_CONFIG.primary" />
            <text class="text-base text-[#0F172A] font-semibold">
              {{ BRAND_CONFIG.appTitle }}
            </text>
            <text class="text-xs text-[#64748B]">
              {{ BRAND_CONFIG.shortName }} 官方移动端消费端
            </text>
            <text class="text-sm text-[#475569] leading-relaxed">
              面向微信小程序与 H5 的统一会员与移动消费体验，提供跨门店无感上下文、安全的个人资料管理与可插拔商城扩展能力。
            </text>
          </view>
        </view>
      </wd-tab>

      <wd-tab name="terms" title="用户协议">
        <view class="p-4">
          <view class="solid-card flex flex-col gap-3 p-5 text-sm text-[#475569] leading-relaxed">
            <text class="text-base text-[#0F172A] font-semibold">
              用户服务协议
            </text>
            <text>
              1. 会员账号仅限本人使用，同一门店下各会员档案独立隔离，不得转让或用于违法违规行为。
            </text>
            <text>
              2. 您在平台提交的手机号、昵称、收货信息及凭证材料应真实有效，平台将依据适用规则提供相应服务。
            </text>
            <text>
              3. 当门店服务停用或功能调整时，平台将向您展示对应状态说明并提供必要指引。
            </text>
          </view>
        </view>
      </wd-tab>

      <wd-tab name="privacy" title="隐私政策">
        <view class="p-4">
          <view class="solid-card flex flex-col gap-3 p-5 text-sm text-[#475569] leading-relaxed">
            <text class="text-base text-[#0F172A] font-semibold">
              隐私保护政策
            </text>
            <text>
              1. 我们仅收集提供会员登录、资料维护与订单履约所必需的最小个人信息（如昵称、头像、脱敏展示的手机号）。
            </text>
            <text>
              2. 您的个人资料与登录凭据仅在当前门店租户范围内隔离存储与使用，不会跨门店混用。
            </text>
            <text>
              3. 您可随时在个人中心更新昵称与头像，或退出登录清理本机保存的会话令牌。
            </text>
          </view>
        </view>
      </wd-tab>
    </wd-tabs>
  </view>
</template>
