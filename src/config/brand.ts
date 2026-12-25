/**
 * 移动端小程序实例品牌与视觉令牌单一真源（Cobalt 品牌基因，首期 Light Only）。
 *
 * @author Ateng
 * @since 2026-12-25
 */

export interface MpBrandConfig {
  /** 应用短品牌名 */
  shortName: string
  /** 页面默认标题与分享文案 */
  appTitle: string
  /** 本地持久化键统一命名空间前缀 */
  storagePrefix: string
  /** 品牌主色（Cobalt） */
  primary: string
  /** 主色按压反馈态 */
  primaryHover: string
  /** 主色浅底提示色 */
  primarySoft: string
  /** 全局画布背景色 */
  bgCanvas: string
  /** 卡片容器底色 */
  bgSurface: string
  /** 价格与实付高亮色 */
  price: string
  /** 成功语义色 */
  success: string
  /** 警示语义色 */
  warning: string
  /** 主文本色 */
  textPrimary: string
  /** 次要说明文本色 */
  textSecondary: string
}

/**
 * 全站唯一品牌与色彩令牌配置。
 */
export const BRAND_CONFIG: Readonly<MpBrandConfig> = {
  shortName: 'Ateng Solid',
  appTitle: 'Ateng Solid 精品商城',
  storagePrefix: 'solid-mp',
  primary: '#1D4ED8',
  primaryHover: '#1E40AF',
  primarySoft: '#EFF6FF',
  bgCanvas: '#F6F7F9',
  bgSurface: '#FFFFFF',
  price: '#DC2626',
  success: '#047857',
  warning: '#92400E',
  textPrimary: '#0F172A',
  textSecondary: '#475569',
}

/**
 * Wot UI v2 主题 CSS 变量映射（供全局样式与配置容器复用）。
 */
export const WOT_THEME_VARS: Readonly<Record<string, string>> = {
  '--wot-color-theme': BRAND_CONFIG.primary,
  '--wot-color-success': BRAND_CONFIG.success,
  '--wot-color-warning': BRAND_CONFIG.warning,
  '--wot-color-danger': BRAND_CONFIG.price,
  '--wot-button-primary-bg-color': BRAND_CONFIG.primary,
}

/**
 * 生成带实例命名空间前缀的本地存储键名。
 */
export function brandStorageKey(suffix: string): string {
  return `${BRAND_CONFIG.storagePrefix}-${suffix}`
}
