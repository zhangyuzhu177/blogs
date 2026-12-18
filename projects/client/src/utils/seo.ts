import { stripMarkdownForWordCount } from './article-meta'

/** 默认站点根地址 */
export const DEFAULT_SITE_URL = 'https://www.zyz01.top'
/** 默认站点名称 */
export const DEFAULT_SITE_NAME = '个人博客'
/** 默认站点描述 */
export const DEFAULT_SITE_DESCRIPTION = '一个简约而优雅的个人技术博客，记录前端、Node.js、AI 与生活摄影。'
/** 默认分享封面图相对路径 */
export const DEFAULT_OG_IMAGE_PATH = '/logo.svg'
/** SEO 描述默认最大长度 */
export const DEFAULT_DESCRIPTION_MAX_LENGTH = 160

/** 页面 SEO 元信息入参 */
export interface ISeoMetaInput {
  /** 页面标题（为空时直接展示站点名称） */
  title?: string | null
  /** 页面描述原文（支持 Markdown，将自动清洗与截断） */
  description?: string | null
  /** 关键词列表 */
  keywords?: string[]
  /** 分享封面图地址 */
  image?: string | null
  /** Open Graph 页面类型 */
  type?: 'website' | 'article'
  /** 页面规范路径（默认使用当前路由 fullPath） */
  path?: string
  /** 文章发布时间 */
  publishedTime?: string | Date | null
  /** 文章最后更新时间 */
  modifiedTime?: string | Date | null
  /** 文章标签列表 */
  tags?: string[]
  /** 是否允许搜索引擎索引 */
  noindex?: boolean
  /** 结构化数据 JSON-LD 对象 */
  jsonLd?: Record<string, unknown> | null
}

/** 站点 JSON-LD 入参 */
export interface IWebSiteJsonLdInput {
  /** 站点名称 */
  name: string
  /** 站点根地址 */
  url: string
  /** 站点描述 */
  description: string
}

/** 文章 JSON-LD 入参 */
export interface IArticleJsonLdInput {
  /** 文章标题 */
  headline: string
  /** 文章摘要或描述 */
  description: string
  /** 文章规范链接 */
  url: string
  /** 封面图绝对地址 */
  image?: string
  /** 发布时间 */
  datePublished?: string | Date | null
  /** 更新时间 */
  dateModified?: string | Date | null
  /** 文章标签列表 */
  keywords?: string[]
  /** 站点/发布者名称 */
  publisherName?: string
}

/** 图库 JSON-LD 入参 */
export interface IGalleryJsonLdInput {
  /** 图库名称 */
  name: string
  /** 图库描述 */
  description: string
  /** 图库规范链接 */
  url: string
  /** 图库图片列表 */
  images?: string[]
  /** 创建时间 */
  datePublished?: string | Date | null
}

/**
 * 格式化日期为 ISO 8601 字符串
 * @param {string | Date | null} [value] - 原始日期值
 * @returns {string | undefined} 有效日期返回 ISO 字符串，否则返回 undefined
 */
function toIsoDateString(value?: string | Date | null): string | undefined {
  if (!value)
    return undefined
  const date = value instanceof Date ? value : new Date(value)
  if (Number.isNaN(date.getTime()))
    return undefined
  return date.toISOString()
}

/**
 * 规范化站点根地址，移除末尾斜杠并在缺省时回退默认域名
 * @param {string} [rawUrl] - 环境变量或配置的站点地址
 * @returns {string} 规范化后的站点根地址
 */
export function resolveSiteUrl(rawUrl?: string): string {
  const trimmed = rawUrl?.trim()
  if (!trimmed)
    return DEFAULT_SITE_URL
  return trimmed.replace(/\/+$/, '') || DEFAULT_SITE_URL
}

/**
 * 拼接页面规范链接（Canonical URL）
 * @param {string} path - 路由路径或包含查询参数的路径
 * @param {string} [siteUrl] - 站点根地址
 * @returns {string} 完整规范 URL
 */
export function buildCanonicalUrl(path: string, siteUrl?: string): string {
  const base = resolveSiteUrl(siteUrl)
  const trimmedPath = path.trim()
  if (!trimmedPath || trimmedPath === '/')
    return `${base}/`

  const normalizedPath = trimmedPath.startsWith('/') ? trimmedPath : `/${trimmedPath}`
  return `${base}${normalizedPath}`
}

/**
 * 将相对资源路径解析为可用于 Open Graph / JSON-LD 的绝对地址
 * @param {string | null} [url] - 原始资源地址
 * @param {string} [siteUrl] - 站点根地址
 * @returns {string} 绝对地址（缺失时回退默认站点图标）
 */
export function resolveAbsoluteUrl(url?: string | null, siteUrl?: string): string {
  const base = resolveSiteUrl(siteUrl)
  const trimmed = url?.trim()
  if (!trimmed)
    return `${base}${DEFAULT_OG_IMAGE_PATH}`

  if (/^https?:\/\//i.test(trimmed))
    return trimmed

  if (trimmed.startsWith('//'))
    return `https:${trimmed}`

  const normalizedPath = trimmed.startsWith('/') ? trimmed : `/${trimmed}`
  return `${base}${normalizedPath}`
}

/**
 * 清洗 Markdown 语法并生成指定长度内的 SEO 描述文本
 * @param {string | null} [rawText] - 原始正文或摘要文本
 * @param {string} [fallback=DEFAULT_SITE_DESCRIPTION] - 文本为空时的兜底描述
 * @param {number} [maxLength=DEFAULT_DESCRIPTION_MAX_LENGTH] - 最大字符长度
 * @returns {string} 适合 meta description 的纯文本
 */
export function buildSeoDescription(
  rawText?: string | null,
  fallback = DEFAULT_SITE_DESCRIPTION,
  maxLength = DEFAULT_DESCRIPTION_MAX_LENGTH,
): string {
  const cleaned = rawText ? stripMarkdownForWordCount(rawText) : ''
  const text = cleaned || fallback
  if (maxLength <= 0 || text.length <= maxLength)
    return text

  return `${text.slice(0, maxLength - 1).trimEnd()}…`
}

/**
 * 生成包含站点名称的完整页面标题
 * @param {string | null} [pageTitle] - 当前页面标题
 * @param {string} [siteName=DEFAULT_SITE_NAME] - 站点名称
 * @returns {string} 完整 `<title>` 文案
 */
export function buildPageTitle(
  pageTitle?: string | null,
  siteName = DEFAULT_SITE_NAME,
): string {
  const trimmedTitle = pageTitle?.trim()
  const trimmedSite = siteName.trim() || DEFAULT_SITE_NAME
  if (!trimmedTitle || trimmedTitle === trimmedSite)
    return trimmedSite
  return `${trimmedTitle} - ${trimmedSite}`
}

/**
 * 生成 schema.org WebSite 结构化数据对象
 * @param {IWebSiteJsonLdInput} input - 站点结构化数据入参
 * @returns {Record<string, unknown>} JSON-LD 对象
 */
export function buildWebSiteJsonLd(input: IWebSiteJsonLdInput): Record<string, unknown> {
  return {
    '@context': 'https://schema.org',
    '@type': 'WebSite',
    'name': input.name,
    'url': resolveSiteUrl(input.url),
    'description': input.description,
    'inLanguage': 'zh-CN',
  }
}

/**
 * 生成 schema.org BlogPosting 结构化数据对象
 * @param {IArticleJsonLdInput} input - 文章结构化数据入参
 * @returns {Record<string, unknown>} JSON-LD 对象
 */
export function buildArticleJsonLd(input: IArticleJsonLdInput): Record<string, unknown> {
  const data: Record<string, unknown> = {
    '@context': 'https://schema.org',
    '@type': 'BlogPosting',
    'headline': input.headline,
    'description': input.description,
    'mainEntityOfPage': {
      '@type': 'WebPage',
      '@id': input.url,
    },
    'inLanguage': 'zh-CN',
  }

  if (input.image)
    data.image = [input.image]

  const published = toIsoDateString(input.datePublished)
  if (published)
    data.datePublished = published

  const modified = toIsoDateString(input.dateModified)
  if (modified)
    data.dateModified = modified

  if (input.keywords?.length)
    data.keywords = input.keywords.join(', ')

  if (input.publisherName) {
    data.publisher = {
      '@type': 'Organization',
      'name': input.publisherName,
    }
  }

  return data
}

/**
 * 生成 schema.org ImageGallery 结构化数据对象
 * @param {IGalleryJsonLdInput} input - 图库结构化数据入参
 * @returns {Record<string, unknown>} JSON-LD 对象
 */
export function buildGalleryJsonLd(input: IGalleryJsonLdInput): Record<string, unknown> {
  const data: Record<string, unknown> = {
    '@context': 'https://schema.org',
    '@type': 'ImageGallery',
    'name': input.name,
    'description': input.description,
    'url': input.url,
    'inLanguage': 'zh-CN',
  }

  if (input.images?.length)
    data.image = input.images

  const published = toIsoDateString(input.datePublished)
  if (published)
    data.datePublished = published

  return data
}
