import { McpServer, ResourceTemplate } from '@modelcontextprotocol/sdk/server/mcp.js'
import { ArticleTheme } from 'types'
import type { IArticle, IUpsertArticleBodyDto } from 'types'
import { z } from 'zod'
import { BlogApiClient } from './blog-client.js'
import type { IBlogMcpConfig } from './config.js'

/** 支持的文章预览主题枚举值 */
const ARTICLE_THEMES = [
  ArticleTheme.DEFAULT,
  ArticleTheme.GITHUB,
  ArticleTheme.VUEPRESS,
  ArticleTheme.MK_CUTE,
  ArticleTheme.SMART_BLUE,
  ArticleTheme.CYANOSIS,
  ArticleTheme.ARKNIGHTS,
] as const

/**
 * 拼接博客前台文章阅读链接
 * @param {string} siteUrl - 博客前台根地址
 * @param {string} articleId - 文章 ID
 * @returns {string} 文章前台访问 URL
 */
function buildArticleUrl(siteUrl: string, articleId: string): string {
  return `${siteUrl}/archives/article?articleId=${encodeURIComponent(articleId)}`
}

/**
 * 拼接工具成功返回的 JSON 文本响应
 * @param {unknown} payload - 待序列化的结构化数据
 * @returns {{ content: Array<{ type: 'text'; text: string }> }} MCP 工具文本响应
 */
function jsonTextResult(payload: unknown): { content: Array<{ type: 'text'; text: string }> } {
  return {
    content: [
      {
        type: 'text',
        text: JSON.stringify(payload, null, 2),
      },
    ],
  }
}

/**
 * 构造统一的工具执行异常返回
 * @param {unknown} error - 捕获到的异常对象
 * @returns {{ isError: true; content: Array<{ type: 'text'; text: string }> }} MCP 错误响应
 */
function errorResult(error: unknown): { isError: true; content: Array<{ type: 'text'; text: string }> } {
  const message = error instanceof Error ? error.message : String(error)
  return {
    isError: true,
    content: [
      {
        type: 'text',
        text: message,
      },
    ],
  }
}

/**
 * 将文章实体裁剪为列表展示用的精简摘要对象（不包含正文）
 * @param {IArticle} article - 完整或部分文章实体
 * @param {string} siteUrl - 博客前台根地址
 * @returns {Record<string, unknown>} 精简文章信息
 */
function toArticleSummary(article: IArticle, siteUrl: string): Record<string, unknown> {
  return {
    id: article.id,
    name: article.name,
    status: article.status ? 'published' : 'draft',
    abstract: article.abstract || '',
    pageView: article.pageView ?? 0,
    articleType: article.articleType
      ? { id: article.articleType.id, name: article.articleType.name }
      : { id: article.articleTypeId },
    tags: article.tags?.map(tag => ({ id: tag.id, name: tag.name })) ?? [],
    createdAt: article.createdAt,
    updatedAt: article.updatedAt,
    url: buildArticleUrl(siteUrl, article.id),
  }
}

/**
 * 注册博客只读检索类工具（所有模式均启用）
 * @param {McpServer} server - MCP Server 实例
 * @param {BlogApiClient} client - 博客 API 客户端
 * @param {IBlogMcpConfig} config - MCP 运行配置
 * @returns {void} 无
 */
function registerReadonlyTools(
  server: McpServer,
  client: BlogApiClient,
  config: IBlogMcpConfig,
): void {
  server.registerTool(
    'search_articles',
    {
      title: '全文搜索已发布文章',
      description: '按关键词全文搜索已发布博客文章的标题、摘要与正文，返回匹配片段与文章链接（不包含完整正文，需阅读全文请继续调用 get_article）。',
      inputSchema: {
        keyword: z.string().trim().min(1).describe('搜索关键词，多个关键词以空格分隔'),
        page: z.number().int().min(1).default(1).describe('页码，从 1 开始'),
        pageSize: z.number().int().min(1).max(20).default(10).describe('每页条数，最大 20'),
      },
    },
    async ({ keyword, page, pageSize }) => {
      try {
        const res = await client.searchArticles({ keyword, page, pageSize })
        return jsonTextResult({
          total: res.total,
          page: res.page,
          pageSize: res.pageSize,
          items: res.data.map(item => ({
            id: item.id,
            name: item.name,
            matchField: item.matchField,
            snippet: item.snippet,
            createdAt: item.createdAt,
            url: buildArticleUrl(config.siteUrl, item.id),
          })),
        })
      }
      catch (error) {
        return errorResult(error)
      }
    },
  )

  server.registerTool(
    'list_articles',
    {
      title: '列出博客文章',
      description: '按发布状态与排序方式分页列出文章精简清单（不返回正文）。只读模式下仅返回已发布文章；管理模式下可查看草稿。',
      inputSchema: {
        status: z.enum(['all', 'published', 'draft']).default('published').describe('文章状态筛选：all 全部 / published 已发布 / draft 草稿'),
        orderBy: z.enum(['latest', 'popular']).default('latest').describe('排序方式：latest 最新发布 / popular 阅读量最高'),
        page: z.number().int().min(1).default(1).describe('页码，从 1 开始'),
        pageSize: z.number().int().min(1).max(50).default(15).describe('每页条数，最大 50'),
      },
    },
    async ({ status, orderBy, page, pageSize }) => {
      try {
        // 只读模式下强制只查已发布文章，避免暴露未公开草稿
        const effectiveStatus = config.mode === 'readonly' ? 'published' : status
        const where = effectiveStatus === 'all'
          ? undefined
          : { status: effectiveStatus === 'published' }
        const order = orderBy === 'popular'
          ? { pageView: 'DESC' as const, createdAt: 'DESC' as const }
          : { createdAt: 'DESC' as const }

        const res = await client.queryArticles({
          where,
          select: {
            id: true,
            name: true,
            abstract: true,
            status: true,
            pageView: true,
            articleTypeId: true,
            createdAt: true,
            updatedAt: true,
          },
          relations: {
            articleType: true,
            tags: true,
          },
          pagination: { page, pageSize },
          order,
        })

        return jsonTextResult({
          mode: config.mode,
          total: res.total,
          page: res.page,
          pageSize: res.pageSize,
          items: res.data.map(item => toArticleSummary(item, config.siteUrl)),
        })
      }
      catch (error) {
        return errorResult(error)
      }
    },
  )

  server.registerTool(
    'get_article',
    {
      title: '获取文章完整内容',
      description: '根据 articleId 获取单篇文章的完整 Markdown 正文、摘要、标签、阅读量与元信息。',
      inputSchema: {
        articleId: z.string().trim().min(1).describe('文章 ID'),
      },
    },
    async ({ articleId }) => {
      try {
        const article = await client.getArticleDetail(articleId)
        return jsonTextResult({
          ...toArticleSummary(article, config.siteUrl),
          cover: article.cover || '',
          theme: article.theme || ArticleTheme.DEFAULT,
          content: article.content,
        })
      }
      catch (error) {
        return errorResult(error)
      }
    },
  )

  server.registerTool(
    'list_taxonomy',
    {
      title: '列出全部分类与标签',
      description: '获取博客现有的全部文章分类（articleType）与标签（tag）及其 ID。创建或更新文章前建议先调用此工具，优先复用已有分类与标签。',
    },
    async () => {
      try {
        const [types, tags] = await Promise.all([
          client.listArticleTypes(),
          client.listArticleTags(),
        ])
        return jsonTextResult({
          types: types.map(item => ({ id: item.id, name: item.name, desc: item.desc || '' })),
          tags: tags.map(item => ({ id: item.id, name: item.name, desc: item.desc || '' })),
        })
      }
      catch (error) {
        return errorResult(error)
      }
    },
  )

  server.registerTool(
    'get_blog_stats',
    {
      title: '获取博客运营统计',
      description: '聚合博客文章、分类、标签总量，以及阅读量最高的 Top 5 热门文章和最近更新的 5 篇文章。',
    },
    async () => {
      try {
        const baseWhere = config.mode === 'readonly' ? { status: true } : undefined
        const [counts, topRes, recentRes] = await Promise.all([
          client.getBlogCounts(),
          client.queryArticles({
            where: baseWhere,
            select: {
              id: true,
              name: true,
              status: true,
              pageView: true,
              createdAt: true,
            },
            pagination: { page: 1, pageSize: 5 },
            order: { pageView: 'DESC' },
          }),
          client.queryArticles({
            where: baseWhere,
            select: {
              id: true,
              name: true,
              status: true,
              pageView: true,
              createdAt: true,
              updatedAt: true,
            },
            pagination: { page: 1, pageSize: 5 },
            order: { updatedAt: 'DESC' },
          }),
        ])

        return jsonTextResult({
          mode: config.mode,
          counts,
          topArticles: topRes.data.map(item => ({
            id: item.id,
            name: item.name,
            status: item.status ? 'published' : 'draft',
            pageView: item.pageView ?? 0,
            url: buildArticleUrl(config.siteUrl, item.id),
          })),
          recentArticles: recentRes.data.map(item => ({
            id: item.id,
            name: item.name,
            status: item.status ? 'published' : 'draft',
            pageView: item.pageView ?? 0,
            updatedAt: item.updatedAt,
            url: buildArticleUrl(config.siteUrl, item.id),
          })),
        })
      }
      catch (error) {
        return errorResult(error)
      }
    },
  )
}

/**
 * 注册博客写作与运维管理类工具（仅在 admin 模式且已配置 Token 时启用）
 * @param {McpServer} server - MCP Server 实例
 * @param {BlogApiClient} client - 博客 API 客户端
 * @param {IBlogMcpConfig} config - MCP 运行配置
 * @returns {void} 无
 */
function registerAdminTools(
  server: McpServer,
  client: BlogApiClient,
  config: IBlogMcpConfig,
): void {
  server.registerTool(
    'create_article_draft',
    {
      title: '创建博客文章草稿',
      description: '创建一篇新的博客文章并强制保存为草稿（status: false），不会直接发布到线上。调用前请先调用 list_taxonomy 获取有效的 articleTypeId 和 tagIds。',
      inputSchema: {
        name: z.string().trim().min(1).describe('文章标题'),
        articleTypeId: z.string().trim().min(1).describe('文章分类 ID（从 list_taxonomy 获取）'),
        abstract: z.string().trim().min(1).describe('文章摘要（建议 80~160 字）'),
        content: z.string().trim().min(1).describe('Markdown 格式文章正文'),
        tagIds: z.array(z.string().trim().min(1)).default([]).describe('关联标签 ID 列表'),
        cover: z.string().trim().optional().describe('可选文章封面图 URL'),
        theme: z.enum(ARTICLE_THEMES).default(ArticleTheme.DEFAULT).describe('Markdown 预览主题'),
      },
    },
    async ({ name, articleTypeId, abstract, content, tagIds, cover, theme }) => {
      try {
        const body: IUpsertArticleBodyDto = {
          name,
          articleTypeId,
          abstract,
          content,
          tagIds,
          status: false,
          theme,
          ...(cover ? { cover } : {}),
        }
        const articleId = await client.createArticle(body)
        return jsonTextResult({
          articleId,
          status: 'draft',
          message: '草稿创建成功，当前为未发布状态，确认无误后可调用 set_article_publish_status 发布上线',
          previewUrl: buildArticleUrl(config.siteUrl, articleId),
          ...(config.adminUrl ? { adminUrl: config.adminUrl } : {}),
        })
      }
      catch (error) {
        return errorResult(error)
      }
    },
  )

  server.registerTool(
    'update_article',
    {
      title: '更新博客文章',
      description: '局部更新指定文章的标题、摘要、正文、分类、标签、封面或主题。未传入的字段会自动保留原文章内容。',
      inputSchema: {
        articleId: z.string().trim().min(1).describe('要更新的文章 ID'),
        name: z.string().trim().min(1).optional().describe('新文章标题'),
        articleTypeId: z.string().trim().min(1).optional().describe('新分类 ID'),
        abstract: z.string().trim().min(1).optional().describe('新文章摘要'),
        content: z.string().trim().min(1).optional().describe('新 Markdown 正文'),
        tagIds: z.array(z.string().trim().min(1)).optional().describe('新标签 ID 列表（传入时覆盖原标签）'),
        cover: z.string().trim().optional().describe('新封面图 URL'),
        theme: z.enum(ARTICLE_THEMES).optional().describe('新预览主题'),
        status: z.boolean().optional().describe('是否发布（true 发布 / false 草稿；未传则保持原状态）'),
      },
    },
    async ({ articleId, name, articleTypeId, abstract, content, tagIds, cover, theme, status }) => {
      try {
        const existing = await client.getArticleDetail(articleId)
        const existingTagIds = existing.tags?.map(tag => tag.id) ?? []

        const body: IUpsertArticleBodyDto = {
          name: name ?? existing.name,
          articleTypeId: articleTypeId ?? existing.articleTypeId,
          abstract: abstract ?? existing.abstract,
          content: content ?? existing.content,
          tagIds: tagIds ?? existingTagIds,
          status: status ?? existing.status,
          theme: theme ?? existing.theme ?? ArticleTheme.DEFAULT,
          cover: cover ?? existing.cover,
        }

        await client.updateArticle(articleId, body)
        return jsonTextResult({
          articleId,
          status: body.status ? 'published' : 'draft',
          message: '文章更新成功',
          url: buildArticleUrl(config.siteUrl, articleId),
        })
      }
      catch (error) {
        return errorResult(error)
      }
    },
  )

  server.registerTool(
    'set_article_publish_status',
    {
      title: '切换文章发布状态',
      description: '显式将一篇或多篇文章设为已发布（published=true）或下架为草稿（published=false）。',
      inputSchema: {
        ids: z.array(z.string().trim().min(1)).min(1).describe('文章 ID 列表'),
        published: z.boolean().describe('true 表示发布上线，false 表示下架为草稿'),
      },
    },
    async ({ ids, published }) => {
      try {
        const affected = await client.changeArticleStatus({ ids, status: published })
        return jsonTextResult({
          ids,
          status: published ? 'published' : 'draft',
          affected,
          message: published ? '文章已发布上线' : '文章已转为草稿',
        })
      }
      catch (error) {
        return errorResult(error)
      }
    },
  )

  server.registerTool(
    'create_taxonomy_item',
    {
      title: '创建文章分类或标签',
      description: '当现有分类或标签无法满足需求时，新增一个文章分类（type）或标签（tag）。建议先调用 list_taxonomy 确认不存在同名项。',
      inputSchema: {
        kind: z.enum(['type', 'tag']).describe('创建类型：type 文章分类 / tag 文章标签'),
        name: z.string().trim().min(1).describe('分类或标签名称'),
        desc: z.string().trim().optional().describe('可选描述说明'),
      },
    },
    async ({ kind, name, desc }) => {
      try {
        const body = desc ? { name, desc } : { name }
        const id = kind === 'type'
          ? await client.createArticleType(body)
          : await client.createArticleTag(body)

        return jsonTextResult({
          kind,
          id,
          name,
          message: kind === 'type' ? '文章分类创建成功' : '文章标签创建成功',
        })
      }
      catch (error) {
        return errorResult(error)
      }
    },
  )

  server.registerTool(
    'generate_article_abstract',
    {
      title: 'AI 生成文章摘要',
      description: '调用博客后端 AI 摘要接口，根据输入的 Markdown 正文自动生成适合阅读与 SEO 的摘要文案。',
      inputSchema: {
        content: z.string().trim().min(1).describe('Markdown 文章正文内容'),
      },
    },
    async ({ content }) => {
      try {
        const abstract = await client.generateAbstract({ content })
        return jsonTextResult({
          abstract,
        })
      }
      catch (error) {
        return errorResult(error)
      }
    },
  )
}

/**
 * 注册博客只读上下文资源（Resources）
 * @param {McpServer} server - MCP Server 实例
 * @param {BlogApiClient} client - 博客 API 客户端
 * @param {IBlogMcpConfig} config - MCP 运行配置
 * @returns {void} 无
 */
function registerResources(
  server: McpServer,
  client: BlogApiClient,
  config: IBlogMcpConfig,
): void {
  server.registerResource(
    'blog-taxonomy',
    'blog://taxonomy',
    {
      title: '博客分类与标签字典',
      description: '当前博客所有的文章分类与标签列表（JSON 格式）',
      mimeType: 'application/json',
    },
    async (uri) => {
      const [types, tags] = await Promise.all([
        client.listArticleTypes(),
        client.listArticleTags(),
      ])
      return {
        contents: [
          {
            uri: uri.href,
            mimeType: 'application/json',
            text: JSON.stringify({ types, tags }, null, 2),
          },
        ],
      }
    },
  )

  server.registerResource(
    'recent-articles',
    'blog://articles/recent',
    {
      title: '最近文章索引',
      description: '最近 20 篇博客文章的精简目录（JSON 格式）',
      mimeType: 'application/json',
    },
    async (uri) => {
      const res = await client.queryArticles({
        where: config.mode === 'readonly' ? { status: true } : undefined,
        select: {
          id: true,
          name: true,
          abstract: true,
          status: true,
          pageView: true,
          createdAt: true,
          updatedAt: true,
        },
        relations: {
          articleType: true,
          tags: true,
        },
        pagination: { page: 1, pageSize: 20 },
        order: { createdAt: 'DESC' },
      })
      return {
        contents: [
          {
            uri: uri.href,
            mimeType: 'application/json',
            text: JSON.stringify(
              res.data.map(item => toArticleSummary(item, config.siteUrl)),
              null,
              2,
            ),
          },
        ],
      }
    },
  )

  server.registerResource(
    'article-markdown',
    new ResourceTemplate('blog://articles/{articleId}', { list: undefined }),
    {
      title: '单篇文章 Markdown 原文',
      description: '按文章 ID 读取完整 Markdown 正文与基础元信息',
      mimeType: 'text/markdown',
    },
    async (uri, variables) => {
      const rawId = variables.articleId
      const articleId = Array.isArray(rawId) ? rawId[0] : rawId
      const article = await client.getArticleDetail(articleId)
      const header = [
        `# ${article.name}`,
        '',
        article.abstract ? `> 摘要：${article.abstract}` : '',
        '',
      ]
        .filter(Boolean)
        .join('\n')

      return {
        contents: [
          {
            uri: uri.href,
            mimeType: 'text/markdown',
            text: `${header}\n${article.content || ''}`,
          },
        ],
      }
    },
  )
}

/**
 * 注册固化个人写作与运维工作流的 Prompt 模板
 * @param {McpServer} server - MCP Server 实例
 * @returns {void} 无
 */
function registerPrompts(server: McpServer): void {
  server.registerPrompt(
    'draft-tech-post',
    {
      title: '起草技术博客草稿',
      description: '根据主题或聊天记录梳理结构化技术文章，匹配已有分类标签并保存为草稿',
      argsSchema: {
        topic: z.string().describe('文章主题、技术关键词或需要整理的素材说明'),
      },
    },
    ({ topic }) => ({
      messages: [
        {
          role: 'user',
          content: {
            type: 'text',
            text: [
              `请围绕「${topic}」帮我整理并起草一篇技术博客文章草稿，按以下步骤执行：`,
              '1. 先调用 `list_taxonomy` 查看现有文章分类与标签，优先复用已有分类和标签；如确有必要再调用 `create_taxonomy_item`。',
              '2. 如需参考站内已有风格或相关文章，可调用 `search_articles` 检索相关历史文章。',
              '3. 撰写结构清晰、代码示例完整且排版规范的 Markdown 正文，并编写 80~150 字适合 SEO 的摘要（也可调用 `generate_article_abstract` 生成后润色）。',
              '4. 调用 `create_article_draft` 将文章保存为草稿，最后向我汇报草稿 ID、所选分类/标签与预览链接。',
            ].join('\n'),
          },
        },
      ],
    }),
  )

  server.registerPrompt(
    'polish-article',
    {
      title: '润色已有博客文章',
      description: '拉取指定文章正文，进行技术准确性检查、结构排版优化与摘要润色',
      argsSchema: {
        articleId: z.string().describe('需要润色的文章 ID'),
      },
    },
    ({ articleId }) => ({
      messages: [
        {
          role: 'user',
          content: {
            type: 'text',
            text: [
              `请读取文章 ID 为「${articleId}」的博客内容并完成润色：`,
              '1. 调用 `get_article` 获取文章完整正文与元信息。',
              '2. 检查 Markdown 结构层级、代码示例可读性、错别字与语句通顺度，并优化摘要以便于 SEO 展示。',
              '3. 先向我展示主要修改点与润色后的摘要，经我确认后再调用 `update_article` 写回（保持原有发布状态）。',
            ].join('\n'),
          },
        },
      ],
    }),
  )

  server.registerPrompt(
    'blog-ops-report',
    {
      title: '生成博客运维巡检简报',
      description: '汇总当前文章/分类/标签总量、热门文章排行与草稿待办情况',
    },
    () => ({
      messages: [
        {
          role: 'user',
          content: {
            type: 'text',
            text: [
              '请对当前博客做一次内容与运维巡检，并输出中文简报：',
              '1. 调用 `get_blog_stats` 获取全站基础统计、Top 5 热门文章和最近更新。',
              '2. 调用 `list_articles` 检查是否存在未发布的草稿（`status: "draft"`，若当前为只读模式则跳过草稿检查）。',
              '3. 汇总输出：内容规模概览、热门主题趋势分析、待发布草稿清单（如有）及后续更新建议。',
            ].join('\n'),
          },
        },
      ],
    }),
  )
}

/**
 * 创建并初始化个人博客 MCP Server 实例
 * @param {IBlogMcpConfig} config - MCP 服务配置
 * @param {BlogApiClient} [client] - 可选自定义 API 客户端（便于单测注入 Mock）
 * @returns {McpServer} 已注册完 Tools / Resources / Prompts 的 MCP Server
 */
export function createBlogMcpServer(
  config: IBlogMcpConfig,
  client: BlogApiClient = new BlogApiClient(config),
): McpServer {
  const server = new McpServer({
    name: 'blog-mcp',
    version: '1.0.0',
  })

  registerReadonlyTools(server, client, config)

  if (config.mode === 'admin' && config.token)
    registerAdminTools(server, client, config)

  registerResources(server, client, config)
  registerPrompts(server)

  return server
}
