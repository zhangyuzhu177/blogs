# 一个简约而优雅的个人博客
本项目采用 Monorepo 架构进行开发，统一管理多个模块
- 前端技术栈：Vue 3 + TypeScript + Quasar + UnoCSS
- 后端技术栈：Node.js + NestJS + MySQL + Redis

线上地址：https://www.zyz01.top

## 站内全文搜索

- 点击导航栏搜索按钮，搜索已发布文章的标题、摘要和正文。
- 支持中文、英文和特殊字符；多个关键词以空格分隔，所有关键词都需命中，英文忽略大小写。
- 结果按相关度排序，优先展示标题命中，包含关键词附近的正文或摘要片段，并高亮关键词；每页 10 条。
- 文章搜索接口：`POST /article/entities/search`，请求体为 `{ "keyword": "Vue 搜索", "page": 1, "pageSize": 10 }`。
- 使用现有 MySQL 字段直接检索，无需数据库迁移或外部搜索服务；文章量较大时可进一步接入全文索引。

搜索测试：`pnpm --filter client test`、`pnpm --filter server test --runInBand --testPathPattern='article-search|search-snippet'`。
