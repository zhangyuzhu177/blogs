import type {
  IArticle,
  IArticleCount,
  IArticleSearchResult,
  IArticleTag,
  IArticleType,
  IChangeStatusBodyDto,
  ICreateAbstractBodyDto,
  IQueryDto,
  IQueryPaginatedResData,
  ISearchArticleBodyDto,
  IUpsertArticleBodyDto,
  IUpsertArticleTagBodyDto,
  IUpsertArticleTypeBodyDto,
} from 'types'
import type { IBlogMcpConfig } from './config.js'

/** 后端统一响应信封结构 */
interface IApiEnvelope<T> {
  status?: number
  data?: T
  message?: string
  detail?: unknown
}

/**
 * 提取后端返回的错误说明文本
 * @param {IApiEnvelope<unknown> | null} payload - 解析后的 JSON 响应体
 * @param {number} statusCode - HTTP 状态码
 * @returns {string} 可读错误文案
 */
function extractErrorMessage(payload: IApiEnvelope<unknown> | null, statusCode: number): string {
  if (statusCode === 401 || statusCode === 403)
    return `鉴权失败（HTTP ${statusCode}），请检查环境变量 BLOG_MCP_TOKEN 是否有效或具备对应权限`

  if (payload?.detail) {
    if (Array.isArray(payload.detail)) {
      const messages = payload.detail
        .map(item => (typeof item === 'object' && item !== null && 'message' in item ? String((item as { message: unknown }).message) : ''))
        .filter(Boolean)
      if (messages.length)
        return messages.join('；')
    }
    if (typeof payload.detail === 'string')
      return payload.detail
  }

  if (payload?.message)
    return payload.message

  return `请求博客接口失败（HTTP ${statusCode}）`
}

/**
 * 博客后端 HTTP 客户端，封装文章、分类、标签与 AI 摘要接口
 */
export class BlogApiClient {
  private readonly _config: IBlogMcpConfig
  private readonly _fetchImpl: typeof fetch

  /**
   * 构造博客 API 客户端实例
   * @param {IBlogMcpConfig} config - MCP 服务配置
   * @param {typeof fetch} [fetchImpl=fetch] - 可替换的 fetch 实现（用于单元测试）
   */
  constructor(config: IBlogMcpConfig, fetchImpl: typeof fetch = fetch) {
    this._config = config
    this._fetchImpl = fetchImpl
  }

  /**
   * 校验写操作所需的管理员 Token 是否已配置
   * @returns {string} 已配置的 Bearer Token
   */
  private requireToken(): string {
    if (!this._config.token)
      throw new Error('当前未配置 BLOG_MCP_TOKEN，无法执行写作或管理类写操作')
    return this._config.token
  }

  /**
   * 发起 JSON HTTP 请求并统一解包 NestJS 响应信封
   * @param {string} method - HTTP 请求方法
   * @param {string} path - 接口路径（以 `/` 开头）
   * @param {unknown} [body] - 请求体对象
   * @param {boolean} [requireAuth=false] - 是否强制要求管理员 Token
   * @returns {Promise<T>} 解包后的 `data` 字段
   */
  private async request<T>(
    method: 'GET' | 'POST' | 'PATCH' | 'DELETE',
    path: string,
    body?: unknown,
    requireAuth = false,
  ): Promise<T> {
    const headers: Record<string, string> = {
      Accept: 'application/json',
    }

    if (requireAuth) {
      const token = this.requireToken()
      headers.Authorization = `Bearer ${token}`
    }
    else if (this._config.token) {
      headers.Authorization = `Bearer ${this._config.token}`
    }

    if (body !== undefined)
      headers['Content-Type'] = 'application/json'

    const response = await this._fetchImpl(`${this._config.apiBaseUrl}${path}`, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(this._config.timeoutMs),
    })

    const rawText = await response.text()
    let payload: IApiEnvelope<T> | null = null
    if (rawText) {
      try {
        payload = JSON.parse(rawText) as IApiEnvelope<T>
      }
      catch {
        payload = null
      }
    }

    if (!response.ok)
      throw new Error(extractErrorMessage(payload, response.status))

    if (payload && typeof payload === 'object' && 'data' in payload)
      return payload.data as T

    return payload as unknown as T
  }

  /**
   * 全文检索已发布文章
   * @param {ISearchArticleBodyDto} body - 搜索关键词与分页参数
   * @returns {Promise<IQueryPaginatedResData<IArticleSearchResult>>} 搜索结果分页列表
   */
  public searchArticles(body: ISearchArticleBodyDto): Promise<IQueryPaginatedResData<IArticleSearchResult>> {
    return this.request<IQueryPaginatedResData<IArticleSearchResult>>('POST', '/article/entities/search', body)
  }

  /**
   * 条件查询文章列表
   * @param {IQueryDto<IArticle>} body - TypeORM 风格查询条件与分页排序
   * @returns {Promise<IQueryPaginatedResData<IArticle>>} 文章分页列表
   */
  public queryArticles(body: IQueryDto<IArticle>): Promise<IQueryPaginatedResData<IArticle>> {
    return this.request<IQueryPaginatedResData<IArticle>>('POST', '/article/entities/query', body)
  }

  /**
   * 获取单篇文章详情（含完整 Markdown 正文与标签）
   * @param {string} articleId - 文章 ID
   * @returns {Promise<IArticle>} 文章详情对象
   */
  public getArticleDetail(articleId: string): Promise<IArticle> {
    return this.request<IArticle>('GET', `/article/entities/detail/${encodeURIComponent(articleId)}`)
  }

  /**
   * 获取文章、分类与标签数量统计
   * @returns {Promise<IArticleCount[]>} 统计计数列表
   */
  public getBlogCounts(): Promise<IArticleCount[]> {
    return this.request<IArticleCount[]>('GET', '/article/entities/count')
  }

  /**
   * 获取全部分章分类列表
   * @returns {Promise<IArticleType[]>} 分类列表
   */
  public listArticleTypes(): Promise<IArticleType[]> {
    return this.request<IArticleType[]>('GET', '/article/type/list')
  }

  /**
   * 获取全部文章标签列表
   * @returns {Promise<IArticleTag[]>} 标签列表
   */
  public listArticleTags(): Promise<IArticleTag[]> {
    return this.request<IArticleTag[]>('GET', '/article/tag/list')
  }

  /**
   * 创建文章（需要管理员权限）
   * @param {IUpsertArticleBodyDto} body - 文章创建请求体
   * @returns {Promise<string>} 新建文章的 ID
   */
  public createArticle(body: IUpsertArticleBodyDto): Promise<string> {
    return this.request<string>('POST', '/article/entities/create', body, true)
  }

  /**
   * 更新指定文章（需要管理员权限）
   * @param {string} articleId - 文章 ID
   * @param {IUpsertArticleBodyDto} body - 完整文章更新请求体
   * @returns {Promise<string>} 更新结果标识
   */
  public updateArticle(articleId: string, body: IUpsertArticleBodyDto): Promise<string> {
    return this.request<string>(
      'PATCH',
      `/article/entities/update/${encodeURIComponent(articleId)}`,
      body,
      true,
    )
  }

  /**
   * 批量修改文章发布状态（需要管理员权限）
   * @param {IChangeStatusBodyDto} body - 目标文章 ID 列表与状态值
   * @returns {Promise<number>} 受影响行数
   */
  public changeArticleStatus(body: IChangeStatusBodyDto): Promise<number> {
    return this.request<number>('POST', '/article/entities/status', body, true)
  }

  /**
   * 创建文章分类（需要管理员权限）
   * @param {IUpsertArticleTypeBodyDto} body - 分类名称与描述
   * @returns {Promise<string>} 新建分类 ID
   */
  public createArticleType(body: IUpsertArticleTypeBodyDto): Promise<string> {
    return this.request<string>('POST', '/article/type/create', body, true)
  }

  /**
   * 创建文章标签（需要管理员权限）
   * @param {IUpsertArticleTagBodyDto} body - 标签名称与描述
   * @returns {Promise<string>} 新建标签 ID
   */
  public createArticleTag(body: IUpsertArticleTagBodyDto): Promise<string> {
    return this.request<string>('POST', '/article/tag/create', body, true)
  }

  /**
   * 调用后端 SSE 接口流式生成文章摘要并聚合为完整文本（需要管理员权限）
   * @param {ICreateAbstractBodyDto} body - 包含正文内容的参数
   * @returns {Promise<string>} 生成的摘要文本
   */
  public async generateAbstract(body: ICreateAbstractBodyDto): Promise<string> {
    const token = this.requireToken()
    const response = await this._fetchImpl(`${this._config.apiBaseUrl}/article/entities/abstract`, {
      method: 'POST',
      headers: {
        'Accept': 'text/event-stream',
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${token}`,
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(this._config.timeoutMs),
    })

    const rawText = await response.text()
    if (!response.ok) {
      let payload: IApiEnvelope<unknown> | null = null
      try {
        payload = JSON.parse(rawText) as IApiEnvelope<unknown>
      }
      catch {
        payload = null
      }
      throw new Error(extractErrorMessage(payload, response.status))
    }

    const chunks: string[] = []
    for (const line of rawText.split(/\r?\n/)) {
      const trimmed = line.trim()
      if (!trimmed.startsWith('data:'))
        continue
      const dataStr = trimmed.slice(5).trim()
      if (!dataStr || dataStr === '[DONE]')
        continue
      try {
        const parsed = JSON.parse(dataStr) as { content?: string }
        if (parsed.content)
          chunks.push(parsed.content)
      }
      catch {
        // 忽略非 JSON SSE 片段
      }
    }

    return chunks.join('').trim()
  }
}
