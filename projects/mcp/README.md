# blog-mcp — 个人博客写作与运维 MCP 助手

基于 `@modelcontextprotocol/sdk` 构建的 Monorepo 子包，支持在 **Cursor / Claude Desktop / Antigravity** 等 MCP 客户端中直接检索博客内容、起草草稿、更新文章、管理发布状态及巡检博客数据。

## 1. 构建

在仓库根目录执行：

```bash
pnpm install
pnpm --filter blog-mcp build
```

编译产物位于 `projects/mcp/dist/index.js`。

## 2. 环境变量说明

| 变量名 | 必填 | 默认值 | 说明 |
| :-- | :-- | :-- | :-- |
| `BLOG_API_BASE` | 否 | `https://www.zyz01.top/api` | 博客后端 API 根地址（本地调试可设为 `http://localhost:3000` 或对应端口） |
| `BLOG_MCP_TOKEN` | 写操作必填 | - | 管理员登录后的 Bearer Token（不带 `Bearer ` 前缀） |
| `BLOG_MCP_MODE` | 否 | 有 Token 时 `admin`，无 Token 时 `readonly` | 强制指定模式：`readonly`（仅注册只读工具）或 `admin`（启用写作与管理工具） |
| `BLOG_SITE_URL` | 否 | `https://www.zyz01.top` | 前台站点根地址，用于拼接返回给 AI 的文章阅读链接 |
| `BLOG_ADMIN_URL` | 否 | - | 可选管理后台地址，创建草稿后一并提示 |
| `BLOG_REQUEST_TIMEOUT_MS` | 否 | `15000` | 接口请求超时时间（毫秒） |

## 3. MCP 客户端配置示例

将以下配置添加到你的 MCP 客户端配置（如 `mcpServers`）中，替换路径与 `BLOG_MCP_TOKEN` 即可使用：

```json
{
  "mcpServers": {
    "blog-assistant": {
      "command": "node",
      "args": [
        "/Users/zhangyuzhu/Desktop/code/project/Nodejs/blogs/projects/mcp/dist/index.js"
      ],
      "env": {
        "BLOG_API_BASE": "https://www.zyz01.top/api",
        "BLOG_SITE_URL": "https://www.zyz01.top",
        "BLOG_MCP_MODE": "admin",
        "BLOG_MCP_TOKEN": "替换为你的管理员JWT_Token"
      }
    }
  }
}
```

> 若仅需对外或只读检索，删除 `BLOG_MCP_TOKEN` 并将 `BLOG_MCP_MODE` 设为 `readonly` 即可，此时所有写作/修改状态工具均不会注册。

## 4. 已提供能力清单

### Tools

- **只读检索（所有模式可用）**
  - `search_articles`：关键词全文搜索已发布文章，返回匹配片段与链接
  - `list_articles`：按发布状态、排序（最新 / 最热）分页列出文章精简清单
  - `get_article`：按 ID 获取完整 Markdown 正文与元信息
  - `list_taxonomy`：列出全部分类与标签 ID（写作前优先调用以复用现有标签）
  - `get_blog_stats`：汇总文章/分类/标签计数、Top 5 热门文章与最近更新
- **写作与运维（仅 `admin` 模式且配置 `BLOG_MCP_TOKEN` 时启用）**
  - `create_article_draft`：新建文章并强制保存为草稿（`status: false`）
  - `update_article`：局部更新文章（自动读取并保留未传入字段）
  - `set_article_publish_status`：显式发布或下架文章
  - `create_taxonomy_item`：新增文章分类或标签
  - `generate_article_abstract`：调用后端 AI 接口生成文章摘要

### Resources

- `blog://taxonomy`：博客全部分类与标签字典（JSON）
- `blog://articles/recent`：最近 20 篇文章索引（JSON）
- `blog://articles/{articleId}`：指定文章完整 Markdown 原文

### Prompts

- `draft-tech-post`：起草技术博客草稿工作流
- `polish-article`：润色已有文章与 SEO 摘要工作流
- `blog-ops-report`：生成博客运营巡检中文简报
