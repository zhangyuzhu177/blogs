/* eslint-disable vue/one-component-per-file -- 测试中使用轻量组件替身。 */
import { Like } from 'typeorm'
import { createApp, defineComponent, h, nextTick } from 'vue'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { IArticle, IQueryPaginatedResData } from 'types'
import { queryArticleListApi } from 'shared/api/article'
import SearchBtn from './SearchBtn.vue'

const { push } = vi.hoisted(() => ({ push: vi.fn() }))
vi.mock('vue-router', () => ({ useRouter: () => ({ push }) }))
vi.mock('shared/api/article', () => ({ queryArticleListApi: vi.fn() }))
vi.mock('shared/api/gallery', () => ({ queryGalleryListApi: vi.fn() }))

function result(name: string, total = 1): IQueryPaginatedResData<IArticle> {
  return {
    page: 1,
    pageSize: 10,
    total,
    data: [{ id: name, name, createdAt: new Date('2026-01-01') } as IArticle],
  }
}

async function flush() {
  await Promise.resolve()
  await nextTick()
  await Promise.resolve()
  await nextTick()
}

describe('搜索弹窗', () => {
  let container: HTMLElement
  let app: ReturnType<typeof createApp>
  let input: HTMLInputElement

  async function type(value: string) {
    input.value = value
    input.dispatchEvent(new Event('input'))
    await flush()
  }

  beforeEach(async () => {
    vi.clearAllMocks()
    container = document.createElement('div')
    document.body.append(container)
    app = createApp(SearchBtn)
    app.component('QBtn', defineComponent({
      props: ['label'], setup: (props, { slots }) => () => h('button', props.label || slots.default?.()),
    }))
    app.component('ZDialog', defineComponent({
      props: ['modelValue'], setup: (props, { slots }) => () => props.modelValue ? h('div', slots.default?.()) : null,
    }))
    app.component('ZInput', defineComponent({
      props: ['modelValue'],
      emits: ['update:modelValue'],
      setup: (props, { emit }) => () => h('input', {
        value: props.modelValue,
        onInput: (event: Event) => emit('update:modelValue', (event.target as HTMLInputElement).value),
      }),
    }))
    app.component('ZSelect', defineComponent({ setup: () => () => h('span', '文章') }))
    app.component('ZEmpty', defineComponent({ props: ['label'], setup: props => () => h('p', props.label) }))
    app.mount(container)
    container.querySelector<HTMLButtonElement>('[aria-label="站内搜索"]')!.click()
    await flush()
    input = container.querySelector('input')!
  })

  afterEach(() => {
    app.unmount()
    container.remove()
  })

  it('只根据标题搜索并高亮标题，点击结果跳转', async () => {
    vi.mocked(queryArticleListApi).mockResolvedValue(result('C++'))
    await type(' C++ ')
    expect(queryArticleListApi).toHaveBeenCalledWith({
      where: { name: Like('%C++%'), status: true },
      select: { id: true, name: true, createdAt: true },
      pagination: { page: 1, pageSize: 10 },
      order: { createdAt: 'DESC', id: 'ASC' },
    }, expect.any(AbortSignal))
    expect(container.querySelectorAll('mark')).toHaveLength(1)
    expect(container.textContent).not.toContain('正文匹配')
    container.querySelector<HTMLButtonElement>('.article-search-result')!.click()
    await flush()
    expect(push).toHaveBeenCalledWith('/archives/article?articleId=C++')
  })

  it('旧请求晚返回时不覆盖新搜索结果', async () => {
    let resolveOld!: (value: ReturnType<typeof result>) => void
    vi.mocked(queryArticleListApi)
      .mockImplementationOnce(() => new Promise((resolve) => { resolveOld = resolve }))
      .mockResolvedValueOnce(result('新结果'))
    await type('旧')
    const oldSignal = vi.mocked(queryArticleListApi).mock.calls[0][1]!
    await type('新')
    expect(oldSignal.aborted).toBe(true)
    resolveOld(result('旧结果'))
    await flush()
    expect(container.textContent).toContain('新结果')
    expect(container.textContent).not.toContain('旧结果')
  })

  it('空白不请求，翻页后修改关键词回到第一页', async () => {
    vi.mocked(queryArticleListApi).mockResolvedValue(result('Vue', 21))
    await type('   ')
    expect(queryArticleListApi).not.toHaveBeenCalled()
    await type('Vue')
    container.querySelector<HTMLButtonElement>('[aria-label="下一页"]')!.click()
    await flush()
    expect(vi.mocked(queryArticleListApi).mock.lastCall?.[0].pagination?.page).toBe(2)
    await type('中文')
    expect(vi.mocked(queryArticleListApi).mock.lastCall?.[0].pagination?.page).toBe(1)
  })

  it('请求失败可以重试，关闭时取消请求并重置关键词', async () => {
    vi.mocked(queryArticleListApi).mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce(result('Vue'))
    await type('Vue')
    expect(container.textContent).toContain('搜索失败')
    Array.from(container.querySelectorAll('button')).find(button => button.textContent === '重试')!.click()
    await flush()
    expect(container.textContent).toContain('Vue')
    container.querySelector<HTMLButtonElement>('[aria-label="关闭搜索"]')!.click()
    await flush()
    expect(vi.mocked(queryArticleListApi).mock.lastCall?.[1]?.aborted).toBe(true)
  })
})
