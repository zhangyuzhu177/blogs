import { describe, expect, it } from 'vitest'
import {
  DEFAULT_SITE_DESCRIPTION,
  DEFAULT_SITE_URL,
  buildArticleJsonLd,
  buildCanonicalUrl,
  buildGalleryJsonLd,
  buildPageTitle,
  buildSeoDescription,
  buildWebSiteJsonLd,
  resolveAbsoluteUrl,
  resolveSiteUrl,
} from './seo'

describe('SEO 工具函数', () => {
  it('规范化站点地址与拼接 Canonical URL', () => {
    expect(resolveSiteUrl()).toBe(DEFAULT_SITE_URL)
    expect(resolveSiteUrl('https://www.zyz01.top///')).toBe('https://www.zyz01.top')

    expect(buildCanonicalUrl('/', 'https://www.zyz01.top/')).toBe('https://www.zyz01.top/')
    expect(buildCanonicalUrl('archives', 'https://www.zyz01.top')).toBe('https://www.zyz01.top/archives')
    expect(buildCanonicalUrl('/archives/article?articleId=abc', 'https://www.zyz01.top/')).toBe(
      'https://www.zyz01.top/archives/article?articleId=abc',
    )
  })

  it('解析相对与绝对资源地址', () => {
    expect(resolveAbsoluteUrl(undefined, 'https://www.zyz01.top')).toBe('https://www.zyz01.top/logo.svg')
    expect(resolveAbsoluteUrl('images/cover.png', 'https://www.zyz01.top/')).toBe(
      'https://www.zyz01.top/images/cover.png',
    )
    expect(resolveAbsoluteUrl('https://cdn.example.com/a.jpg', 'https://www.zyz01.top')).toBe(
      'https://cdn.example.com/a.jpg',
    )
  })

  it('清洗 Markdown 并截断过长的 SEO 描述', () => {
    expect(buildSeoDescription('')).toBe(DEFAULT_SITE_DESCRIPTION)
    expect(buildSeoDescription('# 标题\n\n包含 [链接](https://example.com) 的正文')).toBe('标题 包含 链接 的正文')

    const longText = '测'.repeat(170)
    const result = buildSeoDescription(longText, DEFAULT_SITE_DESCRIPTION, 160)
    expect(result).toHaveLength(160)
    expect(result.endsWith('…')).toBe(true)
  })

  it('拼接页面标题时避免重复站点名', () => {
    expect(buildPageTitle('', '我的博客')).toBe('我的博客')
    expect(buildPageTitle('我的博客', '我的博客')).toBe('我的博客')
    expect(buildPageTitle('归档', '我的博客')).toBe('归档 - 我的博客')
  })

  it('生成符合 schema.org 的 JSON-LD 结构化数据', () => {
    const website = buildWebSiteJsonLd({
      name: '个人博客',
      url: 'https://www.zyz01.top/',
      description: '技术笔记',
    })
    expect(website['@type']).toBe('WebSite')
    expect(website.url).toBe('https://www.zyz01.top')

    const article = buildArticleJsonLd({
      headline: '深入浅出 Vite SSG',
      description: '探讨静态站点生成实践',
      url: 'https://www.zyz01.top/archives/article?articleId=1',
      image: 'https://www.zyz01.top/cover.png',
      datePublished: '2026-01-01T00:00:00.000Z',
      dateModified: '2026-01-02T00:00:00.000Z',
      keywords: ['Vite', 'SEO'],
      publisherName: '个人博客',
    })
    expect(article['@type']).toBe('BlogPosting')
    expect(article.keywords).toBe('Vite, SEO')
    expect(article.image).toEqual(['https://www.zyz01.top/cover.png'])

    const gallery = buildGalleryJsonLd({
      name: '山海摄影',
      description: '海岸线风光记录',
      url: 'https://www.zyz01.top/gallery/detail?galleryId=2',
      images: ['https://www.zyz01.top/1.jpg'],
      datePublished: '2026-02-01T00:00:00.000Z',
    })
    expect(gallery['@type']).toBe('ImageGallery')
    expect(gallery.image).toEqual(['https://www.zyz01.top/1.jpg'])
  })
})
