import { describe, expect, it } from 'vitest'
import {
  formatWordCount,
  getArticleReadingMeta,
  shouldShowUpdatedDate,
} from './article-meta'

describe('文章阅读元信息工具', () => {
  it('空内容与纯空白返回 0', () => {
    expect(getArticleReadingMeta('')).toEqual({ wordCount: 0, readingMinutes: 0 })
    expect(getArticleReadingMeta(null)).toEqual({ wordCount: 0, readingMinutes: 0 })
    expect(getArticleReadingMeta('   \n\t  ')).toEqual({ wordCount: 0, readingMinutes: 0 })
  })

  it('准确计算纯中文内容字数与预计阅读时长', () => {
    const content = '字'.repeat(650)
    expect(getArticleReadingMeta(content)).toEqual({
      wordCount: 650,
      readingMinutes: 3,
    })
  })

  it('中英混排时忽略 Markdown 语法与链接地址，短文章至少 1 分钟', () => {
    const markdown = [
      '# 标题一',
      '',
      '这是一段包含 [Vue 官方文档](https://vuejs.org/guide/introduction.html) 和 ![示例图片](https://example.com/a.png) 的文本。',
      '',
      '```ts',
      'const hello = "world"',
      '```',
      '',
      '<p>Extra English words</p>',
    ].join('\n')

    const meta = getArticleReadingMeta(markdown)
    // 中文：标、题、一(3) + 这、是、一、段、包、含(6) + 官、方、文、档(4) + 和(1) + 示、例、图、片(4) + 的、文、本(3) = 21
    // 英文：Vue(1) + const(1) + hello(1) + world(1) + Extra(1) + English(1) + words(1) = 7
    expect(meta).toEqual({
      wordCount: 28,
      readingMinutes: 1,
    })
  })

  it('千分位格式化字数文案', () => {
    expect(formatWordCount(1234)).toBe('1,234 字')
  })

  it('仅在更新时间晚于发布日期时展示更新日期', () => {
    expect(shouldShowUpdatedDate('2026-01-10T08:00:00', '2026-01-10T20:00:00')).toBe(false)
    expect(shouldShowUpdatedDate('2026-01-10T08:00:00', '2026-01-12T08:00:00')).toBe(true)
    expect(shouldShowUpdatedDate(null, '2026-01-12T08:00:00')).toBe(false)
    expect(shouldShowUpdatedDate('2026-01-10T08:00:00', 'invalid-date')).toBe(false)
  })
})
