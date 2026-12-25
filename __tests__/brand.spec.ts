/**
 * 品牌令牌单源与离线 uni 替身夹具基座验证测试（随静态类型检查与 Lint 校验）。
 *
 * @author Ateng
 * @since 2026-12-25
 */

import { beforeEach, describe, expect, it } from 'vitest'
import {
  BRAND_CONFIG,
  brandStorageKey,
  resolveBrandMonogram,
  WOT_THEME_VARS,
} from '@/config/brand'
import { fakeUniState } from './setup/uni-mock'

const HEX_COLOR_RE = /^#[0-9a-f]{6}$/i

describe('brand config and uni mock fixture', () => {
  beforeEach(() => {
    fakeUniState.reset()
  })

  it('exposes valid brand tokens and maps them to Wot UI theme vars', () => {
    expect(BRAND_CONFIG.shortName.trim().length).toBeGreaterThan(0)
    expect(BRAND_CONFIG.appTitle.trim().length).toBeGreaterThan(0)
    expect(BRAND_CONFIG.storagePrefix.trim().length).toBeGreaterThan(0)
    expect(BRAND_CONFIG.primary).toMatch(HEX_COLOR_RE)
    expect(BRAND_CONFIG.primaryHover).toMatch(HEX_COLOR_RE)
    expect(BRAND_CONFIG.primarySoft).toMatch(HEX_COLOR_RE)
    expect(BRAND_CONFIG.price).toMatch(HEX_COLOR_RE)
    expect(BRAND_CONFIG.success).toMatch(HEX_COLOR_RE)
    expect(BRAND_CONFIG.warning).toMatch(HEX_COLOR_RE)
    expect(['default', 'monogram', 'custom']).toContain(BRAND_CONFIG.markMode)
    expect(typeof BRAND_CONFIG.customLogoUrl).toBe('string')

    expect(WOT_THEME_VARS['--wot-color-theme']).toBe(BRAND_CONFIG.primary)
    expect(WOT_THEME_VARS['--wot-button-primary-bg-color']).toBe(BRAND_CONFIG.primary)
    expect(WOT_THEME_VARS['--wot-color-success']).toBe(BRAND_CONFIG.success)
    expect(WOT_THEME_VARS['--wot-color-warning']).toBe(BRAND_CONFIG.warning)
    expect(WOT_THEME_VARS['--wot-color-danger']).toBe(BRAND_CONFIG.price)
    expect(brandStorageKey('tenant-id')).toBe(`${BRAND_CONFIG.storagePrefix}-tenant-id`)
  })

  it('resolves brand monogram glyph safely across locales and blanks', () => {
    expect(resolveBrandMonogram('Ateng Solid')).toBe('A')
    expect(resolveBrandMonogram('  cobalt shop')).toBe('C')
    expect(resolveBrandMonogram('星辰商城')).toBe('星')
    expect(resolveBrandMonogram('   ')).toBe('A')
  })

  it('supports isolated uni storage operations', () => {
    const testKey = brandStorageKey('test')
    uni.setStorageSync(testKey, 'ok')
    expect(uni.getStorageSync(testKey)).toBe('ok')
    uni.removeStorageSync(testKey)
    expect(uni.getStorageSync(testKey)).toBeUndefined()
  })
})
