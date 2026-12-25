import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js'
import { ArticleTheme } from 'types'
import type { IArticle } from 'types'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { BlogApiClient } from './blog-client.js'
import type { IBlogMcpConfig } from './config.js'
import { createBlogMcpServer } from './server.js'

const adminConfig: IBlogMcpConfig = {
  apiBaseUrl: 'https://www.zyz01.top/api',
  token: 'admin-token',
  mode: 'admin',
  siteUrl: 'https://www.zyz01.top',
  timeoutMs: 5000,
}

const readonlyConfig: IBlogMcpConfig = {
  apiBaseUrl: 'https://www.zyz01.top/api',
  mode: 'readonly',
  siteUrl: 'https://www.zyz01.top',
  timeoutMs: 5000,
}

function createMockClient() {
  const sampleArticle: IArticle = {
    id: 'art-1',
    name: '旧文章标题',
    articleTypeId: 'type-1',
    articleType: {
      id: 'type-1',
      name: '工程化',
      createdAt: new Date('2026-01-01'),
      updatedAt: new Date('2026-01-01'),
    },
    abstract: '旧摘要',
    content: '# 旧正文',
    status: true,
    theme: ArticleTheme.GITHUB,
    pageView: 120,
    tags: [
      {
        id: 'tag-1',
        name: 'MCP',
        createdAt: new Date('2026-01-01'),
        updatedAt: new Date('2026-01-01'),
      },
    ],
    createdAt: new Date('2026-01-01'),
    updatedAt: new Date('2026-01-02'),
  }

  return {
    searchArticles: vi.fn().mockResolvedValue({
      page: 1,
      pageSize: 10,
      total: 1,
      data: [{ id: 'art-1', name: '旧文章标题', createdAt: new Date('2026-01-01'), snippet: '片段', matchField: 'name' }],
    }),
    queryArticles: vi.fn().mockResolvedValue({
      page: 1,
      pageSize: 15,
      total: 1,
      data: [sampleArticle],
    }),
    getArticleDetail: vi.fn().mockResolvedValue(sampleArticle),
    getBlogCounts: vi.fn().mockResolvedValue([
      { name: '文章', count: 10 },
      { name: '分类', count: 3 },
      { name: '标签', count: 8 },
    ]),
    listArticleTypes: vi.fn().mockResolvedValue([sampleArticle.articleType]),
    listArticleTags: vi.fn().mockResolvedValue(sampleArticle.tags),
    createArticle: vi.fn().mockResolvedValue('art-new-1'),
    updateArticle: vi.fn().mockResolvedValue('art-1'),
    changeArticleStatus: vi.fn().mockResolvedValue(1),
    createArticleType: vi.fn().mockResolvedValue('type-2'),
    createArticleTag: vi.fn().mockResolvedValue('tag-2'),
    generateAbstract: vi.fn().mockResolvedValue('AI 生成摘要'),
  }
}

describe('Blog MCP Server', () => {
  const cleanups: Array<() => Promise<void>> = []

  afterEach(async () => {
    while (cleanups.length) {
      const fn = cleanups.pop()
      if (fn)
        await fn()
    }
  })

  async function connectClient(config: IBlogMcpConfig, mockClient: ReturnType<typeof createMockClient>) {
    const server = createBlogMcpServer(config, mockClient as unknown as BlogApiClient)
    const client = new Client({ name: 'test-client', version: '1.0.0' })
    const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair()

    await Promise.all([
      server.connect(serverTransport),
      client.connect(clientTransport),
    ])

    cleanups.push(async () => {
      await client.close()
      await server.close()
    })

    return client
  }

  it('readonly 模式下不暴露任何写操作工具，且强制只查已发布文章', async () => {
    const mockClient = createMockClient()
    const client = await connectClient(readonlyConfig, mockClient)

    const { tools } = await client.listTools()
    const toolNames = tools.map(tool => tool.name)

    expect(toolNames).toEqual([
      'search_articles',
      'list_articles',
      'get_article',
      'list_taxonomy',
      'get_blog_stats',
    ])

    await client.callTool({
      name: 'list_articles',
      arguments: { status: 'draft', orderBy: 'latest', page: 1, pageSize: 10 },
    })
    expect(mockClient.queryArticles).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { status: true },
      }),
    )
  })

  it('admin 模式完整注册写作工具，create_article_draft 强制 status 为 false', async () => {
    const mockClient = createMockClient()
    const client = await connectClient(adminConfig, mockClient)

    const { tools } = await client.listTools()
    const toolNames = tools.map(tool => tool.name)
    expect(toolNames).toContain('create_article_draft')
    expect(toolNames).toContain('update_article')
    expect(toolNames).toContain('set_article_publish_status')
    expect(toolNames).toContain('create_taxonomy_item')
    expect(toolNames).toContain('generate_article_abstract')

    const callRes = await client.callTool({
      name: 'create_article_draft',
      arguments: {
        name: 'MCP 实战',
        articleTypeId: 'type-1',
        abstract: '基于 MCP SDK 搭建个人博客助手',
        content: '# MCP 实战',
        tagIds: ['tag-1'],
      },
    })

    expect(mockClient.createArticle).toHaveBeenCalledWith({
      name: 'MCP 实战',
      articleTypeId: 'type-1',
      abstract: '基于 MCP SDK 搭建个人博客助手',
      content: '# MCP 实战',
      tagIds: ['tag-1'],
      status: false,
      theme: ArticleTheme.DEFAULT,
    })

    const content = callRes.content as Array<{ type: string; text: string }>
    expect(JSON.parse(content[0].text)).toMatchObject({
      articleId: 'art-new-1',
      status: 'draft',
    })
  })

  it('update_article 支持局部更新并保留未传入的原文章字段', async () => {
    const mockClient = createMockClient()
    const client = await connectClient(adminConfig, mockClient)

    await client.callTool({
      name: 'update_article',
      arguments: {
        articleId: 'art-1',
        name: '新文章标题',
      },
    })

    expect(mockClient.getArticleDetail).toHaveBeenCalledWith('art-1')
    expect(mockClient.updateArticle).toHaveBeenCalledWith('art-1', {
      name: '新文章标题',
      articleTypeId: 'type-1',
      abstract: '旧摘要',
      content: '# 旧正文',
      tagIds: ['tag-1'],
      status: true,
      theme: ArticleTheme.GITHUB,
      cover: undefined,
    })
  })

  it('get_blog_stats 正确聚合统计与热门文章数据', async () => {
    const mockClient = createMockClient()
    const client = await connectClient(adminConfig, mockClient)

    const res = await client.callTool({
      name: 'get_blog_stats',
      arguments: {},
    })

    const content = res.content as Array<{ type: string; text: string }>
    const parsed = JSON.parse(content[0].text)
    expect(parsed.counts).toHaveLength(3)
    expect(parsed.topArticles[0]).toMatchObject({
      id: 'art-1',
      pageView: 120,
    })
  })
})
