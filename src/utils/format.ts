/**
 * 手机号校验、脱敏展示、定点金额与倒计时格式化工具。
 *
 * @author Ateng
 * @since 2026-12-25
 */

const CHINA_MOBILE_REGEX = /^1[3-9]\d{9}$/
const DECIMAL_INPUT_REGEX = /^([+-])?(\d+)(?:\.(\d+))?(?:e([+-]?\d+))?$/i
const LOCAL_DATETIME_REGEX = /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2}):(\d{2})(?:\.(\d{1,3}))?$/

export type MoneyInput = string | number | null | undefined

export interface FormatMoneyOptions {
  /** 货币符号（默认 ¥） */
  symbol?: string
  /** 小数位数（默认 2） */
  decimals?: number
  /** 是否开启千分位分隔（默认 false） */
  thousandSeparator?: boolean
}

export interface CountdownResult {
  expired: boolean
  remainingSeconds: number
  hours: string
  minutes: string
  seconds: string
  text: string
}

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

/**
 * 将十进制或科学计数法字符串展开为纯整数数字串与小数位数，全程避免 IEEE-754 浮点误差。
 */
function parseDecimalToScaledDigits(input: MoneyInput): {
  negative: boolean
  digits: string
  scale: number
} | null {
  if (input == null) {
    return null
  }
  const raw = typeof input === 'number'
    ? (Number.isFinite(input) ? String(input) : '')
    : String(input).trim().replace(/,/g, '')
  if (!raw) {
    return null
  }
  const match = DECIMAL_INPUT_REGEX.exec(raw)
  if (!match) {
    return null
  }
  const negative = match[1] === '-'
  const intPart = match[2] ?? '0'
  const fracPart = match[3] ?? ''
  const exp = match[4] ? Number.parseInt(match[4], 10) : 0
  if (!Number.isFinite(exp)) {
    return null
  }
  let digits = `${intPart}${fracPart}`
  let scale = fracPart.length - exp
  if (scale < 0) {
    digits = `${digits}${'0'.repeat(-scale)}`
    scale = 0
  }
  digits = digits.replace(/^0+/, '') || '0'
  return { negative, digits, scale }
}

/**
 * 纯十进制数字字符串加 1（避免 ES6 构建目标与旧版小程序基础库对 BigInt 的兼容限制）。
 */
function incrementDigitString(digits: string): string {
  const chars = digits.split('')
  let carry = 1
  for (let i = chars.length - 1; i >= 0 && carry > 0; i -= 1) {
    const next = chars[i].charCodeAt(0) - 48 + carry
    if (next >= 10) {
      chars[i] = '0'
      carry = 1
    }
    else {
      chars[i] = String(next)
      carry = 0
    }
  }
  return carry > 0 ? `1${chars.join('')}` : chars.join('')
}

/**
 * 纯十进制字符串四舍五入缩放，返回最小单位的非负整数字符串（兼容任意位数与 ES6 目标）。
 */
function roundToScale(digits: string, currentScale: number, targetScale: number): string {
  if (currentScale === targetScale) {
    return digits.replace(/^0+/, '') || '0'
  }
  if (currentScale < targetScale) {
    const expanded = `${digits}${'0'.repeat(targetScale - currentScale)}`
    return expanded.replace(/^0+/, '') || '0'
  }
  const diff = currentScale - targetScale
  const cutIndex = digits.length - diff
  const keptRaw = cutIndex > 0 ? digits.slice(0, cutIndex) : '0'
  const firstDropped = cutIndex >= 0 ? digits[cutIndex] : '0'
  const rounded = firstDropped >= '5' ? incrementDigitString(keptRaw) : keptRaw
  return rounded.replace(/^0+/, '') || '0'
}

function addThousandSeparators(intStr: string): string {
  return intStr.replace(/\B(?=(\d{3})+(?!\d))/g, ',')
}

/**
 * 格式化金额（纯定点字符串计算，零浮点毛刺、兼容 ES6、禁科学计数法、消除 -¥0.00）。
 */
export function formatMoney(value: MoneyInput, options: FormatMoneyOptions = {}): string {
  const symbol = options.symbol ?? '¥'
  const decimals = Math.max(0, options.decimals ?? 2)
  const parsed = parseDecimalToScaledDigits(value)
  if (!parsed) {
    const zeroFrac = decimals > 0 ? `.${'0'.repeat(decimals)}` : ''
    return `${symbol}0${zeroFrac}`
  }
  const rawStr = roundToScale(parsed.digits, parsed.scale, decimals)
  const isZero = rawStr === '0'
  const sign = parsed.negative && !isZero ? '-' : ''

  if (decimals === 0) {
    const intPart = options.thousandSeparator ? addThousandSeparators(rawStr) : rawStr
    return `${sign}${symbol}${intPart}`
  }
  const padded = rawStr.length <= decimals ? `${'0'.repeat(decimals - rawStr.length + 1)}${rawStr}` : rawStr
  const intRaw = padded.slice(0, -decimals)
  const fracRaw = padded.slice(-decimals)
  const intPart = options.thousandSeparator ? addThousandSeparators(intRaw) : intRaw
  return `${sign}${symbol}${intPart}.${fracRaw}`
}

/**
 * 格式化价格区间：起止价相同时仅显示单价，不同时显示 ¥min ~ ¥max。
 */
export function formatPriceRange(minPrice: MoneyInput, maxPrice?: MoneyInput): string {
  const minText = formatMoney(minPrice)
  if (maxPrice == null || String(maxPrice).trim() === '') {
    return minText
  }
  const maxText = formatMoney(maxPrice)
  return minText === maxText ? minText : `${minText} ~ ${maxText}`
}

function parseTargetTimestampMs(targetTime: string | number | Date | null | undefined): number | null {
  if (targetTime == null || targetTime === '') {
    return null
  }
  if (targetTime instanceof Date) {
    const time = targetTime.getTime()
    return Number.isFinite(time) ? time : null
  }
  if (typeof targetTime === 'number') {
    return Number.isFinite(targetTime) ? targetTime : null
  }
  const trimmed = targetTime.trim()
  if (!trimmed) {
    return null
  }
  // 手拆 yyyy-MM-dd HH:mm:ss 规避 iOS / 老版 WebView 对空格分隔时间字符串的 NaN 兼容问题
  const localMatch = LOCAL_DATETIME_REGEX.exec(trimmed)
  if (localMatch) {
    const year = Number.parseInt(localMatch[1], 10)
    const month = Number.parseInt(localMatch[2], 10) - 1
    const day = Number.parseInt(localMatch[3], 10)
    const hour = Number.parseInt(localMatch[4], 10)
    const minute = Number.parseInt(localMatch[5], 10)
    const second = Number.parseInt(localMatch[6], 10)
    const ms = localMatch[7] ? Number.parseInt(localMatch[7].padEnd(3, '0'), 10) : 0
    return new Date(year, month, day, hour, minute, second, ms).getTime()
  }
  const parsed = Date.parse(trimmed)
  return Number.isFinite(parsed) ? parsed : null
}

function pad2(num: number): string {
  return String(num).padStart(2, '0')
}

/**
 * 计算目标时间距离当前时刻的剩余倒计时（支持 >= 24 小时，过期统一归零）。
 */
export function formatCountdown(
  targetTime: string | number | Date | null | undefined,
  nowMs: number = Date.now(),
): CountdownResult {
  const targetMs = parseTargetTimestampMs(targetTime)
  if (targetMs == null || targetMs <= nowMs) {
    return {
      expired: true,
      remainingSeconds: 0,
      hours: '00',
      minutes: '00',
      seconds: '00',
      text: '已过期',
    }
  }
  const remainingSeconds = Math.floor((targetMs - nowMs) / 1000)
  if (remainingSeconds <= 0) {
    return {
      expired: true,
      remainingSeconds: 0,
      hours: '00',
      minutes: '00',
      seconds: '00',
      text: '已过期',
    }
  }
  const hours = pad2(Math.floor(remainingSeconds / 3600))
  const minutes = pad2(Math.floor((remainingSeconds % 3600) / 60))
  const seconds = pad2(remainingSeconds % 60)
  return {
    expired: false,
    remainingSeconds,
    hours,
    minutes,
    seconds,
    text: `${hours}:${minutes}:${seconds}`,
  }
}
