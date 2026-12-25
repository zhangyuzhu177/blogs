import process from 'node:process'

/** 默认博客后端 API 根地址 */
export const DEFAULT_BLOG_API_BASE = 'https://www.zyz01.top/api'
/** 默认博客前台根地址 */
export const DEFAULT_BLOG_SITE_URL = 'https://www.zyz01.top'
/** 默认接口请求超时时间（毫秒） */
export const DEFAULT_REQUEST_TIMEOUT_MS = 15000

/** MCP 运行模式：readonly 仅只读检索；admin 允许写作与状态管理 */
export type McpMode = 'readonly' | 'admin'

/** 博客 MCP 服务配置 */
export interface IBlogMcpConfig {
  /** 后端 API 根地址（不含末尾斜杠） */
  apiBaseUrl: string
  /** 管理员 Bearer Token（写作与管理接口必填） */
  token?: string
  /** MCP 权限模式 */
  mode: McpMode
  /** 博客前台站点地址（用于拼接文章阅读链接） */
  siteUrl: string
  /** 博客管理后台地址（可选，用于返回后台编辑提示） */
  adminUrl?: string
  /** HTTP 请求超时毫秒数 */
  timeoutMs: number
}

/**
 * 去除 URL 字符串末尾多余的斜杠
 * @param {string} url - 原始 URL 字符串
 * @returns {string} 规范化后的 URL
 */
function stripTrailingSlash(url: string): string {
  return url.trim().replace(/\/+$/, '')
}

/**
 * 从环境变量加载博客 MCP 配置
 * @param {NodeJS.ProcessEnv} [env=process.env] - 环境变量映射对象
 * @returns {IBlogMcpConfig} 规范化后的配置对象
 */
export function loadMcpConfig(env: NodeJS.ProcessEnv = process.env): IBlogMcpConfig {
  const apiBaseUrl = stripTrailingSlash(env.BLOG_API_BASE || DEFAULT_BLOG_API_BASE) || DEFAULT_BLOG_API_BASE
  const siteUrl = stripTrailingSlash(env.BLOG_SITE_URL || DEFAULT_BLOG_SITE_URL) || DEFAULT_BLOG_SITE_URL
  const rawAdminUrl = env.BLOG_ADMIN_URL?.trim()
  const adminUrl = rawAdminUrl ? stripTrailingSlash(rawAdminUrl) : undefined
  const rawToken = env.BLOG_MCP_TOKEN?.trim()
  const token = rawToken || undefined

  const rawMode = env.BLOG_MCP_MODE?.trim().toLowerCase()
  let mode: McpMode
  if (rawMode === 'readonly' || rawMode === 'admin')
    mode = rawMode
  else
    mode = token ? 'admin' : 'readonly'

  const parsedTimeout = Number.parseInt(env.BLOG_REQUEST_TIMEOUT_MS || '', 10)
  const timeoutMs = Number.isFinite(parsedTimeout) && parsedTimeout > 0
    ? parsedTimeout
    : DEFAULT_REQUEST_TIMEOUT_MS

  return {
    apiBaseUrl,
    token,
    mode,
    siteUrl,
    adminUrl,
    timeoutMs,
  }
}
