# Issue 跟踪器与工单协作规范 (GitHub Issues)

本仓库（`atengk/ateng-solid-mp`）的规划决策单与移动端编码实现工单（`[mp]` 前缀、`ready-for-agent`）统一收口在聚合根仓库 **`atengk/ateng-solid`** 的 **GitHub Issues** 集中追踪与串联原生 `blockedBy` 依赖链，统一通过 `gh` CLI 附加 `-R atengk/ateng-solid` 操作（标签映射详见 [`triage-labels.md`](./triage-labels.md)）。

> **单仓统一工单 + 多仓物理隔离源码**：
> - **严禁在 `atengk/ateng-solid-mp` 重复创建同类编码实现单**，请统一操作 `-R atengk/ateng-solid` 并在标题使用 `[mp]` 前缀；
> - 小程序与 H5 源码开发、本地验证、Git 提交与推送严格在 `ateng-solid-mp` 独立仓库内执行；
> - **`ADR-0013` 底座豁免**：本仓采用开源 UniApp + Wot UI v2 生态，显式豁免 `ateng-ui` 试金石与 `yalc` 门禁，严禁在本仓引入 `@atengk/*`。

---

## 1. `gh` CLI 常用操作约定

- **创建工单**：`gh issue create -R atengk/ateng-solid --title "[mp] <标题>" --label "<标签>" -F <body-file>`（长文本强制使用 `-F <file>`）
- **查看工单**：`gh issue view <number> -R atengk/ateng-solid --json number,title,body,labels,comments`
- **关闭工单**：先评论交付验证摘要 `gh issue comment <number> -R atengk/ateng-solid -F <summary-file>`，再执行 `gh issue close <number> -R atengk/ateng-solid`

---

## 2. Windows PowerShell 避坑铁律与 Git 授权门禁

1. **特殊字符双引号包裹**：包含 `@`、`,` 的参数必须加双引号（如 `--add-assignee "@me"`）。
2. **多行正文强制 `-F <file>`**：长文本统一写入会话 Scratch 临时文件再经 `-F <file>` 传入，严禁在项目源码树内建 `scratch/`，严禁泄漏本地盘符或真实 AppID/密钥。
3. **显式两级 Git 授权门禁**：未获明确“提交/commit”或“推送/push”指令前改动保留本地工作区，获准提交时统一使用 `bash scripts/commit.sh`。
