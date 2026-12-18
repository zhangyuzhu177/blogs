import { useHead } from '@vueuse/head'
import { computed, toValue } from 'vue'
import type { MaybeRefOrGetter } from 'vue'
import { useRoute } from 'vue-router'
import type { ISeoMetaInput } from '../utils/seo'
import {
  DEFAULT_SITE_NAME,
  DEFAULT_SITE_URL,
  buildCanonicalUrl,
  buildPageTitle,
  buildSeoDescription,
  resolveAbsoluteUrl,
  resolveSiteUrl,
} from '../utils/seo'

/**
 * 为当前页面响应式注入 SEO Meta、Open Graph、Twitter Card、Canonical 链接与 JSON-LD 结构化数据
 * @param {MaybeRefOrGetter<ISeoMetaInput>} input - 页面 SEO 配置或响应式引用/计算函数
 * @returns {void} 无
 */
export function useSeo(input: MaybeRefOrGetter<ISeoMetaInput>): void {
  const route = useRoute()
  const siteName = (import.meta.env.VITE_APP_NAME as string | undefined)?.trim() || DEFAULT_SITE_NAME
  const siteUrl = resolveSiteUrl(import.meta.env.VITE_SITE_URL as string | undefined || DEFAULT_SITE_URL)

  const headConfig = computed(() => {
    const options = toValue(input)
    const fullTitle = buildPageTitle(options.title, siteName)
    const description = buildSeoDescription(options.description)
    const canonicalUrl = buildCanonicalUrl(options.path ?? route.fullPath ?? '/', siteUrl)
    const imageUrl = resolveAbsoluteUrl(options.image, siteUrl)
    const ogType = options.type ?? 'website'
    const robotsContent = options.noindex ? 'noindex, nofollow' : 'index, follow'

    const metaEntries: Array<{ name?: string; property?: string; content: string }> = [
      { name: 'description', content: description },
      { name: 'robots', content: robotsContent },
      { property: 'og:title', content: fullTitle },
      { property: 'og:description', content: description },
      { property: 'og:type', content: ogType },
      { property: 'og:url', content: canonicalUrl },
      { property: 'og:image', content: imageUrl },
      { property: 'og:site_name', content: siteName },
      { property: 'og:locale', content: 'zh_CN' },
      { name: 'twitter:card', content: 'summary_large_image' },
      { name: 'twitter:title', content: fullTitle },
      { name: 'twitter:description', content: description },
      { name: 'twitter:image', content: imageUrl },
    ]

    if (options.keywords?.length)
      metaEntries.push({ name: 'keywords', content: options.keywords.join(', ') })

    if (ogType === 'article') {
      if (options.publishedTime) {
        const published = new Date(options.publishedTime)
        if (!Number.isNaN(published.getTime()))
          metaEntries.push({ property: 'article:published_time', content: published.toISOString() })
      }

      if (options.modifiedTime) {
        const modified = new Date(options.modifiedTime)
        if (!Number.isNaN(modified.getTime()))
          metaEntries.push({ property: 'article:modified_time', content: modified.toISOString() })
      }

      if (options.tags?.length) {
        for (const tag of options.tags)
          metaEntries.push({ property: 'article:tag', content: tag })
      }
    }

    const scriptEntries = options.jsonLd
      ? [{
          key: 'seo-json-ld',
          type: 'application/ld+json',
          innerHTML: JSON.stringify(options.jsonLd),
        }]
      : []

    return {
      title: fullTitle,
      meta: metaEntries,
      link: [
        { rel: 'canonical', href: canonicalUrl },
      ],
      script: scriptEntries,
    }
  })

  useHead(headConfig)
}
