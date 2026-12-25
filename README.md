# 广州/佛山地铁报站模拟器（gzmtr_broadcaster）

纯 **Vue 3 + Vue Router** 单页应用，使用 **Vite+（`vite-plus` / `vp`）** 统一驱动开发、构建、检查与测试。仅面向 H5 网页端，不再依赖 uni-app。

## 环境要求

- Node.js：`^22.18.0 || ^24.11.0 || >=26.0.0`（已在 `package.json` 的 `engines.node` 中声明，不再额外固定 `.node-version`）
- pnpm：版本见 `package.json` 的 `packageManager` 字段（可通过 `corepack enable` 启用）

## 安装与常用命令

所有命令均使用项目本地依赖，无需全局安装 `vp`：

```bash
pnpm install      # 安装依赖
pnpm dev          # 启动开发服务器（vp dev）
pnpm build        # 生产构建（vp build），产物输出到 dist/
pnpm preview      # 本地预览构建产物（vp preview）
pnpm check        # 格式、Lint 检查（vp check）
pnpm lint         # 单独运行 Oxlint（vp lint）
pnpm fmt          # 单独运行 Oxfmt 格式化（vp fmt）
pnpm test         # 运行单元测试（vp test run）
```

## 环境变量

复制 `.env.example` 为 `.env` 后填写：

- `VITE_SITE_URL`：站点正式域名（不带末尾斜杠），用于生成 `sitemap.xml`、`robots.txt`、`llms.txt` 和 Open Graph 绝对地址；未配置时使用默认 Azure 域名兜底并打印警告。
- `VITE_RESOURCE_BASE_URL`：地铁报站 JSON 资源根地址。
- `VITE_RESOURCE_INTERCITY_BASE_URL`：城际 / 市域报站 JSON 资源根地址。
- `VITE_APN2HB_RESOURCE_URL`：3 号线 B4 机场北—海傍方向完整 JSON 地址。
- `VITE_INDEX_AUTHOR_LINK` / `VITE_INDEX_FORM_LINK`：首页作者主页与投稿表单外链。

## 目录说明

- `public/static/`：站点 Logo、二维码、音频等静态资源，保持 `/static/...` 访问路径不变。
- `public/staticwebapp.config.json`：Azure Static Web Apps 的 history 路由回退、静态资源排除与响应头配置。
- `src/router/route-manifest.js`：18 个页面的路由元数据唯一数据源，路由表与 sitemap/llms 生成共用；使用 `/metro/1`、`/intercity/guangzhou-zhaoqing`、`/stations/metro` 等语义化 Web 路径，旧 `/pages/...` 路径由前端重定向兼容（保留 query 与 hash）。
- `src/components/`：自研轻量组件（统一顶部导航栏、子页面标题区、公告条、方向卡、站点卡片、横向线路图等），图标均为内联 SVG。
- `src/composables/`：`useAudioPlayer`（基于 `HTMLAudioElement`）与 `useStationResource`。
- `src/utils/station-params.js`：通过路由 query 传参与白名单校验，链接刷新、分享不丢参数。
- `vite.config.ts`：从 `vite-plus` 导入 `defineConfig`，配置 `@vitejs/plugin-vue`、路径别名 `@`、SEO 文件生成插件、`lint`、`fmt` 与 `test`。

## SEO / GEO 与部署

- 构建时自动生成 `robots.txt`、`sitemap.xml`、`llms.txt`，同时生成 Cloudflare Pages 兼容的 `_redirects` / `_headers`。
- 顶部导航栏为全站统一的普通 Web 导航布局，子页面显示面包屑与页面标题区；浏览器标题、meta description 随当前路由自动更新，首页保留完整 Open Graph、Twitter Card 与 JSON-LD。
- `.github/workflows/azure-static-web-apps-yellow-smoke-0fff14810.yml` 在 CI 中安装依赖后依次执行 `pnpm check`、`pnpm test`、`pnpm build`，再以 `app_location: "dist"`、`skip_app_build: true` 直接上传 `dist` 预构建产物到 Azure Static Web Apps。


