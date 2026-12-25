/**
 * 会话与可选商城购物车跨 Store 无环解耦钩子（保障纯会员壳零残留单裁商城）。
 *
 * @author Ateng
 * @since 2026-12-25
 */

export interface CartLifecycleHooks {
  fetchCart: () => Promise<void>
  clearCart: () => void
  getCartBadgeCount: () => number
}

export interface AuthSessionBridge {
  hasActiveSession: () => boolean
  clearLocalAuth: () => void
  logoutRemoteAndClear: () => Promise<void>
}

const defaultCartHooks: CartLifecycleHooks = {
  fetchCart: async () => {},
  clearCart: () => {},
  getCartBadgeCount: () => 0,
}

const defaultAuthBridge: AuthSessionBridge = {
  hasActiveSession: () => false,
  clearLocalAuth: () => {},
  logoutRemoteAndClear: async () => {},
}

let cartHooks: CartLifecycleHooks = { ...defaultCartHooks }
let authBridge: AuthSessionBridge = { ...defaultAuthBridge }

/**
 * 注册可选商城购物车生命周期钩子（由商城切片的 cartStore 初始化时调用）。
 */
export function registerCartLifecycleHooks(hooks: Partial<CartLifecycleHooks>): void {
  cartHooks = { ...cartHooks, ...hooks }
}

/**
 * 获取当前已注册的购物车生命周期钩子。
 */
export function getCartLifecycleHooks(): CartLifecycleHooks {
  return cartHooks
}

/**
 * 注册认证会话桥接能力（由 authStore 初始化时调用，供 tenantStore 切店清态调用）。
 */
export function registerAuthSessionBridge(bridge: Partial<AuthSessionBridge>): void {
  authBridge = { ...authBridge, ...bridge }
}

/**
 * 获取当前已注册的认证会话桥接。
 */
export function getAuthSessionBridge(): AuthSessionBridge {
  return authBridge
}

/**
 * 重置跨 Store 钩子（仅用于离线单测隔离）。
 */
export function resetSessionHooks(): void {
  cartHooks = { ...defaultCartHooks }
  authBridge = { ...defaultAuthBridge }
}
