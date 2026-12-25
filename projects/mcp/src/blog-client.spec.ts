import { describe, expect, it, vi } from 'vitest'
import { BlogApiClient } from './blog-client.js'
import type { IBlogMcpConfig } from './config.js'

const baseConfig: IBlogMcpConfig = {
  apiBaseUrl: 'https://www.zyz01.top/api',
  token: 'test-jwt-token',
  mode: 'admin',
  siteUrl: 'https://www.zyz01.top',
  timeoutMs: 5000,
}

describe('BlogApiClient', () => {
  it('正常解包 NestJS 响应信封并在请求中携带 Bearer Token', async () => {
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(JSON.stringify({ status: 200, data: [{ id: 't1', name: '前端' }] }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    )

    const client = new BlogApiClient(baseConfig, fetchMock)
    const types = await client.listArticleTypes()

    expect(types).toEqual([{ id: 't1', name: '前端' }])
    expect(fetchMock).toHaveBeenCalledTimes(1)
    const [url, init] = fetchMock.mock.calls[0]
    expect(url).toBe('https://www.zyz01.top/api/article/type/list')
    expect((init?.headers as Record<string, string>).Authorization).toBe('Bearer test-jwt-token')
  })

  it('未配置 Token 时直接拦截写操作而不发出网络请求', async () => {
    const fetchMock = vi.fn<typeof fetch>()
    const readonlyClient = new BlogApiClient({ ...baseConfig, token: undefined, mode: 'readonly' }, fetchMock)

    await expect(
      readonlyClient.createArticle({
        name: '测试文章',
        articleTypeId: 'type-1',
        abstract: '摘要',
        content: '正文',
        status: false,
        tagIds: [],
      }),
    ).rejects.toThrow('BLOG_MCP_TOKEN')
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('处理 401 鉴权失败与服务端业务错误文案', async () => {
    const fetchMock = vi.fn<typeof fetch>()
      .mockResolvedValueOnce(new Response(JSON.stringify({ message: 'Unauthorized' }), { status: 401 }))
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({ detail: [{ message: '文章标题已存在' }] }),
          { status: 400 },
        ),
      )

    const client = new BlogApiClient(baseConfig, fetchMock)

    await expect(client.getArticleDetail('a1')).rejects.toThrow('鉴权失败（HTTP 401）')
    await expect(client.getArticleDetail('a2')).rejects.toThrow('文章标题已存在')
  })

  it('正确解析 SSE 流式 AI 摘要响应', async () => {
    const sseBody = [
      'data: {"content":"第一段"}',
      '',
      'data: {"content":"摘要内容"}',
      '',
      'data: [DONE]',
      '',
    ].join('\n')

    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(sseBody, {
        status: 200,
        headers: { 'Content-Type': 'text/event-stream' },
      }),
    )

    const client = new BlogApiClient(baseConfig, fetchMock)
    const abstract = await client.generateAbstract({ content: '# 正文' })
    expect(abstract).toBe('第一段摘要内容')
  })
})
