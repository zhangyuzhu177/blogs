import moment from 'moment'

/** 中文阅读速度（字/分钟） */
const CJK_CHARS_PER_MINUTE = 300
/** 英文阅读速度（词/分钟） */
const LATIN_WORDS_PER_MINUTE = 200

/** 文章阅读元信息 */
export interface IArticleReadingMeta {
  /** 统计字数（中文字数 + 英文词数） */
  wordCount: number
  /** 预计阅读时长（分钟） */
  readingMinutes: number
}

/**
 * 剥离 Markdown 语法符号与 HTML 标签，保留可阅读文本用于字数统计
 * @param {string} markdown - 原始 Markdown 文本
 * @returns {string} 清洗后的纯文本
 */
export function stripMarkdownForWordCount(markdown: string): string {
  return markdown
    // 移除 HTML 注释
    .replace(/<!--[\s\S]*?-->/g, ' ')
    // 图片语法保留 alt 文本，去掉 URL
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, '$1')
    // 链接语法保留展示文案，去掉 URL
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    // 移除代码块围栏标记行（保留代码内容本身，但去掉 ```lang）
    .replace(/^```[^\n]*$/gm, ' ')
    // 移除行内代码反引号
    .replace(/`/g, '')
    // 移除 HTML 标签
    .replace(/<[^>]+>/g, ' ')
    // 移除行首标题、引用、无序列表与分隔线标记
    .replace(/^\s{0,3}(?:#{1,6}\s+|>\s*|[-*+]\s+|(?:[-*_]){3,}\s*)/gm, ' ')
    // 移除强调与表格分隔符号
    .replace(/[*_~|]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

/**
 * 计算文章正文的字数统计与预计阅读时长
 * @param {string | null} [content] - 文章 Markdown 正文
 * @returns {IArticleReadingMeta} 字数统计与预计阅读分钟数
 */
export function getArticleReadingMeta(content?: string | null): IArticleReadingMeta {
  if (!content || !content.trim())
    return { wordCount: 0, readingMinutes: 0 }

  const plainText = stripMarkdownForWordCount(content)
  if (!plainText)
    return { wordCount: 0, readingMinutes: 0 }

  const cjkCount = plainText.match(/[\u4E00-\u9FFF\u3400-\u4DBF\uF900-\uFAFF]/g)?.length ?? 0
  const latinWordCount = plainText.match(/[A-Za-z0-9]+(?:['’-][A-Za-z0-9]+)*/g)?.length ?? 0
  const wordCount = cjkCount + latinWordCount

  if (wordCount === 0)
    return { wordCount: 0, readingMinutes: 0 }

  const readingMinutes = Math.max(
    1,
    Math.ceil(cjkCount / CJK_CHARS_PER_MINUTE + latinWordCount / LATIN_WORDS_PER_MINUTE),
  )

  return { wordCount, readingMinutes }
}

/**
 * 格式化文章字数展示文案
 * @param {number} wordCount - 统计字数
 * @returns {string} 格式化后的字数字符串
 */
export function formatWordCount(wordCount: number): string {
  return `${wordCount.toLocaleString('zh-CN')} 字`
}

/**
 * 判断是否需要展示最后更新时间（仅在晚于发布日期至少一天时展示）
 * @param {string | Date | null} [createdAt] - 文章发布时间
 * @param {string | Date | null} [updatedAt] - 文章更新时间
 * @returns {boolean} 是否展示更新时间
 */
export function shouldShowUpdatedDate(
  createdAt?: string | Date | null,
  updatedAt?: string | Date | null,
): boolean {
  if (!createdAt || !updatedAt)
    return false

  const created = moment(createdAt)
  const updated = moment(updatedAt)

  if (!created.isValid() || !updated.isValid())
    return false

  return updated.isAfter(created, 'day')
}
