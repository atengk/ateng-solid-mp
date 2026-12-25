/**
 * 定点字符串金额格式化、价格区间与倒计时格式化离线单测。
 *
 * @author Ateng
 * @since 2026-12-25
 */

import { describe, expect, it } from 'vitest'
import { formatCountdown, formatMoney, formatPriceRange } from '@/utils/format'

describe('utils/format 定点金额与倒计时格式化', () => {
  it('formatMoney 无浮点毛刺、支持超大数与科学计数法、补齐两位小数并消除 -¥0.00', () => {
    expect(formatMoney(null)).toBe('¥0.00')
    expect(formatMoney(undefined)).toBe('¥0.00')
    expect(formatMoney(0)).toBe('¥0.00')
    expect(formatMoney('-0.0001')).toBe('¥0.00')
    expect(formatMoney('128')).toBe('¥128.00')
    expect(formatMoney('128.5')).toBe('¥128.50')
    expect(formatMoney('1.005')).toBe('¥1.01')
    expect(formatMoney('0.30000000000000004')).toBe('¥0.30')
    expect(formatMoney('1e-7')).toBe('¥0.00')
    expect(formatMoney('1.234e+3')).toBe('¥1234.00')
    expect(formatMoney('99999999999999999.9')).toBe('¥99999999999999999.90')
    expect(formatMoney('12345.6', { thousandSeparator: true })).toBe('¥12,345.60')
  })

  it('formatPriceRange 相同金额输出单价，不同金额输出区间', () => {
    expect(formatPriceRange('99', '99.00')).toBe('¥99.00')
    expect(formatPriceRange('99', '199.5')).toBe('¥99.00 ~ ¥199.50')
    expect(formatPriceRange('59.9')).toBe('¥59.90')
  })

  it('formatCountdown 兼容空格分隔时间字符串并处理过期与 >=24h 边界', () => {
    const nowMs = new Date(2026, 11, 25, 10, 0, 0).getTime()

    const expired = formatCountdown('2026-12-25 09:59:59', nowMs)
    expect(expired.expired).toBe(true)
    expect(expired.remainingSeconds).toBe(0)
    expect(expired.text).toBe('已过期')

    const exactNow = formatCountdown('2026-12-25 10:00:00', nowMs)
    expect(exactNow.expired).toBe(true)

    const short = formatCountdown('2026-12-25 11:05:09', nowMs)
    expect(short.expired).toBe(false)
    expect(short.text).toBe('01:05:09')

    const long = formatCountdown('2026-12-26 12:00:05', nowMs)
    expect(long.expired).toBe(false)
    expect(long.hours).toBe('26')
    expect(long.text).toBe('26:00:05')
  })
})
