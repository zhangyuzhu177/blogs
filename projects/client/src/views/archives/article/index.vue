<script setup lang="ts">
import moment from 'moment'
import { LikesType } from 'types'
import type { IArticle, ICreateLikeBodyDto, IGetLinkBodyDto, ILikes } from 'types'
import type { HeadList } from 'md-editor-v3'
import { MdPreview } from 'md-editor-v3'

import 'md-editor-v3/lib/style.css'

import aiAssistantIcon from '~/assets/icons/robot.svg'
import ArticleToc from '~/components/articleToc/index.vue'
import { buildTocHeadings } from '~/components/articleToc/toc-utils'
import type { ITocHeading } from '~/components/articleToc/toc-utils'
import {
  formatWordCount,
  getArticleReadingMeta,
  shouldShowUpdatedDate,
} from '~/utils/article-meta'
import { useSeo } from '~/composables/useSeo'
import {
  DEFAULT_SITE_NAME,
  DEFAULT_SITE_URL,
  buildArticleJsonLd,
  buildCanonicalUrl,
  buildSeoDescription,
  resolveAbsoluteUrl,
} from '~/utils/seo'

/** 文章头部元信息展示项 */
interface IArticleMetaItem {
  key: string
  icon: string
  text: string
}

const route = useRoute()
const router = useRouter()
const { visitorId } = useVisitor()
const articleContentRef = ref<HTMLElement>()

useArticleProgress(articleContentRef)

const dark = useDark()
const state = reactive({
  id: 'my-editor',
})

/** 加载中 */
const loading = ref(false)
/** 文章 */
const article = ref<IArticle>()
/** 文章id */
const articleId = ref()
/** 点赞记录 */
const likes = ref<ILikes[]>()
/** 文章目录标题 */
const tocHeadings = ref<ITocHeading[]>([])
let loadRequestId = 0

const weekMap: Record<number, string> = {
  0: '星期日',
  1: '星期一',
  2: '星期二',
  3: '星期三',
  4: '星期四',
  5: '星期五',
  6: '星期六',
}

/** 是否点赞 */
const liked = computed({
  get() {
    return likes.value?.some(v => v.visitorId === visitorId.value) ?? false
  },
  set() {
  },
})

const formattedDate = computed(() => {
  if (!article.value?.createdAt)
    return ''
  const m = moment(article.value.createdAt)
  const dateStr = m.format('YYYY年MM月DD日')
  return `${dateStr}，${weekMap[m.day()]}`
})

/** 阅读字数与预计时长 */
const readingMeta = computed(() => getArticleReadingMeta(article.value?.content))

/** 文章头部元信息列表 */
const metaItems = computed<IArticleMetaItem[]>(() => {
  const currentArticle = article.value
  if (!currentArticle)
    return []

  const items: IArticleMetaItem[] = []

  if (formattedDate.value) {
    items.push({
      key: 'createdAt',
      icon: 'i-mingcute:calendar-line',
      text: formattedDate.value,
    })
  }

  if (shouldShowUpdatedDate(currentArticle.createdAt, currentArticle.updatedAt)) {
    items.push({
      key: 'updatedAt',
      icon: 'i-mingcute:edit-2-line',
      text: `更新于 ${moment(currentArticle.updatedAt).format('YYYY年MM月DD日')}`,
    })
  }

  if (readingMeta.value.wordCount > 0) {
    items.push({
      key: 'wordCount',
      icon: 'i-mingcute:document-line',
      text: formatWordCount(readingMeta.value.wordCount),
    })
  }

  if (readingMeta.value.readingMinutes > 0) {
    items.push({
      key: 'readingTime',
      icon: 'i-mingcute:time-line',
      text: `预计阅读 ${readingMeta.value.readingMinutes} 分钟`,
    })
  }

  if (currentArticle.pageView) {
    items.push({
      key: 'pageView',
      icon: 'i-mingcute:eye-2-line',
      text: String(currentArticle.pageView),
    })
  }

  return items
})

useSeo(() => {
  const currentArticle = article.value
  const siteName = (import.meta.env.VITE_APP_NAME as string | undefined)?.trim() || DEFAULT_SITE_NAME
  const siteUrl = (import.meta.env.VITE_SITE_URL as string | undefined)?.trim() || DEFAULT_SITE_URL
  const tagNames = currentArticle?.tags?.map(item => item.name).filter(Boolean) ?? []
  const description = buildSeoDescription(currentArticle?.abstract || currentArticle?.content)
  const canonicalUrl = buildCanonicalUrl(route.fullPath || '/', siteUrl)
  const coverUrl = resolveAbsoluteUrl(currentArticle?.cover, siteUrl)

  const jsonLd = currentArticle?.name
    ? buildArticleJsonLd({
      headline: currentArticle.name,
      description,
      url: canonicalUrl,
      image: coverUrl,
      datePublished: currentArticle.createdAt,
      dateModified: currentArticle.updatedAt,
      keywords: tagNames,
      publisherName: siteName,
    })
    : null

  return {
    title: currentArticle?.name || '文章详情',
    description,
    keywords: tagNames,
    image: currentArticle?.cover,
    type: currentArticle?.name ? 'article' : 'website',
    publishedTime: currentArticle?.createdAt,
    modifiedTime: currentArticle?.updatedAt,
    tags: tagNames,
    jsonLd,
  }
})

/**
 * 生成正文标题 DOM 唯一标识
 * @param {string} _text - 标题文本
 * @param {number} _level - 标题层级
 * @param {number} index - 标题在文档中的 1-based 序号
 * @returns {string} 标题 DOM id
 */
function mdHeadingId(_text: string, _level: number, index: number) {
  return `h-${_level}-${index}`
}

/**
 * 接收 Markdown 解析出的目录列表并更新目录数据
 * @param {HeadList[]} list - md-editor-v3 返回的标题列表
 * @returns {void} 无
 */
function handleGetCatalog(list: HeadList[]) {
  tocHeadings.value = buildTocHeadings(list, mdHeadingId)
}

/**
 * 点赞
 */
async function thumbsUp() {
  if (liked.value)
    return
  const body: ICreateLikeBodyDto = {
    contentId: articleId.value,
    visitorId: visitorId.value,
  }
  try {
    await likeArticleApi(body)
    // 避免重复点赞
    if (!liked.value) {
      likes.value = [
        ...(likes.value || []),
        { visitorId: visitorId.value } as ILikes,
      ]
    }
  }
  catch (e) {

  }
}

/**
 * 获取数据
 */
async function loadData() {
  const currentRequestId = ++loadRequestId
  const id = articleId.value as string
  article.value = undefined
  likes.value = []
  tocHeadings.value = []
  loading.value = true

  try {
    const body: IGetLinkBodyDto = {
      contentId: id,
      type: LikesType.ARTICLE,
    }
    const [articleRes, likesRes] = await Promise.all([
      gerArticleDetailApi(id),
      getLinkApi(body),
    ])
    if (currentRequestId !== loadRequestId)
      return
    article.value = articleRes || {}
    likes.value = likesRes || []
  }
  finally {
    if (currentRequestId === loadRequestId)
      loading.value = false
  }
}

onBeforeMount(() => {
  watch(() => route.query.articleId, (id) => {
    if (typeof id !== 'string' || !id)
      return router.replace('/')

    articleId.value = id
    loadData()
  }, { immediate: true })
})

onBeforeUnmount(() => {
  loadRequestId++
})
</script>

<template>
  <div class="article-page">
    <ZLoading :value="loading" class-name="text-grey-9 dark:text-grey-1" />

    <div
      class="article-shell"
      :class="{ 'article-shell--with-toc': tocHeadings.length > 0 }"
    >
      <article ref="articleContentRef" class="article-content">
        <header v-if="article" class="article-hero">
          <h1 v-text="article?.name" />
          <div v-if="metaItems.length" class="article-meta">
            <template v-for="(item, index) in metaItems" :key="item.key">
              <span v-if="index > 0" class="article-meta__dot" />
              <div class="article-meta__item">
                <div :class="item.icon" />
                <span v-text="item.text" />
              </div>
            </template>
          </div>
        </header>

        <section
          v-if="article?.abstract"
          class="article-summary"
        >
          <div class="article-summary__head">
            <div class="article-summary__title">
              摘要
            </div>
            <div class="article-summary__label">
              <img class="article-summary__robot" :src="aiAssistantIcon" alt="">
              <span>
                此内容由 AI 生成
              </span>
            </div>
          </div>
          <p v-text="article?.abstract" />
        </section>

        <MdPreview
          :model-value="article?.content"
          :preview-theme="article?.theme"
          :editor-id="state.id"
          :md-heading-id="mdHeadingId"
          :theme="dark ? 'dark' : 'light'"
          @on-get-catalog="handleGetCatalog"
        />

        <div
          v-if="article?.tags?.length"
          class="article-tags"
        >
          <span class="article-tags__label">标签：</span>
          <div
            v-for="v in article?.tags" :key="v.id"
            class="article-tags__item"
            v-text="`#${v.name}`"
          />
        </div>

        <ThumbsUp
          v-if="article"
          v-model:liked="liked"
          :count="likes?.length"
          @callback="thumbsUp"
        />
      </article>

      <ArticleToc :headings="tocHeadings" />
    </div>

    <ArticleAgent :article="article" />
  </div>
</template>

<style scoped lang="scss">
.article-page {
  padding-top: 24px;
  padding-bottom: 72px;
}

.article-shell {
  display: grid;
  grid-template-columns: minmax(0, 860px);
  justify-content: center;
  align-items: start;
  width: 100%;
}

.article-shell--with-toc {
  grid-template-columns: minmax(0, 860px) 240px;
  gap: 40px;
}

.article-content {
  min-width: 0;
}

.article-hero {
  display: flex;
  flex-direction: column;
  gap: 14px;
  margin-bottom: 30px;

  h1 {
    margin: 0;
    color: var(--grey-9);
    font-size: 34px;
    font-weight: 750;
    line-height: 1.32;
    letter-spacing: 0;
  }
}

.article-meta {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 12px;
  color: var(--grey-6);
  font-size: 13px;
  line-height: 20px;
}

.article-meta__item {
  display: inline-flex;
  align-items: center;
  gap: 5px;
}

.article-meta__dot {
  width: 4px;
  height: 4px;
  border-radius: 50%;
  background: var(--grey-5);
}

.article-summary {
  margin-bottom: 48px;
  padding: 18px 20px;
  border-radius: 8px;
  color: var(--grey-1);
  background: #151923;
  box-shadow: 0 16px 38px rgba(16, 21, 34, 0.14);

  p {
    margin: 12px 0 0;
    color: rgba(255, 255, 255, 0.84);
    font-size: 14px;
    line-height: 1.85;
  }
}

.article-summary__head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
}

.article-summary__title {
  color: var(--grey-1);
  font-size: 18px;
  font-weight: 700;
  line-height: 24px;
}

.article-summary__label {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  color: rgba(255, 255, 255, 0.58);
  font-size: 12px;
  white-space: nowrap;
}

.article-summary__robot {
  width: 18px;
  height: 18px;
  object-fit: contain;
}

.article-tags {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px;
  padding-top: 40px;
  color: var(--grey-7);
  font-size: 13px;
}

.article-tags__label {
  color: var(--grey-7);
}

.article-tags__item {
  padding: 6px 12px;
  border-radius: 7px;
  color: var(--grey-7);
  background: var(--grey-2);
  transition: background 0.2s, color 0.2s;

  &:hover {
    color: var(--grey-9);
    background: var(--grey-3);
  }
}

:deep(.md-editor) {
  background-color: transparent !important;

  .md-editor-preview-wrapper{
    padding: 0;

    .md-editor-preview {
      h1 {
        margin-top: 0;
        margin-bottom: 24px;
        color: var(--grey-9);
        font-size: 30px;
        line-height: 1.4;
      }

      h2 {
        margin-top: 44px;
        margin-bottom: 18px;
        color: var(--grey-9);
        font-size: 24px;
        line-height: 1.45;
      }

      h3 {
        margin-top: 32px;
        margin-bottom: 14px;
        color: var(--grey-9);
        font-size: 18px;
        line-height: 1.5;
      }

      p {
        color: var(--grey-9);
        font-size: 15px;
        line-height: 1.95;
      }

      li {
        color: var(--grey-9);
        font-size: 15px;
        line-height: 1.9;
      }

      .md-editor-code {
        .md-editor-code-head {
          z-index: 1;
        }
      }
    }
  }
}

@media (max-width: 1180px) {
  .article-shell--with-toc {
    grid-template-columns: minmax(0, 860px);
    gap: 0;
  }

  .article-hero h1 {
    font-size: 30px;
  }
}

@media (max-width: 640px) {
  .article-page {
    padding-top: 16px;
    padding-bottom: 56px;
  }

  .article-hero {
    margin-bottom: 24px;

    h1 {
      font-size: 26px;
    }
  }

  .article-summary {
    margin-bottom: 36px;
    padding: 16px;
  }

  .article-summary__head {
    align-items: flex-start;
    flex-direction: column;
    gap: 8px;
  }

  :deep(.md-editor) {
    .md-editor-preview-wrapper {
      .md-editor-preview {
        h1 {
          font-size: 26px;
        }

        h2 {
          font-size: 21px;
        }
      }
    }
  }
}
</style>
