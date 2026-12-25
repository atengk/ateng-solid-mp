/**
 * 手机号校验、脱敏展示与会员基础文本格式化工具。
 *
 * @author Ateng
 * @since 2026-12-25
 */

const CHINA_MOBILE_REGEX = /^1[3-9]\d{9}$/

/**
 * 校验中国大陆 11 位手机号格式。
 */
export function isValidChinaMobile(phone: string): boolean {
  return CHINA_MOBILE_REGEX.test(phone.trim())
}

/**
 * 手机号脱敏显示（已脱敏文本原样返回）。
 */
export function maskPhone(phone?: string | null): string {
  const value = (phone ?? '').trim()
  if (!value) {
    return ''
  }
  if (value.includes('*')) {
    return value
  }
  if (value.length >= 7) {
    return `${value.slice(0, 3)}****${value.slice(-4)}`
  }
  return value
}

/**
 * 通用文本脱敏，默认保留首尾字符。
 */
export function maskText(text?: string | null, head = 2, tail = 2): string {
  const value = (text ?? '').trim()
  if (!value) {
    return ''
  }
  if (value.length <= head + tail) {
    return value
  }
  return `${value.slice(0, head)}***${value.slice(-tail)}`
}

/**
 * 映射后端会员性别编码（0男 1女 2未知）。
 */
export function formatGenderLabel(gender?: number | null): string {
  if (gender === 0) {
    return '男'
  }
  if (gender === 1) {
    return '女'
  }
  return '保密'
}
