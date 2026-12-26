# `ateng-solid-mp` 部署与上线指南

本指南面向 `ateng-solid-mp`（微信小程序与可选 H5 消费端）的生产上线与运维交付，完整覆盖部署边界、后端与管理台前置配置、微信公众平台白名单、小程序构建与提审发布、可选 H5 静态托管以及常见故障排查。

> 安全提示：文档示例全部使用占位符（如 `https://api.example.com`、`wx_YOUR_MP_APPID`、`YOUR_APP_SECRET`）。真实域名、小程序 AppID、AppSecret 与支付密钥仅允许写入被 `.gitignore` 忽略的本机配置（`.env.local` / `application-local.yml`）或 CI/CD 密钥管理中心，严禁提交至 Git 仓库。

---

## 1. 部署边界与整体拓扑

**微信小程序代码包本身不需要部署到自有服务器**。构建产物通过微信开发者工具上传后，由微信官方 CDN 分发托管；自有服务器仅负责运行后端服务 `ateng-solid-server`（以及按需托管管理后台与可选 H5 静态资源）。

```mermaid
flowchart LR
    MP["微信小程序客户端<br/>(微信官方 CDN 托管代码包)"]
    H5["可选 H5 消费端<br/>(dist/build/h5 · Nginx 静态托管)"]
    WX["微信公众平台与微信支付<br/>(登录鉴权 / JSAPI 支付 / 小程序码)"]
    API["自有后端 ateng-solid-server<br/>(公网 HTTPS · 单体或 Cloud 网关)"]
    OSS["对象存储 / CDN<br/>(商品素材 / 头像 / 私有售后凭证)"]

    MP -->|"HTTPS: /app/** + satoken-app"| API
    MP -->|"uploadFile / downloadFile"| OSS
    H5 -->|"同源相对路径 /app/**"| API
    API <-->|"code2Session / 微信支付 V3 / 回调"| WX
    WX -->|"POST /public/ext/pay/notify/wechat/{token}"| API
```

| 交付端 | 托管位置 | 路由模式 | 接口基址解析（`resolveApiUrl`） | 默认发版策略 | 微信原生能力 |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **微信小程序（一等公民）** | 微信官方服务器 | 小程序原生路由（含 `pages-member` / `pages-mall` 分包） | 拼接构建期注入的 `VITE_API_BASE_URL`（外链/预签名直链原样透传） | 上传体验版 ➔ 提审 ➔ 灰度/全量发布 | 支持微信一键/静默登录、手机号授权、`JSAPI` 支付、`chooseAddress` |
| **H5 消费端（可选）** | 自有 Nginx 或静态托管服务 | `hash` 路由（避免刷新 404 及与 `/app` 路径冲突） | 保持 `/app/**` 相对路径，由同源 Nginx 反代至后端 | 仅本地预览与 E2E 验收；`.github/workflows/release.yml` 仅归档静态包，不发布 Docker 镜像 | 不支持微信原生登录、支付与地址导入；生产态使用短信登录 |

---

## 2. 上线前后端与管理台配置

### 2.1 后端开关与核心环境变量（`ateng-solid-server`）

单体壳（`ateng-solid-bootstrap`）与微服务三壳（`ateng-solid-cloud/{gateway,auth,system}`）共用同一套扩展开关，默认全部关闭。生产环境按实际启用范围配置：

| 配置项 / 环境变量 | 建议生产值 | 说明 |
| :--- | :--- | :--- |
| `SOLID_EXT_MEMBER_ENABLED` (`ateng.solid.ext.member.enabled`) | `true` | 启用 C 端会员中心底座与 `/app/auth/**`、`/app/member/**` 接口 |
| `SOLID_EXT_MALL_ENABLED` (`ateng.solid.ext.mall.enabled`) | `true`（纯会员模式填 `false`） | 启用精品商城与 `/app/mall/**` 接口；启用前必须先开启 `ext-member` |
| `SOLID_EXT_PAY_ENABLED` (`ateng.solid.ext.pay.enabled`) | `true`（启用商城在线支付时） | 启用统一支付中心与防伪单入口回调 `/public/ext/pay/notify/**` |
| `SOLID_EXT_MEMBER_MOCK_LOGIN_ENABLED` | `false` | 模拟登录开关；生产环境必须关闭 |
| `SOLID_EXT_MALL_MOCK_PAY_ENABLED` | `false` | H5 沙箱模拟支付开关；生产环境必须关闭 |
| `SOLID_EXT_MEMBER_ALLOW_PUBLIC_TENANT_LIST` | 按模式选择（独立单门店建议 `false`；平台聚合多门店填 `true`） | 控制是否对外公开可用门店租户最小摘要列表（默认关闭防客户枚举） |
| `SOLID_EXT_MEMBER_SMS_ENABLED` | 按需开启（`true` / `false`） | 开启 C 端短信验证码登录与手机号绑定时，需同步配置真实短信渠道与模板 ID |
| `ateng.solid.ext.mall.public-base-url` | `https://cdn.example.com`（非 `local` 存储时按需配置） | 公开运营素材外链基础 URL，仅允许合法 `http`/`https`，不得包含查询参数或片段 |
| `ateng.solid.ext.mall.pay-merchant-code` | 留空或指定逻辑商户编码 | 留空时自动路由至当前租户默认启用的商户 |
| `ateng.boot.mybatis-plus.crypto.secret-key` | 16 / 24 / 32 字节强密钥 | 用于手机号、收货地址等敏感字段透明加密（禁止使用占位符） |
| `sa-token.dynamic-active-timeout` | `true`（默认已开启） | 支撑管理端与 C 端小程序长会话双活超时隔离 |

### 2.2 生产环境（`prod`）启动期 Fail-Fast 红线清单

当 Spring Profile 包含 `prod`、`production` 或 `prod-*` / `prod_*` 前缀时，服务端启动守卫（`ExtMemberAuthProdFailFastGuard` 与 `ExtMallStartupAndProdGuard`）会执行强制阻断校验，上线前请逐项确认：

- [ ] **会员扩展守卫**：
  - `ateng.solid.ext.member.mock-login-enabled` 与 `allow-mock-in-prod` 必须同时为 `false`；
  - 容器必须装配可用 `StringRedisTemplate`（Redis 承载短信频控与防刷，禁止回落 `InMemoryMemberSmsOtpStore`）；
  - 若开启 `ateng.solid.ext.member.sms.enabled=true`，则必须满足：
    - `dev-log-only=false`；
    - 必填真实 `template-id`；
    - 装配 `ateng-boot-sms`（`SmsTemplate`），且有效渠道非空、严禁为 `mock`；
    - `ateng.boot.sms.allow-mock-in-prod=false`，且 `sandbox.enabled` 与 `sandbox.log-only` 均为 `false`。
- [ ] **商城扩展守卫**：
  - 已同时启用 `ateng.solid.ext.member.enabled=true` 并装配 `RemoteMemberService` 与 `member` 扩展描述符；
  - 已配置有效的 `ateng.boot.mybatis-plus.crypto.secret-key`（16 / 24 / 32 字节 UTF-8 或 Base64 解码长度，不得含 `${`、`YOUR_`、`CHANGE_ME`、`PLACEHOLDER`）；
  - `mock-pay-enabled` 与 `allow-mock-in-prod` 必须同时为 `false`；
  - `order-expire-seconds-override` 必须保持 `0`（生产环境严禁开启秒级超时覆写）；
  - 容器必须装配可用 `StringRedisTemplate`。

### 2.3 管理后台运行时配置

后端就绪后，登录管理后台（`ateng-solid-admin-web` 或 `ateng-solid-admin-web-vben`）完成以下配置：

1. **会员中心 ➔ 终端应用配置**：
   - 新增渠道类型为 `WECHAT_MP` 的终端应用，填写应用名称、真实微信小程序 `AppID` 与 `AppSecret`（入库加密，详情页仅回显不可逆 `secretMasked` 掩码），并启用状态。
   - 合理设置应用归属与共享模式：
     - **独立应用模式（单门店品牌专属小程序）**：`platformShared` 设为 `0`（否），仅绑定单个目标租户，后端建议保持 `allow-public-tenant-list=false`。
     - **平台聚合模式（多门店统一入口小程序）**：`platformShared` 设为 `1`（是），并开启后端 `allow-public-tenant-list=true`，允许用户通过门店切换器无感切店（各门店会员与订单依然物理隔离，切店自动清态）。
   - 小程序码投放与扫码进店：在终端应用列表可使用「生成小程序码」工具生成带短键 `scene`（`t` = `tenantId`、`p` = `spuId`、`c` = `categoryId`）的推广码，版本支持 `release`（正式版）、`trial`（体验版）、`develop`（开发版）。
2. **支付中心 ➔ 商户通道配置**（启用商城在线支付时）：
   - 新增微信支付 V3 渠道商户（渠道类型 `WECHAT_PAY`），填入公众号/小程序 `appId`、商户号 `mchId`、商户私钥（PKCS#8/PEM）、APIv3 密钥以及微信支付公钥模式（`wechatPayPublicKeyId` + `wechatPayPublicKey`）或平台证书配置。
   - 保存后记录系统生成的防伪单入口异步回调地址：
     ```text
     POST https://api.example.com/public/ext/pay/notify/wechat/<YOUR_NOTIFY_TOKEN>
     ```
   - 确认外层网关/Nginx 对 `/public/ext/pay/notify/**` 保持**匿名放行、不附加签名篡改、原样透传 `Wechatpay-*` 请求头**，并直接返回渠道原生应答（后端不包装 `Result<T>`）。
3. **租户套餐与商城基础数据**：
   - 开启多租户模式时，确认目标租户套餐已授予「会员中心」与「商城管理」相关功能与菜单权限；
   - 在「商城管理」完成首页轮播图、两级商品分类与至少 1 件上架商品（含有效 SKU 库存与价格）的配置。

---

## 3. 微信公众平台（MP 后台）配置

登录微信公众平台（小程序后台）完成以下项：

1. **服务器域名白名单**（「开发 ➔ 开发管理 ➔ 开发设置 ➔ 服务器域名」）：
   - 所有域名必须为 **已备案域名 + 有效 HTTPS 证书**，严禁使用裸 IP、自签名证书或 `localhost`。
   - `request 合法域名`：`https://api.example.com`（后端对外入口域名，单体 `bootstrap` 或 Cloud `gateway`）。
   - `uploadFile 合法域名`：`https://api.example.com`（覆盖头像上传 `POST /app/member/avatar` `<= 2MB` 与售后凭证上传 `POST /app/mall/after-sales/evidence/upload` `<= 5MB`）。
   - `downloadFile 合法域名`：`https://api.example.com`，以及实际启用对象存储/CDN（S3 / OSS / RustFS / 预签名直链）的公网域名，例如 `https://cdn.example.com`。
2. **用户隐私保护指引**（「设置 ➔ 服务内容声明 ➔ 用户隐私保护指引」）：
   - 根据实际使用的微信原生能力如实声明收集用途：
     - 手机号快速验证（`getPhoneNumber` 一键登录/绑号）；
     - 头像与昵称信息（个人资料维护）；
     - 位置/收货地址信息（`uni.chooseAddress` 微信收货地址导入，仅商城模式需要）；
     - 选中的照片/视频（头像与售后凭证上传）。
   - 未配置或审核未通过隐私指引前，真机调用相关授权接口会被微信客户端拦截。
3. **服务类目与资质**：根据业务场景补充合规类目（涉及商品在线交易需补充对应电商类目，否则提审可能被驳回）。
4. **微信支付商户号绑定**：在「功能 ➔ 微信支付」确认已完成商户号与当前小程序 `AppID` 的绑定授权。
5. **成员与体验者管理**（「管理 ➔ 成员管理」）：添加开发/上传人员及体验版验收微信号。

---

## 4. 微信小程序生产构建、真机验证与审核发布

### 4.1 环境变量与构建模式说明

`ateng-solid-mp` 区分两类环境变量加载路径：

- **构建清单期（`manifest.config.ts`）**：执行 `pnpm build:mp-weixin` 时自动按 `production` 模式加载 `.env.production` 与本机 `.env.local`，将 `VITE_WX_APPID` 与 `VITE_APP_TITLE` 写入生成的 `dist/build/mp-weixin/project.config.json` 与应用配置。
- **运行时期（`src/api/request.ts`、`src/utils/platform.ts`）**：
  - `MP-WEIXIN` 端所有相对路径 API（如 `/app/**`）自动拼接 `VITE_API_BASE_URL`；绝对 URL 或预签名直链原样透传；
  - 请求头 `X-Mp-App-Id` 优先读取微信运行环境 `uni.getAccountInfoSync().miniProgram.appId`（`production` 模式下不再回退至 `VITE_WX_APPID`）。

在 `ateng-solid-mp` 仓库根目录新建或编辑 `.env.local`（已被 `.gitignore` 忽略）：

```env
# 生产环境后端公网 HTTPS 基址（末尾勿加斜杠）
VITE_API_BASE_URL=https://api.example.com
# 真实微信小程序 AppID（占位符请替换为真实值）
VITE_WX_APPID=wx_YOUR_MP_APPID
# 小程序应用名称（可选覆盖）
VITE_APP_TITLE=Ateng Solid 精品商城
```

> 白标换标或仅保留纯会员壳（裁剪商城）：如需改名、换色、无图首字母徽标或移除商城分包，可提前运行内置定制脚本：
> ```bash
> # 仅保留 C 端会员壳并注入本机 AppID 至 .env.local
> bash scripts/customize.sh --mp mp --extensions member \
>   --slug acme-shop --brand "Acme" --title "Acme 会员中心" \
>   --mp-appid wx_YOUR_MP_APPID
> ```

### 4.2 生产打包与主包体积守卫

环境基线：Node.js `22+`、pnpm `11+`。

```bash
cd ateng-solid-mp

# 1. 按锁文件安装依赖
pnpm install --frozen-lockfile

# 2. 执行全量质量门禁、微信小程序生产构建与主包体积校验
pnpm typecheck && pnpm lint && pnpm test && pnpm build:mp-weixin && pnpm check:size
```

构建校验要点：
- 编译产物输出于 **`dist/build/mp-weixin`**；
- `scripts/check-mp-size.mjs` 会自动剔除 `pages-member` 与 `pages-mall` 两个分包，校验主包严格 **`< 1.8 MiB`（`1,887,436` 字节）**，为微信 `2 MiB` 硬上限预留安全缓冲。

### 4.3 微信开发者工具导入与体验版真机验收

1. 打开 **微信开发者工具** ➔ 选择「导入项目」；
2. **项目目录务必选择 `ateng-solid-mp/dist/build/mp-weixin`**（切勿导入仓库根目录）；
3. 核对 `AppID` 与真实小程序一致（如未在 `.env.local` 注入，可在导入弹窗中手动填入）；
4. 打开右侧「详情 ➔ 本地设置」，上线验收前务必**取消勾选「不校验合法域名、web-view（业务域名）、TLS 版本以及 HTTPS 证书」**，确认全部请求均能命中微信公众平台白名单；
5. 点击工具栏「上传」生成开发版（填入 SemVer 版本号与变更说明）；
6. 登录微信公众平台「管理 ➔ 版本管理」，将刚上传的版本设为 **体验版**，使用 iOS 与 Android 真机扫码完成以下人工签收清单：
   - [ ] 冷启动零编译报错、零 `@atengk/*` 或非微信依赖警告；
   - [ ] `wx.login` 静默登录与 `getPhoneNumber` 一键手机号登录/绑号正常（确认后端 `watermark.appid` 校验通过）；
   - [ ] 浏览首页轮播、商品分类、详情图文块（零 HTML 渲染）及 SKU 规格矩阵库存联动正常；
   - [ ] 购物车加购、勾选汇总与结算页并发地址查询正常，`uni.chooseAddress` 微信收货地址导入与三级省市区回填准确；
   - [ ] 微信 `JSAPI` 支付拉起原生收银台，支付成功后 `6×1.5s` 轮询自动收敛至 `PENDING_SHIP`；
   - [ ] 扫描带短键 `scene`（`t`/`p`/`c`）的小程序码可无感进店、直达目标商品/分类，跨门店扫码正确执行单活会话切店清态；
   - [ ] 售后凭证拍照/相册上传（`<= 5MB`）、预览、退货物流回填与撤销售后正常；
   - [ ] iOS 与 Android 刘海屏/底部手势条安全区、`SolidTabbar` 切换与弱网提示表现正常。

### 4.4 提交审核、发布上线与 CI 自动化说明

1. **提交审核**：在微信公众平台「版本管理 ➔ 开发版本」点击「提交审核」，如涉及登录鉴权与商城交易，在审核备注中说明测试指引与关键流程（切勿开启生产模拟登录供审核绕过）。
2. **灰度与全量发布**：审核通过后点击「发布」，建议先配置小比例灰度观察后端错误日志与支付回调，再切换全量发布。
3. **关于自动化发版与 `miniprogram-ci`**：
   - 本仓 [`.github/workflows/release.yml`](../.github/workflows/release.yml) 打 Tag 发版时**仅归档 H5 与微信小程序静态产物包（含 SHA-256 校验和）**，不内置微信代码上传私钥；
   - 如团队需要 CI 自动上传体验版，可在独立流水线中接入官方 `miniprogram-ci`，并在 GitHub Secrets 中保管小程序代码上传私钥（`private.<appId>.key`），严禁将私钥文件提交至代码仓库。

---

## 5. 可选：H5 消费端静态托管部署（Nginx）

默认情况下无需部署 H5 端。若需额外提供手机浏览器可直接访问的在线页面，可按以下步骤将 `dist/build/h5` 托管至 Nginx：

```bash
cd ateng-solid-mp
pnpm install --frozen-lockfile
pnpm build:h5
```

将产物目录 `dist/build/h5` 上传至目标服务器静态目录（例如 `/usr/share/nginx/html`），参考以下 Nginx 配置启用同源反向代理（与 H5 默认 `hash` 路由及相对路径 `/app/**` 完全对齐，零跨域开销）：

```nginx
server {
  listen 443 ssl http2;
  server_name m.example.com;

  # 请替换为真实有效的 SSL 证书路径
  ssl_certificate     /etc/nginx/ssl/fullchain.pem;
  ssl_certificate_key /etc/nginx/ssl/privkey.pem;

  server_tokens off;
  root /usr/share/nginx/html;
  index index.html;

  # 对齐头像 (2MB) 与售后凭证 (5MB) Multipart 上传上限并预留余量
  client_max_body_size 10m;

  gzip on;
  gzip_min_length 1024;
  gzip_types text/plain text/css application/javascript application/json image/svg+xml font/woff2;

  # 反向代理 C 端会员与商城接口（保留外层协议头与客户端真实 IP）
  location ^~ /app/ {
    proxy_pass http://YOUR_BACKEND_UPSTREAM;
    proxy_http_version 1.1;
    proxy_set_header Connection "";
    proxy_set_header Host $http_host;
    proxy_set_header X-Real-IP $remote_addr;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    proxy_set_header X-Forwarded-Proto $scheme;
    proxy_connect_timeout 5s;
    proxy_read_timeout 60s;
    proxy_send_timeout 60s;
  }

  # 兼容后端启用 local 存储模式时的本地下载直链
  location = /storage/local/download {
    proxy_pass http://YOUR_BACKEND_UPSTREAM;
    proxy_http_version 1.1;
    proxy_set_header Connection "";
    proxy_set_header Host $http_host;
    proxy_set_header X-Real-IP $remote_addr;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    proxy_set_header X-Forwarded-Proto $scheme;
    proxy_connect_timeout 5s;
    proxy_read_timeout 60s;
  }

  # SPA 入口禁止缓存，防止发版后加载旧哈希资源白屏
  location = /index.html {
    add_header Cache-Control "no-store, no-cache, must-revalidate" always;
    add_header X-Content-Type-Options "nosniff" always;
    add_header X-Frame-Options "SAMEORIGIN" always;
    add_header Referrer-Policy "strict-origin-when-cross-origin" always;
  }

  # 带内容哈希静态资源启用长缓存
  location ^~ /assets/ {
    expires 1y;
    add_header Cache-Control "public, max-age=31536000, immutable" always;
    add_header X-Content-Type-Options "nosniff" always;
    try_files $uri =404;
  }

  location / {
    add_header Cache-Control "no-store, no-cache, must-revalidate" always;
    add_header X-Content-Type-Options "nosniff" always;
    add_header X-Frame-Options "SAMEORIGIN" always;
    add_header Referrer-Policy "strict-origin-when-cross-origin" always;
    try_files $uri $uri/ /index.html;
  }
}
```

**H5 生产边界提醒**：H5 端不支持 `wx.login`、微信 `JSAPI` 支付与 `uni.chooseAddress`，生产态会员登录依赖后端已启用的真实短信渠道（`SOLID_EXT_MEMBER_SMS_ENABLED=true`）。

---

## 6. 常见问题与故障排查（FAQ）

| 现象 / 报错 | 常见原因 | 排查与解决措施 |
| :--- | :--- | :--- |
| 微信开发者工具报错缺少 `app.json` 或编译失败 | 导入了仓库根目录而非构建产物目录 | 重新导入 `ateng-solid-mp/dist/build/mp-weixin` 目录 |
| 真机请求失败或商品图/头像白屏（开发者工具正常） | 开发者工具勾选了「不校验合法域名」，或对象存储域名未加入白名单 | 关闭校验绕过；核对 MP 后台 `request` / `uploadFile` / `downloadFile` 是否均为备案 HTTPS 域名（含对象存储/CDN 域名） |
| 提示 `127005` / `127006` / `127008` / `127023` 并进入兜底页 | 后端未登记当前 `AppID`、终端应用已停用、或平台模式与请求门店不匹配 | 在管理后台「会员中心 ➔ 终端应用配置」核对 `AppID` 是否一致、状态是否为启用、`platformShared` 是否匹配当前模式 |
| 后端以 `prod` 启动立即报错退出 | 触发生产 Fail-Fast 守卫（如残留模拟登录/模拟支付、未配 Redis、密钥为占位符或秒级超时覆写未归零） | 对照第 2.2 节红线清单检查启动环境变量与 `application-*.yml` |
| 微信支付成功但订单仍停留在待支付 | 微信回调地址不可公网 HTTPS 访问、网关拦截了 `/public/ext/pay/notify/**` 或剥离了 `Wechatpay-*` 请求头 | 核对微信商户平台与管理后台回调地址、`notifyToken` 一致性，确认 Nginx/网关对回调端点匿名透传且未改写响应体 |
| `pnpm check:size` 报错主包超出 `1.8 MiB` | 将大图、重型 JSON 数据或新业务页放进了主包 `src/pages/` 或 `src/static/` | 将大体积静态资源迁至对象存储/CDN，业务页面与字典数据下沉至 `src/pages-member/` 或 `src/pages-mall/` 分包 |
