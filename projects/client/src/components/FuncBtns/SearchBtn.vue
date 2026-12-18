<script setup lang="ts">
import moment from 'moment'
import { Like } from 'typeorm'
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import type { IArticle, IGallery } from 'types'
import { queryArticleListApi } from 'shared/api/article'
import { queryGalleryListApi } from 'shared/api/gallery'
import SearchHighlight from './SearchHighlight.vue'

type SearchType = 'article' | 'gallery'

const router = useRouter()

/** 加载 */
const loading = ref(false)
/** 搜索对话框 */
const dialog = ref(false)
/** 搜索 */
const search = ref('')
/** 搜索类型 */
const type = ref<SearchType>('article')
/** 搜索选项 */
const typeOptions = ref<{ label: string; name: SearchType }[]>([
  { label: '文章', name: 'article' },
  { label: '图库', name: 'gallery' },
])
const articleResults = ref<IArticle[]>([])
const galleryResults = ref<IGallery[]>([])
const keyword = computed(() => search.value.trim().replace(/\s+/g, ' '))
const page = ref(1)
const pageSize = 10
const total = ref(0)
const pageCount = computed(() => Math.min(10000, Math.ceil(total.value / pageSize)))
const error = ref('')
const hasResults = computed(() => type.value === 'article' ? articleResults.value.length > 0 : galleryResults.value.length > 0)
let requestId = 0
let controller: AbortController | undefined

watch(
  dialog,
  () => {
    search.value = ''
    page.value = 1
  },
)

watch([keyword, type], () => {
  page.value = 1
}, { flush: 'sync' })
watch([keyword, type, page, dialog], queryData)

onBeforeUnmount(() => {
  requestId++
  controller?.abort()
})

/**
 * 查询搜索结果数据
 * @returns {Promise<void>} 无
 */
async function queryData() {
  const currentRequestId = ++requestId
  controller?.abort()
  articleResults.value = []
  galleryResults.value = []
  total.value = 0
  error.value = ''
  loading.value = false

  if (!dialog.value || !keyword.value)
    return

  controller = new AbortController()
  const signal = controller.signal
  loading.value = true

  try {
    const literalKeyword = keyword.value.replace(/[\\%_]/g, '\\$&')
    const pagination = { page: page.value, pageSize }
    const order = { createdAt: 'DESC' as const, id: 'ASC' as const }

    if (type.value === 'article') {
      const res = await queryArticleListApi({
        where: { name: Like(`%${literalKeyword}%`), status: true },
        select: { id: true, name: true, createdAt: true },
        pagination,
        order,
      }, signal)
      if (currentRequestId !== requestId)
        return
      if (!res)
        throw new Error('搜索请求失败')
      articleResults.value = res.data
      total.value = res.total
    }
    else {
      const res = await queryGalleryListApi({
        where: { name: Like(`%${literalKeyword}%`), status: true },
        select: { id: true, name: true, createdAt: true, picture: true, desc: true },
        pagination,
        order,
      }, signal)
      if (currentRequestId !== requestId)
        return
      if (!res)
        throw new Error('搜索请求失败')
      galleryResults.value = res.data
      total.value = res.total
    }
  }
  catch {
    if (currentRequestId === requestId && !signal.aborted)
      error.value = '搜索失败，请稍后重试'
  }
  finally {
    if (currentRequestId === requestId)
      loading.value = false
  }
}

/**
 * 跳转到搜索结果详情页
 * @param {string} id - 文章或图库 ID
 * @returns {void} 无
 */
function jump(id: string) {
  dialog.value = false

  if (type.value === 'article')
    router.push(`/archives/article?articleId=${id}`)
  else if (type.value === 'gallery')
    router.push(`/gallery/detail?galleryId=${id}`)
}
</script>

<template>
  <div>
    <q-btn flat round aria-label="站内搜索" @click="dialog = true">
      <div size-5 i-mingcute:search-line />
    </q-btn>

    <ZDialog
      v-model="dialog"
      position="top"
      class="search-dialog"
      :wrapper-style="{
        width: 'calc(100vw - 32px)',
        maxWidth: '800px',
      }"
      :no-backdrop-dismiss="false"
    >
      <template #default>
        <div flex="~ col">
          <header
            p-4
            flex="~ justify-between gap6 items-center"
            :b-b="search ? '1 grey-3 dark:grey-7' : 'none'"
          >
            <div class="field" flex="~ 1">
              <ZSelect v-model="type" :options="typeOptions" option-value="name" option-label="label" />
              <ZInput
                v-model="search"
                flex-1
                :debounce="350" :maxlength="100"
                :placeholder="type === 'article' ? '搜索文章标题' : '搜索图库标题'"
              >
                <template #prepend>
                  <div icon i-mingcute:search-line />
                </template>
              </ZInput>
            </div>

            <button
              type="button" aria-label="关闭搜索"
              b-rd-1 p1.5 b="1 grey-3 dark:grey-7"
              hover="bg-grey-2 dark:bg-grey-8" cursor-pointer
              @click="dialog = false"
            >
              Esc
            </button>
          </header>
          <div v-if="keyword" p-4 aria-live="polite" :aria-busy="loading">
            <div v-if="loading" py-10 text-center text-grey-5>
              正在搜索…
            </div>
            <div v-else-if="error" py-10 text-center>
              <p v-text="error" />
              <q-btn flat label="重试" class="q-mt-sm" @click="queryData" />
            </div>
            <div
              v-else-if="hasResults"
              max-h-96 overflow-auto
            >
              <div mb-4 text="sm grey-5">
                找到 {{ total }} 条结果
              </div>
              <div
                v-if="type === 'article'"
                flex="~ col gap2 sm:gap4 1" px-4
              >
                <button
                  v-for="article in articleResults" :key="article.id"
                  type="button" class="article-search-result"
                  @click="jump(article.id)"
                >
                  <div mb-2 text="xs grey-5">
                    {{ moment(article.createdAt).format('YYYY-MM-DD') }}
                  </div>
                  <div class="article-search-title">
                    <SearchHighlight :text="article.name" :keyword />
                  </div>
                </button>
              </div>
              <div
                v-else-if="type === 'gallery'"
                grid grid-cols-1 gap-4
                sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4
              >
                <div
                  v-for="item in galleryResults" :key="item.id"
                  class="group"
                  relative rounded-lg overflow-hidden cursor-pointer
                  transform transition duration-300 h-60
                  hover:shadow-xl
                  @click="jump(item.id)"
                >
                  <img
                    :src="item.picture[0]"
                    full object-cover transition-transform
                    duration-300 group-hover:scale-105
                  >
                  <div
                    class="absolute top-3 right-3 bg-black/30 text-grey-1
                    px-2 py-1 rounded-2 text-sm"
                    v-text="item.picture.length"
                  />
                  <div
                    class="absolute inset-0 bg-black/40 opacity-0
                  group-hover:opacity-100 transition-opacity duration-300"
                  />
                  <div class="absolute bottom-0 left-0 right-0 p-4">
                    <div relative z-9999 flex="~ col gap-2">
                      <h3 subtitle-1 text-grey-1>
                        <SearchHighlight :text="item.name" :keyword />
                      </h3>
                      <p
                        text-grey-1
                        class="text-sm opacity-0 max-h-0
                        overflow-hidden transition-all duration-500
                        group-hover:opacity-100 group-hover:max-h-20 line-clamp-3"
                      >
                        <SearchHighlight :text="item.desc || ''" :keyword />
                      </p>
                    </div>
                    <div class="absolute inset-0 bg-gradient-to-t from-black/60 to-transparent" />
                  </div>
                </div>
              </div>
            </div>
            <div v-else py-10>
              <ZEmpty label="没有找到相关内容，试试其他关键词" />
            </div>
            <nav
              v-if="!loading && !error && total > pageSize"
              class="search-pagination" aria-label="搜索结果分页"
            >
              <p class="search-pagination__summary">
                <span>{{ (page - 1) * pageSize + 1 }}–{{ Math.min(page * pageSize, total) }}</span>
                <span class="search-pagination__total"> / {{ total }} 条</span>
              </p>
              <div class="search-pagination__controls">
                <button
                  type="button" class="search-pagination__button"
                  aria-label="上一页" :disabled="page <= 1"
                  @click="page--"
                >
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                    <path d="m14 6-6 6 6 6" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" />
                  </svg>
                  <span class="search-pagination__label">上一页</span>
                </button>
                <span class="search-pagination__position" :aria-label="`第 ${page} 页，共 ${pageCount} 页`">
                  <span class="search-pagination__current">{{ page }}</span>
                  <span class="search-pagination__separator">/</span>
                  <span>{{ pageCount }}</span>
                </span>
                <button
                  type="button" class="search-pagination__button"
                  aria-label="下一页" :disabled="page >= pageCount"
                  @click="page++"
                >
                  <span class="search-pagination__label">下一页</span>
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                    <path d="m10 6 6 6-6 6" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" />
                  </svg>
                </button>
              </div>
            </nav>
          </div>
        </div>
      </template>
    </ZDialog>
  </div>
</template>

<style lang="scss">
.search-dialog {
  .search-pagination {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 16px;
    margin: 16px -16px -16px;
    padding: 14px 24px;
    border-top: 1px solid var(--grey-3);
    color: var(--grey-6);
    font-size: 12px;
    font-variant-numeric: tabular-nums;

    &__summary {
      margin: 0;
      white-space: nowrap;
    }

    &__total,
    &__separator {
      color: var(--grey-5);
    }

    &__controls,
    &__position,
    &__button {
      display: inline-flex;
      align-items: center;
      justify-content: center;
    }

    &__controls {
      gap: 8px;
    }

    &__position {
      min-width: 60px;
      gap: 8px;
    }

    &__current {
      color: var(--grey-9);
      font-weight: 600;
    }

    &__button {
      height: 36px;
      gap: 6px;
      padding: 0 10px;
      border: 1px solid var(--grey-3);
      border-radius: 8px;
      background: var(--grey-1);
      color: var(--grey-7);
      font: inherit;
      cursor: pointer;
      transition: background-color 150ms, border-color 150ms, color 150ms;

      &:hover:not(:disabled) {
        border-color: var(--grey-4);
        background: var(--grey-2);
        color: var(--grey-9);
      }

      &:focus-visible {
        outline: 2px solid var(--primary-1);
        outline-offset: 3px;
      }

      &:disabled {
        border-color: transparent;
        background: transparent;
        color: var(--grey-5);
        cursor: default;
        opacity: 0.5;
      }
    }
  }

  @media (max-width: 520px) {
    .search-pagination {
      padding: 12px 20px;

      &__button {
        width: 40px;
        height: 40px;
        padding: 0;
      }

      &__label {
        display: none;
      }

      &__position {
        min-width: 48px;
      }
    }
  }

  .article-search-result {
    width: 100%;
    padding: 14px;
    border: 1px solid var(--grey-3);
    border-radius: 8px;
    background: transparent;
    color: inherit;
    text-align: left;
    cursor: pointer;
    transition: background-color 150ms;

    &:hover {
      background: var(--grey-2);
    }

    &:focus-visible {
      outline: 2px solid var(--primary-1);
      outline-offset: 1px;
    }
  }

  .article-search-title {
    font-size: 16px;
    font-weight: 600;
    overflow-wrap: anywhere;
  }

  .q-dialog__inner {
    top:100px !important;
  }

  .q-card {
    padding: 0 !important;

    > div:first-child {
      padding: 0 !important;
    }
  }

  .field {
    .z-select{
      .q-field__control {
        border-radius: 6px 0 0 6px !important;

        &::before {
          border-right: none !important;
        }

        &:hover::before {
          border-color: var(--grey-3);
        }

        &::after {
          border-right: none !important;
          border-color: var(--grey-3) !important;
        }
      }
    }

    .z-input{
      .q-field__control {
        border-radius: 0 6px 6px 0 !important;

        &:hover::before {
          border-color: var(--grey-3);
        }

        &::after {
          border-color: var(--grey-3) !important;
        }
      }
    }
  }
}
</style>
