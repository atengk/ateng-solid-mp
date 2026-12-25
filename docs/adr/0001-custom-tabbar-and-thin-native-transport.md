# ADR-0001: 自定义双态底栏、原生极薄传输层与单活会话切店清态决策

- **状态**：`Accepted`
- **日期**：`2026-12-25`
- **作者**：`Ateng`
- **关联模块**：`ateng-solid-mp`（跨端架构背景见根仓 `ADR-0013`）

---

## 1. 背景与决策驱动

`ateng-solid-mp` 面向微信小程序（一等公民）与 H5（本地预览与下游自动化验收载体）构建 C 端消费端。工程从上游 `skiyee/unibest`（MIT）Detach 裁剪并接入 `@wot-ui/ui`（Wot UI v2）时，有三项牵动全站页面栈、传输层、状态管理与下游 `EXT:MALL` 裁剪边界的决策一旦落地便极难逆转，且缺乏上下文时容易被误解为“过度自研”或“遗漏能力”：

1. **同一套小程序壳需动态承载“商城闭环态（4 Tab）”与“纯会员壳态（2 Tab）”**，并支持实时购物车徽标与单裁商城无残留退化；
2. **上游 `unibest` 默认捆绑 `alova`、`z-paging` 与 `vue-i18n`**，但在需要精细掌控 `satoken-app` / `X-Tenant-Id` / `X-Mp-App-Id`、错误码分层兜底（`401` / `127002` / `101005` / `128001`）与无 DOM 离线单测时引入了额外的黑盒适配层与主包体积开销；
3. **平台聚合态与 H5 场景支持在多个门店（租户）之间切换**，若在前端缓存多套门店令牌槽位与跨店购物车，极易引发会话串号、旧店订单闪现与状态清理遗漏。

---

## 2. 核心决策

### 2.1 自定义双态底栏（`tabBar.custom: true` + `wd-tabbar` + `@uni-ku/root`）

- 在 `pages.config.ts` 中启用 `tabBar.custom: true` 并保留完整 Tab 页面声明，维持微信与 H5 原生 `uni.switchTab` 页面栈与页面缓存语义；
- 通过 `@uni-ku/root` 在 `src/App.ku.vue` 全局根节点统一挂载 `<SolidTabbar />`、`<wd-toast />`、`<wd-dialog />` 与全屏兜底组件 `<BootFallbackView />`（规避微信小程序 `App.vue` 无法承载全局浮层组件的平台限制）；
- `src/tabbar/SolidTabbar.vue` 依据 `tenantStore.mallEnabled` 动态计算可见 Tab 项：开启商城时渲染 4 栏（首页、分类、购物车[实时徽标 `cartStore.badgeCount`]、我的），关闭商城时自动收敛为 2 栏（首页、我的），并在 `src/tabbar/config.ts` 与 `pages.config.ts` 预埋 `// === EXT:MALL:START/END ===` 裁剪围栏，保障下游脱壳引擎单裁商城时零残留退化。

### 2.2 原生极薄传输层与原生刷新加载（剔除 `alova` 与 `z-paging`）

- 剔除 `alova`、`@alova/adapter-uniapp`、`@alova/shared`、`z-paging`、`vue-i18n` 与 `openapi-ts-request`；
- 基于原生 `uni.request` 与 `uni.uploadFile` 实现极薄传输层 `src/api/request.ts`：
  - 统一注入裸 `satoken-app`（禁 `Bearer ` 前缀）、`X-Tenant-Id`、微信小程序 `X-Mp-App-Id` 与 `X-Trace-Id`；
  - 统一收口 `resolveApiUrl` / `resolveMediaUrl`（H5 保持相对路径走同源 Vite 代理，微信小程序端拼接 `VITE_API_BASE_URL`）；
  - 通过运行时钩子（`registerTenantRuntimeHooks` / `registerAuthRuntimeHooks`）与 `src/stores/session-hooks.ts` 解耦 Store 与传输层，确保 `api` ↔ `stores` ↔ `auth/cart` 为无环 DAG；
  - 统一通过单飞锁执行 `401` / `127002` 清态回跳、`101005` 切全屏兜底视图（禁循环跳登录）、`127005`/`127006`/`127008`/`127023` 启动致命兜底与 `128001` 重拉 `boot-config` 动态降级；
- 分页列表统一复用 UniApp 原生 `onPullDownRefresh` 与 `onReachBottom` 生命周期，减少主包体积并让离线单测仅需替身全局 `uni` 边界即可覆盖全部传输与状态流转逻辑。

### 2.3 单活会话 + 切店清态（`tenantStore.switchStore`）

- 消费端同一时刻仅持有当前门店（`effectiveTenantId`）的一份 `satoken-app` 登录会话，不在前端维护多租户多 Token 并发槽位；
- 扫码或深链携带新 `tenantId` 进入时，若与当前已登录会话租户不一致，先静默清理旧会话与购物车缓存，再以新 `tenantId` 拉取 `GET /app/auth/boot-config`；
- 主动切店（`switchStore(targetTenantId, { confirmWhenLoggedIn: true })`）且当前处于登录态时，先弹窗二次确认，确认后尽力调用 `POST /app/auth/logout`（远端失败不阻断本地清理），随后清空 `authStore` 与 `cartStore`、更新 `effectiveTenantId`、重新执行 `bootstrap()` 并返回首页 `/pages/home/index`。

---

## 3. 备选方案与权衡

| 备选方案 | 放弃原因 |
| :--- | :--- |
| **使用微信小程序原生 `tabBar`** | 不支持按 `mallEnabled` 在运行期动态收敛 4/2 栏，难以与 `EXT:MALL` 裁剪边界保持一致，且视觉定制与 Cobalt 主题令牌不统一 |
| **保留 `unibest` 默认 `alova` + `z-paging`** | 黑盒拦截与错误码单飞清理流程耦合复杂，增加主包体积与离线测试替身成本；本仓接口仅 40 项且均遵循统一 `Result<T>` 信封，极薄原生封装更透明可控 |
| **前端缓存多门店并发 Token 槽位** | 与 C 端单店消费心智不符，显著增加切店时购物车徽标、在途请求与回跳目标的串号风险，也违背后端已登录会话锁定单租户的安全不变量 |

---

## 4. 影响与约束

- **正面收益**：主包体积大幅低于微信小程序 `2 MiB` 硬上限（当前构建产物约 `447.3 KiB`），全站模块依赖为无环 DAG，`EXT:MALL` 可干净单裁；所有传输、租户与认证边界均可通过极轻量的全局 `uni` 离线替身进行单元测试。
- **维护约束**：
  - 业务页面与 Store 严禁绕过 `src/api/request.ts` 直调 `uni.request` / `uni.uploadFile`；
  - 业务页面与 Store 严禁散落 `#ifdef MP-WEIXIN` / `#ifdef H5`，双端差异统一收敛在 `src/utils/platform.ts`；
  - 新增 TabBar 页面或修改底栏配置时，须同步维护 `pages.config.ts`、`src/tabbar/config.ts`、`scripts/ensure-base-files.mjs` 与 `EXT:MALL` 围栏。
