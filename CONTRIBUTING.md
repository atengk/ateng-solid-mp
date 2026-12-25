# 贡献指南 (Contributing Guide)

感谢你参与 `ateng-solid-mp` 移动端小程序与 H5 工程的研发与贡献！

---

## 1. 分支与开发模型

本仓库统一遵循 **`main`（稳定发布只读）+ `dev`（活跃开发）双分支** 模型：

1. 激活本地 Git Hooks（含 `commit-msg`、`pre-commit` 与 `pre-push`）并基于 `dev` 拉取分支：
   ```bash
   git config core.hooksPath .githooks
   git checkout dev
   git pull origin dev
   git checkout -b feat/your-feature-name
   ```
2. 开发前请仔细阅读 [`AGENTS.md`](./AGENTS.md) 与 [`docs/agents/contracts.md`](./docs/agents/contracts.md)；
3. 提交前必须通过五步质量门禁与主包体积守卫（Node 22+、pnpm 11+）：
   ```bash
   pnpm typecheck
   pnpm lint
   pnpm test
   pnpm build:h5
   pnpm build:mp-weixin
   pnpm check:size
   ```
4. 向本仓库 `dev` 分支发起 **Pull Request**。

---

## 2. Commit 提交规范

统一遵循 Conventional Commits：`<type>(<scope>): <清晰中文描述>`（推荐 `scope`：`init`、`api`、`auth`、`tenant`、`member`、`mall`、`tabbar`、`ui`、`docs`、`ci`）。

```bash
# 交互式向导
bash scripts/commit.sh

# 非交互式（先显式 git add 目标文件）
git add <file-path>
bash scripts/commit.sh -t feat -s auth -m "接入四态登录与回跳状态机" -y
```

---

## 3. Pull Request 与文档门禁

- 新增页面、API 契约、环境变量或 `EXT:MALL` 裁剪围栏变更，须同步更新对应文档与离线 Vitest 单测；
- 严禁提交真实微信小程序 AppID 或密钥，本机私有配置仅写入 `.env.local`；
- PR 标题须符合 Conventional Commits，推荐采用 **Squash and merge** 合入 `dev`。

---

## 4. 发版流程

仅允许在干净同步的 `main` 分支通过 GitHub Actions `workflow_dispatch`、原生 `git tag vX.Y.Z` 或 `bash scripts/release.sh` 发起发版（仅打包静态产物归档，不发布 H5 Docker 镜像）。
