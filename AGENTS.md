# AGENTS.md — 项目开发规范

本文档面向本仓库的开发者与 AI 编码代理。开始任何改动前先通读本文，并按这里的约定执行。与本文冲突的临时想法，除非用户明确要求，否则以本文为准。

## 1. 项目定位与架构原则

- 本项目是广州/佛山地铁与城际报站在线试听站点，包含公开前台 SPA 和 `/admin` 内容管理后台。
- **技术栈**：前端 Vue 3 + Vue Router 4（纯 Web H5，不再使用 uni-app）；构建、检查、测试统一由 **Vite+（`vite-plus` / `vp`）** 驱动；后端 **Cloudflare Workers + Hono**；数据库 **Cloudflare D1（SQLite）**。
- **全栈都在同一个 Cloudflare Worker 下**：后端 API 挂在 `/api/*`，前端 `dist/` 通过 Workers Static Assets（`not_found_handling = "single-page-application"`，`run_worker_first = true`）与后端同源托管。不要改回 Azure Static Web Apps、Cloudflare Pages 或分离域名部署（除非用户明确要求）。
- **数据与音频边界**：
  - 线路、方向卡片、车站报站条目全部存 D1；浏览器通过 `/api/public/*` 读取，后台通过 `/api/admin/*` 维护。
  - 音频**只存 URL**，不存文件、二进制或 base64，不引入 R2。`audio_url` 为报站/播放链接，`arrived_audio_url` 为城际到站链接（为空时服务端回退到报站链接）。
  - 车站编号与中、英文站名均归属「站点管理」统一管理：编号按「站点 × 线路」存 `site_line_numbers`（同一线路跨方向共享），站名存 `sites.name_zh`/`name_en`（站点改名同步关联行缓存，后台与公开车站接口对绑定行优先输出站点标准名）；「车站与音频」中编号和站名全部只读展示，只编辑顺序、关联站点与音频（`destination` 过滤列默认隐藏、工具栏勾选「显示过滤关键词」可编辑，值随批量保存原样保留以兼容带 `key1`/`key2` 的旧链接）。后台在「站点管理 → 编号管理」（`/api/admin/lines/:lineId/station-numbers`）按线路编辑、重排或一键反向编号（只倒转数字、不移动站点顺序）。线路号前缀由 `mapLine` 输出的 `codePrefix`（优先 `num`/`emblem`，为空从 `name_zh` 提取）拼接 `线路号-两位顺序号`（如 `1-03`、`11-22`）。顶部胶囊线路图由 `src/components/StationLineMap.vue` 绘制，编号胶囊描边、分隔线与轨道统一用 `lines.color`，站名中/英文位于轨道下方（中文用 `src/assets/fonts/` 中的思源黑体 CN 子集，英文与编号数字用 Arial/Helvetica）；换乘线路在轨道上方复用 `HomeLineCard` 整卡等比缩放叠放展示（补齐 `to`/`status: 'live'` 避免触发置灰），下方用各换乘线路颜色的竖条连到轨道，数据取公开车站接口的 `transferLines`。
  - 不随意引入 KV、Durable Objects 等新存储组件；确有需求先征得用户同意。
- 部署到 Cloudflare 前，`wrangler.toml` 中的 `database_id` 必须是 `wrangler d1 create gzmtr-broadcast-db` 创建后的真实 ID，不能保留占位 UUID。

## 2. 工具链、包管理与命令

- Node 版本遵循 `package.json` 的 `engines`：`^22.18.0 || ^24.11.0 || >=26.0.0`；包管理器固定 `packageManager` 中的 pnpm（当前 pnpm 12）。不要混用 npm/yarn 或生成多余的 lock 文件。
- 所有脚本通过 `pnpm` 调用，无需全局安装 `wrangler` 或 `vp`。

| 命令                                          | 作用                                                  | 备注                                            |
| --------------------------------------------- | ----------------------------------------------------- | ----------------------------------------------- |
| `pnpm dev`                                    | 仅启动 Vite 开发服务器（5173）                        | 需另起 `pnpm dev:worker` 才有后端 API           |
| `pnpm dev:worker`                             | 完整构建后启动本地 `wrangler dev --local`（8787）     | 用于查看真实 SSG/SSR 效果                       |
| `pnpm dev:hmr`                                | 先完整构建再同时启动 Worker（8787）与 Vite（5173）    | 日常联调首选，5173 走 CSR HMR，代理 API 到 8787 |
| `pnpm build`                                  | 构建客户端 `dist/`、SSG 片段与 `dist-worker/index.js` | `wrangler deploy` 前必须跑（脚本已串联）        |
| `pnpm check`                                  | 运行格式与 Oxlint 检查（`vp check`）                  | 提交前必须通过                                  |
| `pnpm fmt`                                    | 自动格式化（`vp fmt`）                                | 改完代码先跑它，再跑 `check`                    |
| `pnpm test`                                   | 运行全部单元与 Worker 测试（`vp test run`）           | 包含真实 Miniflare D1 测试                      |
| `pnpm db:migrate:local` / `db:migrate:remote` | 应用 D1 迁移到本地 / 远端                             | 远端操作需用户确认                              |
| `pnpm seed:d1` / `seed:d1:remote`             | 导入初始线路与方向种子                                | 使用 `INSERT OR IGNORE`，不覆盖已有数据         |
| `pnpm deploy:worker`                          | `node scripts/build-ssr.mjs && wrangler deploy`       | **线上发布命令，未确认禁止执行**                |

### Windows / Node 22+ 特别注意事项（已踩坑，必须遵守）

- **禁止不带 `shell` 地直接 `spawn('pnpm.cmd', ...)`**：Node 22+ 会抛 `EINVAL`。脚本内需要拉起子进程时，统一用 `spawn(process.execPath, [<本地 CLI 入口绝对路径>, ...])`，参考 `scripts/dev-hmr.mjs` 和 `scripts/seed-d1.mjs`。
- 新增带原生二进制的依赖（如 `workerd`、`esbuild`）后若报 `ERR_PNPM_IGNORED_BUILDS`，在 `pnpm-workspace.yaml` 的 `allowBuilds` 中加白名单；pnpm 12 不读取 `package.json` 的 `pnpm` 字段。
- **本地 `wrangler dev` 正在运行时跑 `pnpm build`**：Windows 下 `workerd` 持有 `dist` 句柄会报 `ENOTEMPTY`/`EPERM`；`scripts/build-ssr.mjs` 已自动检测 8787 监听并在监听时改用 `emptyOutDir: false` 覆盖写入。也可手动先停本地 `wrangler dev` 再构建。

## 3. 代码风格与静态检查规则

所有格式与 lint 规则定义在 `vite.config.ts` 的 `fmt` 与 `lint` 字段，禁止在别处另起冲突配置：

- 单引号 `singleQuote: true`、句尾分号 `semi: true`、行宽 `printWidth: 100`。
- 未使用变量报错，`argsIgnorePattern: '^_'`：未使用的函数参数必须加 `_` 前缀；未使用的 import 直接删除。
- `'vite-plus/prefer-vite-plus-imports': 'error'`：除 `vite.config.ts`（已在 override 中豁免）外，测试文件中的 `describe/it/expect` 等一律从 `'vite-plus/test'` 导入，不要从 `'vitest'` 导入。
- 前端源码使用 `.js`（Vue SFC 中 `<script setup>`）；Worker 代码在 `worker/src/` 下使用 TypeScript。`tsconfig.json` 未单独配置 strict 编译脚本，因此仍须保证 `pnpm build` 与 `wrangler` 打包无错。
- 组件内样式优先 `<style lang="scss" scoped>`；跨页面共享的全局样式放 `src/styles/main.scss`；后台共享样式放 `src/pages/admin/admin.css`（类名统一 `adm-` 前缀），仅由 `AdminRoot.vue` 引入以保持懒加载分包。
- 避免在 `<tr>` 等元素上同时写 `v-for` 和 `v-else`，需要分支时用 `<template v-else>` 包裹循环行。

## 4. UI 与视觉规范（用户明确要求）

- **图标必须全部使用自绘内联 SVG，严禁使用任何 Emoji 图标**。后台通用图标统一用 `src/pages/admin/AdminIcon.vue` 的 `<AdminIcon name="..." />`，新增图标在此组件里画 SVG；缺省图标回退为右箭头，调用前先确认 `name` 已在组件内实现。
- **线路色块样式全站统一以首页 `HomeLineCard` 为准**：
  - 首页卡片使用 `src/pages/index/components/HomeLineCard.vue`（大号数字在左、单位与英文在右；「整理中」显示灰色置灰）。
  - 线路页标题区色块（`src/components/PageHeader.vue`）直接渲染 `HomeLineCard` 与首页保持一致，不要再改成自定义方块徽标。
  - 后台新建/编辑弹窗的卡片实时预览与线路管理表格里的色块也都直接渲染 `HomeLineCard`（表格/预览容器内用 `@click.prevent` 拦截点击跳转）。
  - 注意不要随意给「纯展示」的 `HomeLineCard` 传 `to: undefined`，`HomeLineCard` 内部会把 `!line.to` 判定为置灰态。
- 用户对文件修改有固定汇报习惯时，按「文件 — 改动位置 — 原因」汇报，说明行数/验证来源，只基于真实工具结果声称完成。

## 5. 前端目录、数据层与路由约定

### 目录职责

- `src/components/`：公共展示组件（导航、标题区、方向卡、车站卡、线路图等）。
- `src/pages/index/`：首页；`src/pages/admin/`：`/admin` 后台（`AdminRoot.vue` 登录门与样式入口，`AdminLayout.vue` 布局与共享状态，六个面板在 `panels/` 下）。
- `src/pages/line-detail.vue`：**所有线路页共用的通用页面**，按 `route.path` 匹配线路并渲染方向卡片。
- `src/api/`：`http.js`（带超时与 `ApiError` 的基础请求）、`catalog-api.js`（公开目录/车站）、`admin-api.js`（后台接口与 Token 会话管理）。
- `src/composables/`：`useCatalog.js`（共享目录状态）、`useStationResource.js`（车站列表加载）、`useAudioPlayer.js`（音频播放）。
- `src/data/home-lines.js` 与 `src/data/initial-directions.js`：内置初始快照，同时供 `scripts/seed-d1.mjs` 种子脚本与接口不可用时的前端兜底使用。注意后台改数据不会自动改这两个静态文件，改初始兜底或种子内容时需手动同步。

### 数据获取规则

- **API URL 一律用 `apiUrl(path)`**（来自 `src/utils/env-config.js`）：`VITE_API_BASE_URL` 为空时返回以 `/` 开头的绝对路径，保证同源请求 `/api/...`。不要用只适用于拼接资源根域名的 `joinUrl` 处理 API 路径。
- 前台组件通过 `useCatalog()` 读写共享目录状态，不要各页面重复拉取、各自维护独立线路列表。
- `loadCatalog()` 有 15 秒客户端节流，`/api/public/catalog` 响应头带 `Cache-Control: public, max-age=30`；后台写操作后调 `loadCatalog({ force: true })`，人工验收刚修改的数据时提醒用户强刷浏览器（Ctrl+F5）。
- `useCatalog` 拉取失败必须保留内置快照兜底并打印警告，不能让首页或线路页白屏；SSR 测试环境下也应能离线渲染。
- Token 默认存 `sessionStorage`（用户勾选保持登录才存 `localStorage`），统一通过 `admin-api.js` 的 `getAdminToken` / `setAdminToken` / `clearAdminToken` / `adminApi` 访问，不在组件里散落读写 storage key；收到 401 走 `onAdminUnauthorized` 自动退回登录页。

### 路由与链接规则

- 后台新建线路**无需新增路由文件**：通用页配合 `/metro/:pathMatch(.*)+` 和 `/intercity/:pathMatch(.*)+` 动态路由承接。不要为每条线路恢复单独的 `src/pages/lineX/...vue` 页面。
- 旧链接兼容必须保留：`/pages/...` 旧路径透传 query 重定向；历史嵌套路由（如 `/metro/3/b4`、机场北—海傍旧直达页、广肇旧子路径）按 `src/router/index.js` 中 `LEGACY_NESTED_REDIRECTS` 映射跳转。
- 方向卡片跳车站列表用 `?direction=<directionId>`；车站页参数必须经过 `src/utils/station-params.js` 白名单过滤，禁止把任意用户输入拼进文件路径。
- 路由 meta 约定：`showPageHeader`、`hidePublicHeader`、`noindex`。`/admin` 及子路由必须保持 `hidePublicHeader: true` 与 `noindex: true`，`PageHeader` 不应出现在首页和 `/admin`。
- 后台子页面使用 `/admin/:tab` 路径路由（`overview`/`notice`/`lines`/`directions`/`stations`/`sites`/`backup`），`/admin` 重定向到 `/admin/overview`，非法 `tab` 回退概览；tab 清单位于 `src/pages/admin/tabs.js`。跨面板联动通过 query 传递（`/admin/stations?direction=<id>`、`/admin/sites?numbers=<lineId>`），不要用仅内存中的 tab 状态，保证刷新与浏览器前进后退不丢位置。

### SSG + 动态 SSR 约定

- **渲染分工**：构建期对 `/` 与初始已上线线路 `path` 预渲染片段到 `dist/_prerendered.json`；Worker 对无查询参数的命中路径直接组装 HTML（`X-Render-Mode: ssg`）。后台新建线路、带查询参数的车站页等由 Worker 实时 SSR（`X-Render-Mode: ssr`），渲染异常回退纯 CSR 壳（`csr-fallback`），禁止把渲染错误页面当成功结果写入构建产物。`/admin` 与 `/admin/*` 不走 SSR，只返回带 `noindex, nofollow` 的空壳。
- **构建入口**：`wrangler.toml` 的 `main` 必须指向 `dist-worker/index.js`（由 `scripts/build-ssr.mjs` 用 Vite + `@vitejs/plugin-vue` 预编译，含 `codeSplitting: false` 单文件内联），不要改回直接指向含 `.vue` 引用的源码入口（wrangler esbuild 无法编译 `.vue`，且拆 chunk 会导致 `vue` 实例分裂、`inject` 失效）。
- **状态隔离**：`useCatalog` 在 SSR 下通过 `createCatalogStore` + `CATALOG_INJECTION_KEY` 按请求 `provide/inject` 隔离，禁止在模块顶层直接改共享单例的 `ref`（会跨请求串数据）。车站 SSR 预取必须走 `getPublicDirectionStations`（与公开接口一致地包装加密音频票据），返回页必须带 `Cache-Control: private, no-store` 防止票据进 CDN 缓存；初始数据 JSON 通过 `<` 转义防 `</script>` 注入并放在 `#app` 外层相邻 `<script>` 中，避免水合节点不匹配。

## 6. Worker 与 D1 开发规范

### 代码分层（`worker/src/`）

- `index.ts`：Worker 入口，分流 `/api/*`、动态 SEO 文件、页面 SSG/SSR 与 `env.ASSETS.fetch`，负责 `/admin` 的 `X-Robots-Tag` 与静态资源缓存头。
- `api.ts`：Hono 应用（`createApiApp`），包含公开接口与管理接口。**中间件注册顺序敏感**：`/api/admin/login` 与 `/api/admin/logout` 免 Token，其余 `/api/admin/*` 必须经认证中间件，调整路由顺序后用测试验证。
- `auth.ts`：密码常量时间比较、64 位 hex Token 生成、SHA-256 哈希入库、会话有效期（7 天）与按 IP 登录失败限流。数据库绝不存明文 Token。
- `validation.ts`：入参校验与 `ValidationError`（颜色 `#RRGGBB`、路径 `/metro/xxx` 或 `/intercity/xxx`、音频 URL 仅允许空字符串或 `http(s)://`）。服务端必须独立校验，不能只依赖前端表单校验。
- `db.ts`：行记录到 DTO 的映射（DB snake_case ↔ DTO camelCase）与目录版本号 `bumpCatalogVersion`。后台每次写操作要递增版本号。
- `seo.ts`：动态生成 `robots.txt`、`sitemap.xml`、`llms.txt`（排除 `/admin`，只收已上线且启用的线路与 `custom_path`）。

### 安全与响应头要求

- `ADMIN_PASSWORD` 本地写 `.dev.vars`（已被 `.gitignore` 忽略），线上通过 `npx wrangler secret put ADMIN_PASSWORD` 配置；**严禁写进 `wrangler.toml`、源码或测试以外的提交文件**，严禁提交 `.dev.vars`。
- `/api/admin/*` 响应必须带 `Cache-Control: no-store` 和 `X-Robots-Tag: noindex, nofollow`。
- 非 GET/HEAD 管理请求校验同源 Origin（通过 `ALLOWED_ORIGINS` 配置的跨域来源除外）；公开接口可按 `ALLOWED_ORIGINS` 放行跨域读取。
- 服务端 URL 抓取（如 `/api/admin/import-json-url`）必须限制协议为 http/https、拦截内网/元数据 IP、限制大小（≤5MB）和超时时间，防 SSRF。

### D1 迁移与数据库操作

- 数据库结构变更只通过**新增** `worker/migrations/000N_描述.sql` 文件（序号递增），不要修改已执行过的迁移文件。表外键注意 `ON DELETE CASCADE`（删除线路/方向时级联清理子项）。
- 后台批量修改车站使用批量保存接口（服务端事务式 diff 增删改并重排 `sort_order`），避免前端循环逐条请求。
- 备份恢复（`POST /api/admin/import`）遇到同线路重复站点编号等编号冲突时，必须在 `DELETE` 前预检并返回 409（`code: 'BACKUP_NUMBER_CONFLICT'`，附 `conflicts` 明细），不修改现有数据；仅当前端弹窗确认后传 `overwriteConflicts: true` 才顺延重排冲突编号并覆盖恢复。结构性错误（无效 ID、范围越界、关联不存在等）仍返回 400，不支持覆盖跳过。
- 不要用 D1 `db.exec` 直接执行多行带 `--` 注释的 SQL 脚本（D1 exec 按行解析会报 `incomplete input`）；代码或测试中执行多语句 SQL 时，去掉注释按 `;` 拆分后用 `db.batch(statements.map(s => db.prepare(s)))`。
- `robots.txt` / `sitemap.xml` / `llms.txt` **由 Worker 动态生成**：不要在 `vite.config.ts` 恢复静态 SEO 文件生成或 `_redirects`，Vite 只保留 OG 标签注入与 `_headers`；本地开发通过 Vite `server.proxy` 把 `/api` 和这三个文件代理到 Worker。

## 7. 测试规范

- 测试文件放 `tests/**/*.test.mjs`，命名描述行为；从 `'vite-plus/test'` 导入断言与生命周期函数。
- **Worker 测试使用真实 Miniflare D1**：复用 `tests/helpers/worker-env.mjs` 创建环境与执行迁移（使用其中的 Miniflare 5 `workers` 配置格式），不要 mock 掉 D1 SQL 行为。每个用例后关闭 `Miniflare` 实例避免句柄泄漏。
- 外部 JSON URL 抓取等出网请求在测试中 mock `globalThis.fetch`，并在结束后恢复，保证测试离线稳定。
- 前端 SSR 渲染测试（`createSSRApp` + `renderToString`）不应产生未捕获异常或依赖外网成功的结果；改路由、首页卡片结构或标题区后同步更新 `home-page.test.mjs`、`pages-render.test.mjs`、`routes-and-seo.test.mjs`。

## 8. 交付前验收清单（每次改代码必做）

在仓库根目录按顺序执行并确认退出码为 0：

1. `pnpm fmt`
2. `pnpm check`（0 error、0 warning）
3. `pnpm test`（全部通过）
4. `pnpm build`（确认 `dist/` 最新；若本地 8787 `wrangler dev` 正在运行，按第 2 节说明处理目录锁）

涉及 Worker 接口、鉴权、D1 写入或静态托管分流的改动，除上述命令外，还应做一次本地 Worker 冒烟验证（启动 `pnpm dev:worker` 后用真实 HTTP 请求验证 `/api/public/*`、登录与管理接口、`/` 与 `/admin` 的 HTML 输出），验证完关闭自己启动的后台进程，不随意杀用户正在运行的进程。

## 9. Git、改动边界与发布红线

- **绝不擅自执行线上或远端操作**：以下命令在未获用户明确确认前一律不执行：
  - `git push`、`git commit`（除非用户要求提交）；
  - `pnpm deploy:worker` / `wrangler deploy`；
  - `db:migrate:remote`、`seed:d1:remote`、`wrangler d1 create`（远端建库）、`wrangler secret put` 等远端变更；
  - 修改 GitHub 远端 Secrets / Variables 或改仓库域名绑定。
- 遵循用户的分步流程：**本地修改与预览验证 → 汇报结果与差异 → 等待用户明确确认 → 再发布或推送**。
- 代码审查/给建议类请求默认只输出分析与优化建议，不直接改代码；用户明确要求开发/修改时才动手。
- 修改前先看 `git status` 和当前文件内容，**保留用户自己未提交的本地改动**（例如首页网格卡片宽度等样式调整）。禁止擅自执行 `git reset --hard`、`git checkout -- <文件>` 等覆盖用户改动的命令，不擅自删除用户文件。
- 做破坏性测试数据验证时（如创建临时线路测试 CRUD），测完清理测试数据，不把测试垃圾留在本地或远端数据库里。

## 10. 目录速览

```text
├─ worker/
│  ├─ migrations/0001_init.sql     # D1 表结构迁移
│  └─ src/                         # Worker 后端（index/api/auth/validation/db/seo/types）
├─ src/
│  ├─ api/                         # 前端 HTTP 与公开/管理 API 封装
│  ├─ components/                  # 公共组件（PageHeader 复用 HomeLineCard）
│  ├─ composables/                 # useCatalog / useStationResource / useAudioPlayer
│  ├─ data/                        # home-lines.js、initial-directions.js 初始快照
│  ├─ pages/
│  │  ├─ admin/                    # /admin 后台（AdminRoot/AdminLayout/panels/admin.css，六个面板）
│  │  ├─ index/                    # 首页（HomeLineCard.vue 为色块基准）
│  │  ├─ line-detail.vue           # 通用线路方向列表页
│  │  └─ station-list*.vue         # 车站列表页
│  ├─ router/                      # 路由表、动态路由与旧链接重定向
│  ├─ styles/main.scss             # 全局 SCSS 样式
│  ├─ utils/                       # env-config.js（apiUrl）、station-params.js 等
│  └─ server/                      # entry-server.js（SSR 渲染、meta 注入、SSG 路由列表）
├─ scripts/                        # build-ssr.mjs、dev-hmr.mjs、seed-d1.mjs
├─ tests/                          # 前端与 Worker 测试（helpers/worker-env.mjs 为 Miniflare 辅助）
├─ .github/workflows/              # deploy-cloudflare-worker.yml（CI 验证 + 手动部署）
├─ wrangler.toml                   # Worker、Assets 与 D1 绑定配置
└─ vite.config.ts                  # Vite+ 配置、代理、OG/_headers、lint/fmt/test 规则
```
