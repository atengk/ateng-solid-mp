/**
 * 全局 uni 运行时边界可编程离线测试替身（仅在传输与运行时边界替身，不 Mock 业务 Store）。
 *
 * @author Ateng
 * @since 2026-12-25
 */

export interface MockRequestCall {
  url: string
  method?: string
  header?: Record<string, string>
  data?: unknown
}

export interface MockUploadCall {
  url: string
  filePath: string
  name?: string
  header?: Record<string, string>
  formData?: Record<string, unknown>
}

export interface MockNavigationCall {
  type: 'switchTab' | 'redirectTo' | 'navigateTo' | 'reLaunch'
  url: string
}

export interface MockResponseSpec {
  statusCode?: number
  data?: unknown
  errMsg?: string
}

/**
 * 供各测试套件直接编程与断言的共享 uni 替身状态。
 */
export interface FakeUniRuntimeState {
  storage: Map<string, unknown>
  requestCalls: MockRequestCall[]
  uploadCalls: MockUploadCall[]
  navigationCalls: MockNavigationCall[]
  toasts: string[]
  modals: Array<{ title?: string, content?: string }>
  clipboardData: string[]
  previewImageCalls: Array<{ urls: string[], current?: string }>
  miniProgramAppId: string
  wechatLoginCode: string
  modalConfirmResult: boolean
  currentPages: Array<{ route: string, options?: Record<string, unknown> }>
  requestHandler: (call: MockRequestCall) => MockResponseSpec | Promise<MockResponseSpec>
  uploadHandler: (call: MockUploadCall) => MockResponseSpec | Promise<MockResponseSpec>
  reset: () => void
}

function createDefaultResponse(): MockResponseSpec {
  return {
    statusCode: 200,
    data: { code: 200, msg: 'ok', data: null, timestamp: Date.now(), success: true },
  }
}

export const fakeUniState: FakeUniRuntimeState = {
  storage: new Map<string, unknown>(),
  requestCalls: [],
  uploadCalls: [],
  navigationCalls: [],
  toasts: [],
  modals: [],
  clipboardData: [],
  previewImageCalls: [],
  miniProgramAppId: '',
  wechatLoginCode: 'mock-js-code',
  modalConfirmResult: true,
  currentPages: [],
  requestHandler: () => createDefaultResponse(),
  uploadHandler: () => createDefaultResponse(),
  reset() {
    this.storage.clear()
    this.requestCalls.length = 0
    this.uploadCalls.length = 0
    this.navigationCalls.length = 0
    this.toasts.length = 0
    this.modals.length = 0
    this.clipboardData.length = 0
    this.previewImageCalls.length = 0
    this.miniProgramAppId = ''
    this.wechatLoginCode = 'mock-js-code'
    this.modalConfirmResult = true
    this.currentPages.length = 0
    this.requestHandler = () => createDefaultResponse()
    this.uploadHandler = () => createDefaultResponse()
  },
}

const mockUni = {
  getStorageSync(key: string) {
    return fakeUniState.storage.get(key)
  },
  setStorageSync(key: string, value: unknown) {
    fakeUniState.storage.set(key, value)
  },
  removeStorageSync(key: string) {
    fakeUniState.storage.delete(key)
  },
  clearStorageSync() {
    fakeUniState.storage.clear()
  },
  request(options: {
    url: string
    method?: string
    header?: Record<string, string>
    data?: unknown
    success?: (res: { statusCode: number, data: unknown }) => void
    fail?: (err: { errMsg: string }) => void
    complete?: () => void
  }) {
    const call: MockRequestCall = {
      url: options.url,
      method: options.method,
      header: options.header,
      data: options.data,
    }
    fakeUniState.requestCalls.push(call)
    Promise.resolve(fakeUniState.requestHandler(call))
      .then((res) => {
        if (res.errMsg) {
          options.fail?.({ errMsg: res.errMsg })
        }
        else {
          options.success?.({ statusCode: res.statusCode ?? 200, data: res.data })
        }
      })
      .catch((error: unknown) => {
        options.fail?.({ errMsg: error instanceof Error ? error.message : String(error) })
      })
      .finally(() => {
        options.complete?.()
      })
  },
  uploadFile(options: {
    url: string
    filePath: string
    name?: string
    header?: Record<string, string>
    formData?: Record<string, unknown>
    success?: (res: { statusCode: number, data: string }) => void
    fail?: (err: { errMsg: string }) => void
    complete?: () => void
  }) {
    const call: MockUploadCall = {
      url: options.url,
      filePath: options.filePath,
      name: options.name,
      header: options.header,
      formData: options.formData,
    }
    fakeUniState.uploadCalls.push(call)
    Promise.resolve(fakeUniState.uploadHandler(call))
      .then((res) => {
        if (res.errMsg) {
          options.fail?.({ errMsg: res.errMsg })
        }
        else {
          const payload = typeof res.data === 'string' ? res.data : JSON.stringify(res.data ?? {})
          options.success?.({ statusCode: res.statusCode ?? 200, data: payload })
        }
      })
      .catch((error: unknown) => {
        options.fail?.({ errMsg: error instanceof Error ? error.message : String(error) })
      })
      .finally(() => {
        options.complete?.()
      })
  },
  switchTab(options: { url: string, success?: () => void }) {
    fakeUniState.navigationCalls.push({ type: 'switchTab', url: options.url })
    options.success?.()
  },
  redirectTo(options: { url: string, success?: () => void }) {
    fakeUniState.navigationCalls.push({ type: 'redirectTo', url: options.url })
    options.success?.()
  },
  navigateTo(options: { url: string, success?: () => void }) {
    fakeUniState.navigationCalls.push({ type: 'navigateTo', url: options.url })
    options.success?.()
  },
  reLaunch(options: { url: string, success?: () => void }) {
    fakeUniState.navigationCalls.push({ type: 'reLaunch', url: options.url })
    options.success?.()
  },
  getAccountInfoSync() {
    return {
      miniProgram: {
        appId: fakeUniState.miniProgramAppId,
      },
    }
  },
  login(options: { success?: (res: { code: string }) => void }) {
    options.success?.({ code: fakeUniState.wechatLoginCode })
  },
  requestPayment(options: { success?: () => void }) {
    options.success?.()
  },
  chooseAddress(options: { fail?: (err: { errMsg: string }) => void }) {
    options.fail?.({ errMsg: 'chooseAddress:fail cancel' })
  },
  showToast(options: { title: string }) {
    fakeUniState.toasts.push(options.title)
  },
  showModal(options: {
    title?: string
    content?: string
    success?: (res: { confirm: boolean, cancel: boolean }) => void
  }) {
    fakeUniState.modals.push({ title: options.title, content: options.content })
    const confirm = fakeUniState.modalConfirmResult
    options.success?.({ confirm, cancel: !confirm })
  },
  chooseImage(options: {
    success?: (res: { tempFilePaths: string[], tempFiles: Array<{ size: number }> }) => void
  }) {
    options.success?.({
      tempFilePaths: ['tmp/mock-avatar.png'],
      tempFiles: [{ size: 1024 }],
    })
  },
  setClipboardData(options: { data: string, success?: () => void }) {
    fakeUniState.clipboardData.push(options.data)
    options.success?.()
  },
  previewImage(options: { urls: string[], current?: string, success?: () => void }) {
    fakeUniState.previewImageCalls.push({ urls: options.urls, current: options.current })
    options.success?.()
  },
  stopPullDownRefresh() {},
  setNavigationBarTitle(_options: { title: string }) {},
}

Object.defineProperty(globalThis, 'uni', {
  value: mockUni,
  writable: true,
  configurable: true,
})

Object.defineProperty(globalThis, 'getCurrentPages', {
  value: () => fakeUniState.currentPages,
  writable: true,
  configurable: true,
})
