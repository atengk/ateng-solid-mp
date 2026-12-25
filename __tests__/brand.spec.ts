/**
 * 品牌令牌单源与离线 uni 替身夹具基座验证测试（随静态类型检查与 Lint 校验）。
 *
 * @author Ateng
 * @since 2026-12-25
 */

import { beforeEach, describe, expect, it } from 'vitest'
import { BRAND_CONFIG, brandStorageKey, WOT_THEME_VARS } from '@/config/brand'
import { fakeUniState } from './setup/uni-mock'

describe('brand config and uni mock fixture', () => {
  beforeEach(() => {
    fakeUniState.reset()
  })

  it('exposes Cobalt brand tokens and Wot UI theme vars', () => {
    expect(BRAND_CONFIG.primary).toBe('#1D4ED8')
    expect(BRAND_CONFIG.price).toBe('#DC2626')
    expect(WOT_THEME_VARS['--wot-color-theme']).toBe('#1D4ED8')
    expect(brandStorageKey('tenant-id')).toBe('solid-mp-tenant-id')
  })

  it('supports isolated uni storage operations', () => {
    uni.setStorageSync('solid-mp-test', 'ok')
    expect(uni.getStorageSync('solid-mp-test')).toBe('ok')
    uni.removeStorageSync('solid-mp-test')
    expect(uni.getStorageSync('solid-mp-test')).toBeUndefined()
  })
})
