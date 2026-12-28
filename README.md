# 广州/佛山地铁报站模拟器（GuangzhouMetro-Broadcasts）

广州/佛山地铁与城际报站在线试听站点。前端为 **Vue 3 + Vue Router** 单页应用，后端与存储**全部使用 Cloudflare Workers**：

- **计算与静态托管**：同一个 Cloudflare Worker 同时承载后端 API（Hono）与前端 `dist/` 构建产物（Workers Static Assets，`not_found_handling = "single-page-application"`），前后端同源，无跨域问题。
- **数据库**：Cloudflare D1（SQLite），存储线路（`lines`）、方向卡片（`directions`）、车站报站条目（`station_items`）以及后台登录会话（`admin_sessions`）。
- **后台管理**：`/admin` 页面，使用管理密码登录（服务端仅存 Token 的 SHA-256 哈希），可在线增删改线路、方向、车站与音频链接、批量导入、在线试听、备份与恢复。
- **音频资源**：不存进数据库二进制，也不走 R2，仅填写音频 URL（支持在线试听，留空不填时前端显示占位提示）。

## 环境要求

- Node.js：`^22.18.0 || ^24.11.0 || >=26.0.0`
- pnpm：版本见 `package.json` 的 `packageManager` 字段（可通过 `corepack enable` 启用）
- Cloudflare 账号（本地开发与测试不需要账号，线上部署需要）

## 常用命令

```bash
pnpm install          # 安装依赖
pnpm dev:hmr          # 一键同时启动本地 Worker（8787，带 D1）与 Vite HMR（5173，代理 /api 到 8787）
pnpm dev:worker       # 仅启动本地 wrangler dev（8787，直接托管已构建的 dist/）
pnpm dev              # 仅启动 Vite 开发服务器（需另开终端跑 pnpm dev:worker）
pnpm build            # 生产构建前端到 dist/
pnpm check            # 格式与 Lint 检查
pnpm fmt              # 自动格式化
pnpm test             # 运行前端测试与基于真实 Miniflare D1 的 Worker 测试
pnpm db:migrate:local # 将 D1 迁移应用到本地数据库
pnpm seed:d1          # 向本地 D1 导入初始线路与方向种子（INSERT OR IGNORE，不覆盖已有数据）
pnpm deploy:worker    # 构建前端并部署 Worker（线上部署前请确认已配置 database_id 与密钥）
```

## 本地完整联调步骤

1. 复制 `.dev.vars.example` 为 `.dev.vars`，把 `ADMIN_PASSWORD` 改成自己的本地密码（`.dev.vars` 已被 `.gitignore` 忽略，切勿提交）。
2. 执行 `pnpm build`（`wrangler.toml` 的 `assets.directory` 指向 `./dist`，启动本地 Worker 前需先构建一次）。
3. 执行 `pnpm db:migrate:local` 初始化本地 D1 表结构，再执行 `pnpm seed:d1` 导入初始线路与方向。
4. 开发时推荐运行 `pnpm dev:hmr`，访问 `http://localhost:5173`（HMR 热更新，API 与 sitemap/robots 自动代理到 8787）；或直接访问 `http://localhost:8787` 查看完整 Worker 托管效果。
5. 打开 `http://localhost:8787/admin`（或 5173 端口 `/admin`），用 `.dev.vars` 里的密码登录即可管理内容。

## 后台功能一览

- **概览**：线路、方向、车站数量统计与快捷入口。
- **线路管理**：新增/编辑/删除线路（含颜色取色器与实时色块预览），支持地铁/城际分类、已上线/整理中状态、显示/隐藏开关、上移下移排序（立即保存）。
- **方向管理**：按线路筛选方向卡片，设置标题、分组（如「站站停」「快车」）、音频样式（地铁单音频 / 城际报站到站双音频）、自定义页面别名 `customPath`、启停与排序。
- **车站管理**：
  - 表格内逐行编辑中文/英文站名、过滤关键词 `destination`、音频链接（支持报站/到站双 URL），上下移动/置顶排序；
  - **试听**：点击「试听」直接播放当前行 URL，无需先保存；
  - **批量工具**：从其他方向复制车站（追加/替换）、从旧 JSON URL 一键导入（服务端代抓 `stationRes` 格式数据，避开跨域）、批量粘贴 JSON 或逐行文本 / 上传 `.json` 文件；
  - 批量保存（后端事务式对比增删改并重排顺序），未保存时页面有脏状态提醒。
- **备份与恢复**：一键下载全量 JSON 备份；粘贴或选择备份文件预览统计后确认恢复。

## 环境变量与密钥

### 前端构建期变量（`.env`，参考 `.env.example`）

- `VITE_SITE_URL`：用于构建期注入 Open Graph 绝对地址，默认 `https://broadcaster.waterspo.top`。
- `VITE_API_BASE_URL`：默认同源留空（推荐）。仅前后端分离调试时需要设置。
- `WORKER_DEV_URL`：本地 Vite 代理 `/api`、`/robots.txt`、`/sitemap.xml`、`/llms.txt` 的目标 Worker 地址，默认 `http://localhost:8787`。

### Worker 运行时变量与密钥（`wrangler.toml` / Cloudflare Dashboard）

- `ADMIN_PASSWORD`（**Secret，必填**）：后台管理密码。通过 `npx wrangler secret put ADMIN_PASSWORD` 设置，不要写入 `wrangler.toml` 或提交到仓库。
- `SITE_URL`（可选 var）：公开站点对外域名，例如 `https://broadcaster.waterspo.top`。留空时自动使用请求的 Origin 生成 `sitemap.xml` / `robots.txt` / `llms.txt`。
- `ALLOWED_ORIGINS`（可选 var）：逗号分隔的跨域来源白名单，允许第三方站点跨域调用 `/api/public/*`；默认仅允许同源。

## 首次部署到 Cloudflare（需你确认后手动执行）

仓库中 `wrangler.toml` 的 `database_id` 目前是占位值，首次上线前需要：

```bash
# 1. 登录 Cloudflare（仅需首次）
npx wrangler login

# 2. 创建 D1 数据库，并把输出的真实 database_id 填入 wrangler.toml 的 [[d1_databases]] 中
npx wrangler d1 create gzmtr-broadcast-db

# 3. 远端执行数据库迁移并导入初始线路/方向
pnpm db:migrate:remote
pnpm seed:d1:remote

# 4. 设置后台管理密码（交互式输入）
npx wrangler secret put ADMIN_PASSWORD

# 5. 构建并部署 Worker
pnpm deploy:worker
```

部署后默认地址为 `https://gzmtr-broadcast.<你的子域>.workers.dev`，也可在 Cloudflare Dashboard 给该 Worker 绑定自定义域名。如需自动化部署，仓库已包含 `.github/workflows/deploy-cloudflare-worker.yml`：

- Push / PR 到 `main` 会自动执行 `pnpm check`、`pnpm test`、`pnpm build`（不自动部署）。
- 在 GitHub 仓库 Secrets 配置 `CLOUDFLARE_API_TOKEN` 与 `CLOUDFLARE_ACCOUNT_ID` 后，可通过 Actions 页面手动 `workflow_dispatch` 触发部署（或将仓库 Variable `CF_AUTO_DEPLOY` 设为 `true` 开启推送 main 自动部署）。
- 注意：CI 里的 `wrangler deploy` 不会自动执行 D1 迁移或种子导入，数据库结构变更仍需先手动执行 `pnpm db:migrate:remote`。

## 数据结构与 API

- 公开接口：
  - `GET /api/public/catalog`：返回启用的线路与按线路分组的方向列表（含缓存头与 `version`）。
  - `GET /api/public/directions/:id/stations`：返回该方向启用的车站列表，格式与旧 JSON 完全兼容（`{ stationRes: [{ title, subtitle, destination, src }] }`，城际 `src` 为 `{ approach, arrived }`），并额外返回 `id`、`direction` 等字段。
- 管理接口 `/api/admin/*`（除 `/login`、`/logout` 外均需 `Authorization: Bearer <token>`）：登录会话有效期 7 天，登录失败按 IP 限流，非 GET 请求校验同源 Origin，响应带 `Cache-Control: no-store` 与 `X-Robots-Tag: noindex`。
- 前台数据兜底：首页与线路页优先请求 `/api/public/*`，若接口暂不可用会回退到 `src/data/home-lines.js` 与 `src/data/initial-directions.js` 内置初始快照，保证基础页面可访问。
- 旧链接兼容：原 4 个嵌套路由（`/metro/3/b4`、机场北—海傍直达页、广肇城际旧子路径）已自动重定向到对应线路页或带 `?direction=<id>` 的车站列表页，`/pages/...` 旧路径重定向同样保留。

## 目录说明

- `worker/src/`：Worker 入口、Hono API、认证限流、参数校验、D1 访问层、动态 SEO 文件生成。
- `worker/migrations/`：D1 SQL 迁移脚本（按序号递增命名）。
- `src/pages/admin/`：`/admin` 后台前端（懒加载、独立分包，无公开页头页脚，noindex）。
- `src/api/`：公开目录 API 与后台 API 封装（Token 默认存 `sessionStorage`，勾选「保持登录」则存 `localStorage`）。
- `src/composables/useCatalog.js`：前台共享线路目录状态（模块级单例，API 失败回退初始快照）。
- `src/pages/line-detail.vue`：所有线路（含后台新建线路 `/metro/:slug`）共用的动态方向列表页。
