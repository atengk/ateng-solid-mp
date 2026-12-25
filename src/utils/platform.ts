/**
 * 极薄双端平台适配层（全仓唯一条件编译边界，仅支持 mp-weixin 与 h5）。
 *
 * @author Ateng
 * @since 2026-12-25
 */

export type AppPlatform = 'MP-WEIXIN' | 'H5'

export interface WechatAddressResult {
  receiverName: string
  receiverPhone: string
  provinceName: string
  cityName: string
  districtName: string
  detailAddress: string
}

let platformOverrideForTest: AppPlatform | null = null

/**
 * 仅用于离线单测覆盖当前运行平台（避免 Vitest 未走 UniApp 条件编译导致分支冲突）。
 */
export function setPlatformOverrideForTest(platform: AppPlatform | null): void {
  platformOverrideForTest = platform
}

/**
 * 获取当前编译/运行的目标平台。
 */
export function getAppPlatform(): AppPlatform {
  if (platformOverrideForTest) {
    return platformOverrideForTest
  }
  let detected: AppPlatform = 'H5'
  // #ifdef MP-WEIXIN
  detected = 'MP-WEIXIN'
  // #endif
  // #ifdef H5
  detected = 'H5'
  // #endif
  return detected
}

/**
 * 当前是否运行于微信小程序端。
 */
export function isWechatMiniProgram(): boolean {
  return getAppPlatform() === 'MP-WEIXIN'
}

/**
 * 读取微信小程序 AppID；H5 端返回空字符串。
 * 非生产环境允许读取 VITE_WX_APPID 作为本地开发者工具兜底。
 */
export function getMiniProgramAppId(): string {
  if (!isWechatMiniProgram()) {
    return ''
  }
  try {
    const accountInfo = uni.getAccountInfoSync?.()
    const runtimeAppId = accountInfo?.miniProgram?.appId?.trim()
    if (runtimeAppId) {
      return runtimeAppId
    }
  }
  catch {
    // 部分运行环境或基础库版本不支持 getAccountInfoSync，回退至非生产配置
  }
  if (import.meta.env.MODE !== 'production') {
    return (import.meta.env.VITE_WX_APPID ?? '').trim()
  }
  return ''
}

/**
 * 调起微信小程序静默登录并获取临时凭证 jsCode；H5 端抛出明确不支持错误。
 */
export function loginByWechat(): Promise<string> {
  if (!isWechatMiniProgram()) {
    return Promise.reject(new Error('当前平台不支持微信登录'))
  }
  return new Promise((resolve, reject) => {
    uni.login({
      provider: 'weixin',
      success: (res) => {
        const code = res?.code?.trim()
        if (!code) {
          reject(new Error('未获取到微信登录凭证'))
          return
        }
        resolve(code)
      },
      fail: (err) => {
        reject(new Error(err?.errMsg || '微信登录调用失败'))
      },
    })
  })
}

/**
 * 解析后端下发的微信 JSAPI 支付签名参数并调起原生收银台。
 */
export function requestWechatPay(jsapiParamsJson: string): Promise<void> {
  if (!isWechatMiniProgram()) {
    return Promise.reject(new Error('当前平台不支持微信原生支付'))
  }
  let params: Record<string, string>
  try {
    const parsed = JSON.parse(jsapiParamsJson) as unknown
    if (!parsed || typeof parsed !== 'object') {
      return Promise.reject(new Error('微信支付参数格式非法'))
    }
    params = parsed as Record<string, string>
  }
  catch {
    return Promise.reject(new Error('微信支付参数解析失败'))
  }

  return new Promise((resolve, reject) => {
    uni.requestPayment({
      provider: 'wxpay',
      orderInfo: '',
      timeStamp: params.timeStamp ?? '',
      nonceStr: params.nonceStr ?? '',
      package: params.package ?? '',
      signType: (params.signType as 'MD5' | 'HMAC-SHA256' | 'RSA' | undefined) ?? 'RSA',
      paySign: params.paySign ?? '',
      success: () => resolve(),
      fail: (err) => {
        reject(new Error(err?.errMsg || '微信支付已取消或失败'))
      },
    })
  })
}

/**
 * 调起微信原生收货地址选择器；H5 端或用户取消时返回 null。
 */
export function chooseWechatAddress(): Promise<WechatAddressResult | null> {
  if (!isWechatMiniProgram()) {
    return Promise.resolve(null)
  }
  return new Promise((resolve) => {
    uni.chooseAddress({
      success: (res) => {
        resolve({
          receiverName: res.userName ?? '',
          receiverPhone: res.telNumber ?? '',
          provinceName: res.provinceName ?? '',
          cityName: res.cityName ?? '',
          districtName: res.countyName ?? '',
          detailAddress: res.detailInfo ?? '',
        })
      },
      fail: () => {
        resolve(null)
      },
    })
  })
}
