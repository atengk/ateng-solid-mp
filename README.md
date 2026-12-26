# ateng-solid-mp 移动端小程序与 H5 消费端

> `ateng-solid` 官方 C 端移动端消费端工程（Polyrepo 独立子仓），仅面向 **微信小程序（一等公民）** 与 **H5（本地预览与下游 E2E 载体，`hash` 路由）**，独占消费后端 `/app/**`（`satoken-app` + 无感 `X-Tenant-Id`）契约；依据根仓 `ADR-0013` 显式豁免 `ateng-ui` / `yalc` 门禁，严禁引入 `@atengk/*` 或 `APP-PLUS`。依赖精确版本真源见 [`package.json`](./package.json)。

- **快速索引**：[部署与上线指南](./docs/deployment.md) · [AI 索引 llms.txt](./llms.txt) · [工程规范 AGENTS.md](./AGENTS.md) · [领域词汇表 CONTEXT.md](./CONTEXT.md) · [子仓 ADR-0001](./docs/adr/0001-custom-tabbar-and-thin-native-transport.md) · [Specs 索引](./docs/specs/README.md)
- **开源许可**：[LICENSE](./LICENSE)（Apache-2.0） · [NOTICE](./NOTICE)（保留 `skiyee/unibest` 与 `@wot-ui/ui` 上游 MIT 声明）
- **当前验证水位**：全站 19 页、40 项 `/app/**` 强类型手写契约与五步质量门禁（`typecheck` / `lint` / **10 组离线 Vitest 单测** / `build:h5` / `build:mp-weixin` / `check:size`，主包 `< 1.8 MiB`）均已完成工程收口；`Spec 11D` 单体 / Cloud 双态 H5 手机视口（`390×844`）全端协同自动化 E2E 套件（`--suite ext-member` / `ext-mall` / `mp`）与脚手架脱壳 `v1.3`（`single-mp` 与单裁 `mall`）均已落地收口（全量实跑验收按需触发）；微信开发者工具真机扫码与真实微信 `JSAPI` 支付请按根仓 `atengk/ateng-solid` 的 `docs/specs/phase3-spec11d-e2e-and-customize.md` 第 6 章人工签收清单执行。

---

## 界面预览

> 移动端基于 `390×844` 手机视口 H5 实拍（与微信小程序共用页面与组件），配套后台治理端基于 `1440×900` 桌面视口在自研版（`ateng-solid-admin-web`）与 VBen 生态版（`ateng-solid-admin-web-vben`）双轨实拍。

### 移动端消费端（`390×844` H5 实拍）

| 商城首页（门店切换 · 轮播 · 推荐） | 商品详情（结构化图文零 HTML） | SKU 规格矩阵（实时库存与缺货置灰） | 购物车（勾选汇总与去结算） |
| :---: | :---: | :---: | :---: |
| ![商城首页](./docs/assets/screenshots/mp-home.webp) | ![商品详情](./docs/assets/screenshots/mp-product-detail.webp) | ![SKU 规格矩阵](./docs/assets/screenshots/mp-product-sku.webp) | ![购物车](./docs/assets/screenshots/mp-cart.webp) |

<details>
<summary>展开查看其余 8 张移动端分类、登录、交易、售后与个人中心截图</summary>

| 商品分类（两级联动树） | 确认订单（地址快照与防跳价） | 倒计时收银台（H5 沙箱模拟支付） | 我的订单（5 状态 Tab 与倒计时） |
| :---: | :---: | :---: | :---: |
| ![商品分类](./docs/assets/screenshots/mp-category.webp) | ![确认订单](./docs/assets/screenshots/mp-order-confirm.webp) | ![倒计时收银台](./docs/assets/screenshots/mp-order-pay.webp) | ![我的订单](./docs/assets/screenshots/mp-order-list.webp) |
| **整单售后详情（审核与退货物流）** | **我的中心（会员卡与订单入口）** | **会员资料（头像与脱敏绑号）** | **会员登录（短信与非生产演示登录）** |
| ![整单售后详情](./docs/assets/screenshots/mp-after-sale-detail.webp) | ![我的中心](./docs/assets/screenshots/mp-mine.webp) | ![会员资料](./docs/assets/screenshots/mp-profile.webp) | ![会员登录](./docs/assets/screenshots/mp-login.webp) |

</details>

### 配套后台治理端（`1440×900` 桌面实拍 · 双管理端协同）

| 自研管理端 · 商品管理 (`ateng-solid-admin-web`) | VBen 生态端 · 商品管理 (`ateng-solid-admin-web-vben`) |
| :---: | :---: |
| ![自研管理端商品管理](./docs/assets/screenshots/admin-mall-products.webp) | ![VBen 生态端商品管理](./docs/assets/screenshots/vben-mall-products.webp) |

<details>
<summary>展开查看自研管理端（ateng-solid-admin-web）其余 6 张会员与商城管理截图</summary>

| 会员管理（脱敏列表与强退离线） | 终端应用配置（多端 AppID 与掩码密钥） |
| :---: | :---: |
| ![自研管理端会员管理](./docs/assets/screenshots/admin-member-users.webp) | ![自研管理端终端应用配置](./docs/assets/screenshots/admin-member-clients.webp) |
| **首页配置（轮播与站内白名单跳转）** | **商品分类（两级树形分类管理）** |
| ![自研管理端首页配置](./docs/assets/screenshots/admin-mall-banners.webp) | ![自研管理端商品分类](./docs/assets/screenshots/admin-mall-categories.webp) |
| **订单管理（加密手机号检索与履约发货）** | **售后退款（整单审核与退货退款）** |
| ![自研管理端订单管理](./docs/assets/screenshots/admin-mall-orders.webp) | ![自研管理端售后退款](./docs/assets/screenshots/admin-mall-after-sales.webp) |

</details>

<details>
<summary>展开查看 VBen 生态端（ateng-solid-admin-web-vben）其余 6 张会员与商城管理截图</summary>

| 会员管理（脱敏列表与强退离线） | 终端应用配置（多端 AppID 与掩码密钥） |
| :---: | :---: |
| ![VBen 生态端会员管理](./docs/assets/screenshots/vben-member-users.webp) | ![VBen 生态端终端应用配置](./docs/assets/screenshots/vben-member-clients.webp) |
| **首页配置（轮播与站内白名单跳转）** | **商品分类（两级树形分类管理）** |
| ![VBen 生态端首页配置](./docs/assets/screenshots/vben-mall-banners.webp) | ![VBen 生态端商品分类](./docs/assets/screenshots/vben-mall-categories.webp) |
| **订单管理（加密手机号检索与履约发货）** | **售后退款（整单审核与退货退款）** |
| ![VBen 生态端订单管理](./docs/assets/screenshots/vben-mall-orders.webp) | ![VBen 生态端售后退款](./docs/assets/screenshots/vben-mall-after-sales.webp) |

</details>

---

## 0. 对外契约与能力全景速查矩阵

### 0.1 全站 19 页路由矩阵

| 所属包 | 页面路径 | 鉴权 | `EXT:MALL` 裁剪 | 核心职责与关联 API | 锚定单测文件 |
| :--- | :--- | :---: | :---: | :--- | :--- |
| 主包 | `pages/home/index` | 游客 | 围栏降级 | 门店切换胶囊、轮播/分类/推荐（`mallEnabled=false` 纯会员门户，零请求商城 API）；`getMallHome` | `tenant.spec.ts` / `tabbar.spec.ts` |
| 主包 | `pages/category/index` | 游客 | 整体可删 | 两级联动商品分类树浏览；`getMallCategoryTree` | `tabbar.spec.ts` |
| 主包 | `pages/cart/index` | 登录引导 | 整体可删 | 有效/失效商品分组、勾选汇总与去结算；`getMallCart` / `updateMallCartItems` / `deleteMallCartItems` | `cart.spec.ts` |
| 主包 | `pages/mine/index` | 游客 | 局部围栏 | 会员卡片、商城态订单与售后入口、功能导航与退出；`fetchProfile` / `logout` | `auth.spec.ts` |
| 主包 | `pages/auth/login` | 公开 | 保留 | 四态登录（协议勾选 + 微信一键/静默 + 短信 + 非生产 H5 Mock）与回跳；`loginByWechatMp` / `sendSmsCode` / `loginBySms` / `loginByMock` | `auth.spec.ts` |
| `pages-member` | `pages-member/profile/index` | 登录 | 保留 | 头像直传（`<= 2MB`）、昵称性别保存、微信/短信绑号（`127003` 提示）；`uploadMemberAvatar` / `updateMemberProfile` / `bindWechatPhone` / `bindSmsPhone` | `auth.spec.ts` |
| `pages-member` | `pages-member/tenant-switch/index` | 公开 | 保留 | 门店搜索与单活会话切店二次确认；`listPublicTenants` / `switchStore` | `tenant.spec.ts` |
| `pages-member` | `pages-member/about/index` | 公开 | 保留 | 用户协议、隐私政策与品牌信息展示 | `brand.spec.ts` |
| `pages-mall` | `pages-mall/product/list` | 游客 | 整体可删 | 关键字搜索、分类筛选、4 态排序与原生分页；`pageMallProducts` | `money-and-time.spec.ts` |
| `pages-mall` | `pages-mall/product/detail` | 游客 | 整体可删 | 轮播图、纯结构化详情块（零 HTML）、实时 SKU 矩阵弹层与加购/直购；`getMallProductDetail` / `listMallProductSkus` / `addMallCartItem` | `sku-selector.spec.ts` |
| `pages-mall` | `pages-mall/address/list` | 登录 | 整体可删 | 收货地址列表、设默认、编辑、删除与 `?select=1` 结算回传；`listMallAddresses` / `setDefaultMallAddress` / `deleteMallAddress` | `checkout-and-pay.spec.ts` |
| `pages-mall` | `pages-mall/address/edit` | 登录 | 整体可删 | 新增/编辑地址（分包三级 `wd-cascader` + 小程序微信一键导入）；`createMallAddress` / `updateMallAddress` | `checkout-and-pay.spec.ts` |
| `pages-mall` | `pages-mall/order/confirm` | 登录 | 整体可删 | 结算确认、并发地址、`expectedPayAmount` 防跳价与 `clientOrderToken` 防重；`previewMallOrder` / `createMallOrder` | `checkout-and-pay.spec.ts` |
| `pages-mall` | `pages-mall/order/pay-result` | 登录 | 整体可删 | 倒计时收银台（微信 `JSAPI` 6×1.5s 轮询 / H5 Mock 沙箱）与结果页；`getMallOrderDetail` / `initiateMallOrderPay` / `confirmMallOrderMockPay` | `checkout-and-pay.spec.ts` |
| `pages-mall` | `pages-mall/order/list` | 登录 | 整体可删 | 5 状态 Tab、待付实时倒计时、取消/去支付/复制物流/收货/售后联动；`pageMallOrders` / `cancelMallOrder` / `confirmMallOrderReceive` | `fulfillment-and-after-sale.spec.ts` |
| `pages-mall` | `pages-mall/order/detail` | 登录 | 整体可删 | 不可变商品与地址快照、物流复制与正交售后入口切换；`getMallOrderDetail` / `cancelMallOrder` / `confirmMallOrderReceive` | `fulfillment-and-after-sale.spec.ts` |
| `pages-mall` | `pages-mall/after-sale/list` | 登录 | 整体可删 | 按单值售后状态筛选与分页列表；`pageMallAfterSales` | `fulfillment-and-after-sale.spec.ts` |
| `pages-mall` | `pages-mall/after-sale/apply` | 登录 | 整体可删 | 按订单主态自动锁定仅退款或退货退款，最多 6 张 `<= 5MB` 私有凭证仅提交 `evidenceKeys`；`uploadMallAfterSaleEvidence` / `applyMallAfterSale` | `fulfillment-and-after-sale.spec.ts` |
| `pages-mall` | `pages-mall/after-sale/detail` | 登录 | 整体可删 | 2h 预签名大图预览、审核意见、退货说明、失败原因、退货物流回填更新与撤销；`getMallAfterSaleDetail` / `submitMallAfterSaleReturnLogistics` / `cancelMallAfterSale` | `fulfillment-and-after-sale.spec.ts` |

### 0.2 核心模块、Store 与离线测试矩阵（10 组）

| 层次 | 模块文件 | 核心职责 | 对应离线测试 (`__tests__/`) |
| :--- | :--- | :--- | :--- |
| 品牌令牌 | `src/config/brand.ts` · `src/components/SolidBrandMark.vue` | 唯一品牌名、7 处收口的 Cobalt/朱红视觉令牌（`var(--solid-mp-primary)`）、`WOT_THEME_VARS`、存储键前缀、`BrandMarkMode`（`default` / `monogram` / `custom`）三态无图降级与 `resolveBrandMonogram` | `brand.spec.ts`（基于 `BRAND_CONFIG` 动态断言） |
| 平台薄层 | `src/utils/platform.ts` | 全仓唯一 `#ifdef MP-WEIXIN` / `#ifdef H5` 条件编译边界 | `request.spec.ts` / `checkout-and-pay.spec.ts` |
| 传输层 | `src/api/request.ts` · `src/api/types.ts` | 原生 `uni.request`/`uploadFile`、`Result<T>` 解包、双端 URL 解析与错码单飞兜底 | `request.spec.ts` |
| 场景与格式 | `src/utils/scene.ts` · `src/utils/format.ts` · `src/utils/sku.ts` | `scene` 短键（`t`/`p`/`c`）解码、ES6 定点字符串金额格式化、倒计时、SKU 矩阵 | `tenant.spec.ts` / `money-and-time.spec.ts` / `sku-selector.spec.ts` |
| 核心 Store | `src/stores/{pinia,tenant,auth,cart,session-hooks}.ts` | 纯净 `createUniPinia` 工厂、启动引导与切店清态、单活会话与防嵌套回跳、受双门控的购物车同步与解耦钩子 | `tenant.spec.ts` / `auth.spec.ts` / `cart.spec.ts` |
| 全局壳与底栏 | `src/App.ku.vue` · `src/tabbar/{config.ts,SolidTabbar.vue}` · `src/components/BootFallbackView.vue` | 全局浮层、异常兜底与 4/2 Tab 动态自定义底栏（行业中立，单裁商城后完整保留） | `tabbar.spec.ts` |
| 分包交易编排 | `src/pages-mall/data/{pca-regions,checkout-session,checkout-flow,fulfillment-flow}.ts` | 三级区划、选址回传、防跳价/防重下单、收银轮询、履约权限与凭证校验（仅随 `pages-mall` 分包加载） | `checkout-and-pay.spec.ts` / `fulfillment-and-after-sale.spec.ts` |

### 0.3 全量 40 项 `/app/**` 强类型手写契约速查

| 契约文件 | 域 | 数量 | 端点清单 |
| :--- | :--- | :---: | :--- |
| `src/api/member.ts` | 认证与门店引导 | 7 | `GET /app/auth/boot-config`、`GET /app/auth/tenants`、`POST /app/auth/wx-mp/login`、`POST /app/auth/sms/send`、`POST /app/auth/sms/login`、`POST /app/auth/mock/login`、`POST /app/auth/logout` |
| `src/api/member.ts` | 会员个人中心 | 5 | `GET /app/member/profile`、`PUT /app/member/profile`、`POST /app/member/avatar`、`POST /app/member/bind-wx-phone`、`POST /app/member/bind-phone` |
| `src/api/mall.ts` | 公开只读浏览 | 5 | `GET /app/mall/public/home`、`GET /app/mall/public/categories/tree`、`GET /app/mall/public/products/page`、`GET /app/mall/public/products/{id}`、`GET /app/mall/public/products/{id}/skus` |
| `src/api/mall.ts` | 购物车 | 4 | `GET /app/mall/cart`、`POST /app/mall/cart/items`、`PUT /app/mall/cart/items`、`DELETE /app/mall/cart/items` |
| `src/api/mall.ts` | 收货地址 | 5 | `GET /app/mall/addresses`、`POST /app/mall/addresses`、`PUT /app/mall/addresses/{id}`、`PUT /app/mall/addresses/{id}/default`、`DELETE /app/mall/addresses/{id}` |
| `src/api/mall.ts` | 订单与双态支付 | 8 | `POST /app/mall/orders/preview`、`POST /app/mall/orders`、`GET /app/mall/orders/page`、`GET /app/mall/orders/{orderNo}`、`POST /app/mall/orders/{orderNo}/cancel`、`POST /app/mall/orders/{orderNo}/confirm-receive`、`POST /app/mall/orders/{orderNo}/pay`、`POST /app/mall/orders/{orderNo}/mock-pay` |
| `src/api/mall.ts` | 整单售后与私有凭证 | 6 | `POST /app/mall/after-sales/evidence/upload`、`POST /app/mall/after-sales`、`GET /app/mall/after-sales/page`、`GET /app/mall/after-sales/{afterSaleNo}`、`POST /app/mall/after-sales/{afterSaleNo}/return-logistics`、`POST /app/mall/after-sales/{afterSaleNo}/cancel` |

---

## 1. 模块定位、目录结构与快速启动

### 1.1 目录结构

```text
ateng-solid-mp/
├── .github/                      # 五步门禁 CI 与协作模板
├── .githooks/                    # commit-msg / pre-commit / pre-push（禁 @atengk/* 与脏本地依赖路径）
├── docs/
│   ├── adr/                      # 0001 自定义双态底栏、原生极薄传输层与单活会话切店清态
│   ├── agents/                   # 4 份根仓单向同步规约 + issue-tracker / domain / triage-labels
│   └── specs/                    # 子仓文档真源索引
├── scripts/                      # commit.sh / release.sh / ensure-base-files.mjs / check-mp-size.mjs / customize.sh + customize/（根仓单向同步的单仓白标定制工具）
├── src/
│   ├── api/                      # types.ts / request.ts / member.ts (12) / mall.ts (28)
│   ├── components/               # BootFallbackView / EmptyState / SolidBrandMark（支持 default/monogram/custom 三态无图降级）
│   ├── config/                   # brand.ts（唯一品牌、Cobalt 色彩令牌与 resolveBrandMonogram）
│   ├── pages/                    # 【主包 5 页】home / category / cart / mine / auth/login
│   ├── pages-member/             # 【分包 3 页】profile / tenant-switch / about
│   ├── pages-mall/               # 【分包 11 页】data/* + product / address / order / after-sale
│   ├── stores/                   # pinia / tenant / auth / cart / session-hooks
│   ├── styles/                   # main.scss（Wot UI CSS 变量映射、安全区与 tabular-nums）
│   ├── tabbar/                   # config.ts / SolidTabbar.vue
│   ├── utils/                    # platform.ts / format.ts / scene.ts / sku.ts
│   ├── App.ku.vue                # @uni-ku/root 全局根包装壳
│   ├── App.vue                   # 全局启动引导与 scene 解析
│   └── main.ts                   # Vue 3 + Pinia 持久化入口
└── __tests__/                    # 10 组离线 Vitest 单测（已拆分 tabbar.spec.ts / cart.spec.ts，brand.spec.ts 动态断言）+ setup/uni-mock.ts
```

### 1.2 本地启动与五步质量门禁

环境要求：Node.js 22+、pnpm 11+。

```bash
pnpm install

# 本地开发与预览（H5 默认端口 28002，代理 /app 与 /storage/local/download 至 127.0.0.1:28100）
pnpm dev              # 启动 H5 开发服务
pnpm dev:mp-weixin    # 监听编译微信小程序产物至 dist/dev/mp-weixin
pnpm preview          # 预览 dist/build/h5 生产构建产物

# 五步质量门禁与主包体积守卫（主包剔除 pages-member/ 与 pages-mall/ 后严格 < 1.8 MiB）
pnpm typecheck && pnpm lint && pnpm test && pnpm build:h5 && pnpm build:mp-weixin && pnpm check:size
```

> 生产上线、后端/微信公众平台配置、提审发布与可选 H5 Nginx 托管说明详见独立文档：[部署与上线指南](./docs/deployment.md)。

---

## 2. 核心架构与流转状态机

```mermaid
flowchart TD
    REQ["页面 / Store 调用 request() 或 uploadFile()"] --> HEAD["注入裸 satoken-app / X-Tenant-Id / X-Mp-App-Id / X-Trace-Id"]
    HEAD --> URL["resolveApiUrl(): H5 保持相对路径 / 微信拼 VITE_API_BASE_URL"]
    URL --> RES{"HTTP 与 Result.code 校验"}
    RES -->|"200 且 code=200"| OK["解包返回 data"]
    RES -->|"401 或 127002"| AUTH["单飞清会话+购物车 -> 记录回跳 -> 跳登录页"]
    RES -->|"101005"| TENANT["单飞清会话+购物车 -> 全屏门店暂不可用兜底视图"]
    RES -->|"127005/127006/127008/127023"| BOOT["全屏服务暂不可用兜底视图（禁无限重跳）"]
    RES -->|"128001"| MALL_OFF["重拉 boot-config -> 动态降级为 2 Tab 纯会员态"]
    RES -->|"其余业务错"| ERR["抛出 AppApiError（保留 traceId）"]
```

- **无环 DAG 依赖方向**：`src/api/request.ts` 通过 `registerTenantRuntimeHooks` / `registerAuthRuntimeHooks` 解耦 Store；`src/stores/session-hooks.ts` 桥接 `auth` 与 `cart`；`src/pages-mall/data/*` 仅被 `pages-mall` 分包引用，严禁主包反向引用。

---

## 3. 会员认证、无感门店上下文与双态底栏

### 3.1 启动引导与单活切店清态

- **配置（`.env.development` / `.env.example`）**：

```env
VITE_PORT=28002
VITE_PROXY_TARGET=http://127.0.0.1:28100
VITE_API_BASE_URL=http://127.0.0.1:28100
VITE_WX_APPID=
VITE_APP_TITLE=Ateng Solid 精品商城
```

- **核心调用**：`App.vue` 统一经 `parseEntrySceneAndQuery` 解析微信小程序 `scene` 短键（`t` = `tenantId`、`p` = `spuId`、`c` = `categoryId`）与 H5 查询串，调用 `tenantStore.bootstrap(...)` 拉取 `GET /app/auth/boot-config`；主动切店调用 `tenantStore.switchStore(targetTenantId, { confirmWhenLoggedIn: true })`。
- **边界防御**：
  - 全程隐藏管理后台式的租户编码输入框，仅当 `tenantEnabled && clientMode !== 'STANDALONE' && publicTenantListEnabled` 时开放门店选择器；
  - 已登录主动切店或跨店扫码先退出并清空 `authStore` 与 `cartStore`，防止跨门店串号与旧购物车闪现；
  - `101005`（租户停用/过期）切换全屏 `BootFallbackView`（门店暂不可用），严禁跳登录死循环。

### 3.2 四态登录、防嵌套回跳与资料维护

- **配置**：`vite.config.ts` 的 `server.proxy` 与 `preview.proxy` 对称代理 `/app` 与 `/storage/local/download`；指向本机回环地址时保留原始 `Host` 头以避免本地联调触发 CORS `403`。
- **核心调用**：`authStore.ensureLogin({ path, isTabBar })` 拦截游客并跳转 `/pages/auth/login`；登录成功调用 `authStore.applyLoginResult(vo)` 写入裸 `satoken-app`（无 `Bearer ` 前缀），拉取 `GET /app/member/profile`（`mallEnabled=true` 时并发拉取购物车）并按 `isTabBar` 分流 `switchTab` / `redirectTo`。
- **边界防御**：
  - 回跳路径自动过滤 `/pages/auth/login` 防止嵌套死循环；
  - 头像上传（`POST /app/member/avatar`，`<= 2MB`）后端事务内已落库，前端仅局部刷新 `avatarUrl`，不重复调 `PUT /app/member/profile`；
  - 绑定手机号遇 `127003` 时明确提示“该手机号已被当前门店其他会员绑定，无法合并”。

---

## 4. 精简示范商城、双态收银与整单售后闭环

### 4.1 公开浏览、结构化详情与 SKU 矩阵

- **配置**：`pages-mall` 作为独立分包配置在 `vite.config.ts` `UniPages.subPackages` 中；`pages-mall/data/pca-regions.ts` 与 `fulfillment-flow.ts` 仅随分包加载。
- **核心调用**：详情页通过 `getMallProductDetail(id)` 渲染纯结构化 `detailBlocks`（`TEXT` 使用普通文本字段 `content`，`IMAGE` 使用 `<image mode="widthFix">`）；弹起规格面板前调 `listMallProductSkus(id)` 刷新实时价格与库存。
- **边界防御**：
  - 全仓严禁使用 `v-html` 或 `rich-text` 渲染商品详情；
  - `CommonStatusEnum` 严格对齐后端：`0 = NORMAL`（正常启用）、`1 = DISABLED`（停用）；购物车 `selected` 与地址 `isDefault` 为 `0 | 1` 整数；
  - `vite.config.ts` 目标为 `es6`，`formatMoney` 使用纯十进制字符串进位实现，严禁 `BigInt` 字面量。

### 4.2 防跳价防重结算与双态收银

- **配置**：支付能力位完全由后端 `preview` / `order` 响应中的 `payAvailable` 与 `mockPayEnabled` 驱动，前端零硬编码商户参数。
- **核心调用**：结算页初始化生成 `clientOrderToken` 并透传 `expectedPayAmount: preview.payAmount` 提交 `createMallOrder`；微信小程序调 `executeWechatJsapiPayAndPoll`（`channel: 'WECHAT_PAY'`、`tradeScene: 'JSAPI'`，支付后轮询详情最多 **6 次、间隔 `1.5s`**）；H5 非生产直调 `executeMockSandboxPay`（`POST /app/mall/orders/{orderNo}/mock-pay`）。
- **边界防御**：
  - 遇 `128023`（价格变动）弹窗提示后自动重拉 `preview` 并刷新 `clientOrderToken`；
  - 遇 `128024` 拦截重复提交提示；遇 `128025`（超时关闭）刷新详情收敛至 `CLOSED`；
  - 成单后使用 `uni.redirectTo` 进入收银台，防止回退重复提交。

### 4.3 订单履约与整单售后（私有凭证与退货物流）

- **配置**：私有售后凭证单张上限 `5MB`、最多 `6` 张（常量见 `src/pages-mall/data/fulfillment-flow.ts`）。
- **核心调用**：`uploadEvidenceBatch` 逐张调用 `uploadMallAfterSaleEvidence` 上传；提交售后通过 `extractSubmitEvidenceKeys` 过滤绝对 URL 后调用 `applyMallAfterSale`；详情页仅当 `afterSaleType === 'RETURN_REFUND' && status === 'APPROVED'` 时开放退货物流回填/更新表单，仅当 `APPLIED` 或 `RETURN_REFUND && APPROVED` 时开放二次确认撤销。
- **边界防御**：
  - 订单正交售后状态严格对齐后端 `MallOrderAfterSaleStatus`（`'NONE' | 'IN_PROGRESS' | 'REFUNDED'`）；`SHIPPED && afterSaleStatus === 'IN_PROGRESS'` 时禁止确认收货；
  - 售后类型按订单主态自动锁定：`PENDING_SHIP` ➔ `REFUND_ONLY`、`SHIPPED` / `COMPLETED` ➔ `RETURN_REFUND`；
  - 提交售后严格仅传递相对 `evidenceKeys`，严禁将 2 小时临时预签名 `evidenceUrls` 回传后端；
  - 取消订单、确认收货与撤销售后均强制经过 `uni.showModal` 二次确认。

---

## 5. `EXT:MALL` 裁剪围栏、E2E 锚点与生态红线

- **段级围栏（共 7 处，`// === EXT:MALL:START ===` ~ `// === EXT:MALL:END ===`）**：`vite.config.ts`、`pages.config.ts`、`scripts/ensure-base-files.mjs`、`src/tabbar/config.ts`、`src/App.vue`、`src/pages/home/index.vue`、`src/pages/mine/index.vue`（后两者同时含 HTML 模板围栏；`home/index.vue` 纯会员门户分支为独立 `v-if="!tenantStore.mallEnabled"`，避免裁剪后出现孤立 `v-else`）。
- **整目录 / 整文件与缓存清理范围**：
  - 3 个目录：`src/pages/category/`、`src/pages/cart/`、`src/pages-mall/`；
  - 7 个文件：`src/api/mall.ts`、`src/stores/cart.ts`、`src/utils/sku.ts`、`__tests__/cart.spec.ts`、`__tests__/sku-selector.spec.ts`、`__tests__/checkout-and-pay.spec.ts`、`__tests__/fulfillment-and-after-sale.spec.ts`；
  - 3 份自动生成缓存（防残留旧页面路由）：`src/pages.json`、`src/manifest.json`、`src/types/uni-pages.d.ts`。
- **单仓独立定制与单裁商城**：可直接执行 `bash scripts/customize.sh --mp mp --extensions member --slug <your-slug> --brand "<Brand>" --title "<Title>"`（仅保留纯净 C 端会员壳与 `tabbar.spec.ts` 等 6 组基础单测；如需传入微信 AppID，请使用 `--mp-appid`，工具仅写入本机忽略的 `.env.local`）。
- **ESLint 与工作流隔离**：`eslint.config.mjs` 已忽略 `'scripts/customize/**'`，CI/Release 静态 `@atengk/` 扫描已排除 `--exclude-dir=customize`，不影响业务代码防线。
- **关键 E2E 语义定位锚点（`data-testid`）**：
  - 认证与门店：`auth-tab-sms`、`auth-mock-card`、`auth-mock-submit`、`auth-agreement-checkbox`、`home-store-switch`、`tenant-switch-item-{tenantId}`；
  - 浏览与购物车：`home-product-card-{spuId}`、`product-list-card-{spuId}`、`detail-spec-option-{value}`、`detail-add-cart`、`detail-buy-now`、`cart-checkout-btn`；
  - 交易与售后：`confirm-submit-order`、`pay-mock-confirm`、`order-tab-{key}`、`order-card-{orderNo}`、`order-cancel-btn`、`order-confirm-receive-btn`、`order-apply-after-sale-btn`、`order-view-after-sale-btn`、`after-sale-tab-{key}`、`after-sale-card-{afterSaleNo}`、`after-sale-evidence-upload`、`after-sale-apply-submit`、`after-sale-return-submit`、`after-sale-cancel-btn`。
- **生态与安全红线**：全仓严禁引入 `@atengk/*`、严禁引入 `APP-PLUS` 或非微信/H5 平台包、严禁提交真实微信 AppID 或凭据至版本库。

---

## 6. 环境变量与错误码分层附录

### 6.1 环境变量清单（真源见 `.env.example`）

| 变量名 | 默认值 | 说明 |
| :--- | :--- | :--- |
| `VITE_PORT` | `28002` | H5 开发与预览端口 |
| `VITE_PROXY_TARGET` | `http://127.0.0.1:28100` | H5 同源代理目标（单体 `bootstrap` 或 Cloud `gateway`） |
| `VITE_API_BASE_URL` | `http://127.0.0.1:28100` | 仅微信小程序端请求与媒体直连拼接基址 |
| `VITE_WX_APPID` | 留空占位 | 非生产本地微信开发者工具兜底 AppID（真实值仅写入 `.env.local`） |
| `VITE_APP_TITLE` | `Ateng Solid 精品商城` | H5 页面标题模板默认值 |

### 6.2 错误码分层处置速查（真源见 `src/api/types.ts`）

| 错误码 | 常量名 | 前端统一处置 |
| :---: | :--- | :--- |
| `401` | `UNAUTHORIZED` | 单飞清会话与购物车，记录非登录页回跳并跳转登录页 |
| `101005` | `TENANT_UNAVAILABLE` | 单飞清会话与购物车，切全屏「门店暂不可用」兜底视图（禁循环跳登录） |
| `127002` | `MEMBER_DISABLED` | 同 `401` 单飞清理并跳转登录页，提示账号已停用 |
| `127003` | `PHONE_ALREADY_BOUND` | 绑号页内联/Toast 提示禁止合并 |
| `127005` / `127006` / `127008` / `127023` | `BOOT_FATAL_ERROR_CODES` | 切全屏「服务暂不可用」兜底视图，提供重试与可选切店 |
| `127021` / `127022` | `MOCK_LOGIN_DISABLED` / `PUBLIC_TENANT_LIST_DISABLED` | 抛出 `AppApiError` 由对应页面提示 |
| `128001` | `MALL_EXTENSION_NOT_GRANTED` | 单飞重拉 `boot-config`，动态收敛为 2 Tab 纯会员态 |
| `128023` | `ORDER_PRICE_CHANGED` | 弹窗提示并自动重拉 `orders/preview` 与刷新 `clientOrderToken` |
| `128024` | `ORDER_DUPLICATE_SUBMIT` | 拦截并提示“订单正在处理中，请勿重复提交” |
| `128025` | `ORDER_TIMEOUT_CLOSED` | 提示并刷新订单详情为 `CLOSED` |
| `128026` | `ORDER_HAS_ACTIVE_AFTER_SALE` | 提示订单存在处理中售后，阻止确认收货或重复操作 |
| `128031` / `128032` / `128033` / `128034` | `AFTER_SALE_*` | 抛出 `AppApiError` 由申请/详情页提示重复售后、超期、状态不符或凭证非法 |
