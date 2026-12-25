# ateng-solid-mp 移动端小程序工程规范 (AGENTS.md)

`ateng-solid-mp` 是 `ateng-solid` 生态下基于 Node 22+ / pnpm 11+ / UniApp（Vue 3 + TypeScript Strict + Vite）/ `@wot-ui/ui`（Wot UI v2）/ `UnoCSS` / `Pinia` 的官方 C 端移动消费端。依赖版本真源见根目录 [`package.json`](./package.json)。

---

## 1. 生态隔离、目标平台与底座豁免约定

- **前端底座门禁显式豁免**：依据根仓 `ADR-0013`，本仓运行于非 DOM 小程序生态，显式豁免 `ateng-ui` 试金石与 `yalc` 锁版门禁；**严禁引入 `@atengk/*` 依赖**，不得与两套 `admin-web` 抽取私有前端共享包。
- **目标平台严格锁定**：仅面向 **`mp-weixin`（一等公民）+ `h5`（本地预览与下游 E2E 载体，采用 `hash` 路由）**；严禁引入 `APP-PLUS`、支付宝、抖音、百度、QQ、快手、小红书或鸿蒙条件编译与平台包。
- **轻量化依赖纪律**：已裁剪 `alova`、`z-paging`、`vue-i18n`、`openapi-ts-request`、`husky` 与 `changesets`；接口契约统一手写强类型对齐后端 `/app/**`，请求统一走极薄原生传输封装，刷新加载统一走原生生命周期。
- **EXT:MALL 裁剪围栏**：在页面配置、底栏、首页与个人中心的商城衔接处保持 `// === EXT:MALL:START/END ===` 围栏清晰，保障下游脱壳引擎可无残留单裁商城保留纯会员壳。

---

## 2. 协议、状态与视觉硬约束

- **后端 `/app/**` 契约零修改**：请求头注入裸 `satoken-app`（禁 `Bearer `）、`X-Tenant-Id`、微信小程序 `X-Mp-App-Id` 与 `X-Trace-Id`；全部雪花主键与 `tenantId` 声明为 `string`；列表与分页空安全兜底 `[]`。
- **单活会话与分层兜底**：主动切店或跨店扫码均清旧态并重新引导；`401` / `127002` 单飞清态跳登录带回跳，`101005` 切全屏「门店暂不可用」兜底视图严禁循环跳登录。
- **条件编译收敛**：仅在平台适配薄层集中处理 `getMiniProgramAppId`、`loginByWechat`、`requestWechatPay` 与 `chooseWechatAddress`，业务页面与 Store 保持平台无关。
- **品牌与零凭据**：视觉令牌集中收敛于 `src/config/brand.ts`（Cobalt `#1D4ED8`、朱红价格 `#DC2626` + 等宽数字，首期仅浅色模式）；真实微信 AppID 与本地覆写仅存被忽略的 `.env.local`。

---

## 3. 质量门禁与 Git 纪律

- **五步质量门禁与主包体积守卫**：推送前统一执行 `pnpm typecheck && pnpm lint && pnpm test && pnpm build:h5 && pnpm build:mp-weixin && pnpm check:size`（主包剔除 `pages-member/` 与 `pages-mall/` 后严格 `< 1.8MB`）；默认 H5 端口 `28002`，代理 `/app` 与 `/storage/local/download` 至 `http://127.0.0.1:28100`。
- **双分支与提交**：`main` 只读发布、`dev` 日常开发；未获明确指令不提交或推送，暂存显式指定路径（禁 `git add .`/`-A`），遵循 Conventional Commits（`bash scripts/commit.sh`）。

---

## 4. 按需必读文档

| 触发场景 | 文档路径 |
| :--- | :--- |
| 核对 `/app/**` 接口、错误码、多租户与雪花 `string` 契约 | [`docs/agents/contracts.md`](./docs/agents/contracts.md) |
| 拆分页面/Store、编写注释或做 Code Review | [`docs/agents/coding-standards.md`](./docs/agents/coding-standards.md) |
| 完成后沉淀 `README.md` / Specs / `CONTEXT.md` / `llms.txt` | [`docs/agents/documentation-specification.md`](./docs/agents/documentation-specification.md) |
| 索引、术语表与子仓决策 | [`llms.txt`](./llms.txt) · [`CONTEXT.md`](./CONTEXT.md) · [`docs/adr/README.md`](./docs/adr/README.md) · [`docs/specs/README.md`](./docs/specs/README.md) |

## Agent skills

- **Issue tracker**: GitHub Issues（统一收口 `-R atengk/ateng-solid`，`[mp]` 前缀）— [`docs/agents/issue-tracker.md`](./docs/agents/issue-tracker.md)
- **Triage labels**: [`docs/agents/triage-labels.md`](./docs/agents/triage-labels.md)
- **Domain docs**: 单上下文（根 `CONTEXT.md` + `docs/adr/`）— [`docs/agents/domain.md`](./docs/agents/domain.md)
