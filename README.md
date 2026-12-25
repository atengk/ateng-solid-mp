# ateng-solid-mp

`ateng-solid` 官方 C 端移动端小程序与 H5 消费端（当前处于工程骨架初始化阶段，业务页面与契约按工单推进落地）。

- **目标平台**：微信小程序（一等公民）+ H5（本地预览与下游 E2E 载体，`hash` 路由）
- **核心技术栈**：UniApp（Vue 3 + TypeScript Strict + Vite）+ `@wot-ui/ui`（Wot UI v2）+ `UnoCSS` + `Pinia`
- **默认端口**：H5 开发与预览端口 `28002`（`/app` 与 `/storage/local/download` 同源代理至 `http://127.0.0.1:28100`）
- **许可协议**：Apache License 2.0（上游 `skiyee/unibest` 与 `@wot-ui/ui` MIT 归属详见 [`NOTICE`](./NOTICE)）

## 快速启动

```bash
pnpm install
pnpm dev            # 启动 H5 开发预览（http://localhost:28002）
pnpm dev:mp-weixin  # 监听编译微信小程序产物（dist/dev/mp-weixin）
```

## 质量门禁与构建

```bash
pnpm typecheck
pnpm lint
pnpm test
pnpm build:h5
pnpm build:mp-weixin
pnpm check:size     # 校验主包（剔除分包后）严格 < 1.8MB
```

## 文档导航

- [`AGENTS.md`](./AGENTS.md) · [`CONTEXT.md`](./CONTEXT.md) · [`llms.txt`](./llms.txt) · [`CONTRIBUTING.md`](./CONTRIBUTING.md) · [`SECURITY.md`](./SECURITY.md)
