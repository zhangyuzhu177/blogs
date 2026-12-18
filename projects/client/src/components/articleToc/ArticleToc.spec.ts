/* eslint-disable vue/one-component-per-file -- 测试中多次创建应用实例挂载组件。 */
import { createApp, nextTick, ref } from 'vue'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { ITocHeading } from './toc-utils'
import ArticleToc from './index.vue'

const { setScrollPosition } = vi.hoisted(() => ({
  setScrollPosition: vi.fn(),
}))

vi.mock('../../composables/app', () => ({
  useClientApp: () => ({
    scrollEl: ref({
      setScrollPosition,
    }),
  }),
}))

const sampleHeadings: ITocHeading[] = [
  { id: 'h-2-1', text: '引言与背景', level: 2, depth: 0 },
  { id: 'h-3-2', text: '移动端适配细节', level: 3, depth: 1 },
]

async function flush() {
  await Promise.resolve()
  await nextTick()
  await new Promise(resolve => setTimeout(resolve, 0))
  await nextTick()
}

function isDrawerVisible() {
  return document.body.querySelector('.article-toc-drawer:not(.article-toc-drawer-leave-active)') !== null
}

describe('响应式文章目录组件', () => {
  let container: HTMLElement
  let app: ReturnType<typeof createApp> | undefined

  beforeEach(() => {
    vi.clearAllMocks()
    container = document.createElement('div')
    document.body.append(container)
  })

  afterEach(() => {
    app?.unmount()
    app = undefined
    container.remove()
    document.body.innerHTML = ''
  })

  it('无标题时不渲染桌面目录和移动端触发按钮', async () => {
    app = createApp(ArticleToc, { headings: [] })
    app.mount(container)
    await flush()

    expect(container.querySelector('.article-toc-desktop')).toBeNull()
    expect(container.querySelector('.article-toc-fab')).toBeNull()
  })

  it('有标题时渲染目录项，点击移动端按钮打开抽屉并支持选择跳转与关闭', async () => {
    const scrollTarget = document.createElement('div')
    scrollTarget.className = 'q-scrollarea__container'
    scrollTarget.scrollTop = 100
    scrollTarget.getBoundingClientRect = () => ({
      top: 0, bottom: 800, left: 0, right: 375, width: 375, height: 800, x: 0, y: 0, toJSON: () => ({}),
    })

    const headingEl = document.createElement('h3')
    headingEl.id = 'h-3-2'
    headingEl.getBoundingClientRect = () => ({
      top: 420, bottom: 450, left: 0, right: 300, width: 300, height: 30, x: 0, y: 420, toJSON: () => ({}),
    })
    scrollTarget.append(headingEl)
    document.body.append(scrollTarget)

    app = createApp(ArticleToc, { headings: sampleHeadings })
    app.mount(container)
    await flush()

    expect(container.querySelectorAll('.article-toc-desktop .article-toc__item')).toHaveLength(2)

    const fab = container.querySelector<HTMLButtonElement>('[aria-label="打开文章目录"]')!
    expect(fab).not.toBeNull()
    fab.click()
    await flush()

    const drawer = document.body.querySelector('.article-toc-drawer')
    expect(drawer).not.toBeNull()

    const mobileItems = document.body.querySelectorAll<HTMLButtonElement>('.article-toc-drawer .article-toc__item')
    expect(mobileItems).toHaveLength(2)
    mobileItems[1].click()
    await flush()

    expect(setScrollPosition).toHaveBeenCalledWith('vertical', expect.any(Number), 300)
    expect(isDrawerVisible()).toBe(false)
  })

  it('支持按 Escape 键与点击遮罩关闭移动端抽屉', async () => {
    app = createApp(ArticleToc, { headings: sampleHeadings })
    app.mount(container)
    await flush()

    const fab = container.querySelector<HTMLButtonElement>('[aria-label="打开文章目录"]')!
    fab.click()
    await flush()
    expect(isDrawerVisible()).toBe(true)

    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))
    await flush()
    expect(isDrawerVisible()).toBe(false)

    fab.click()
    await flush()
    expect(isDrawerVisible()).toBe(true)
    document.body.querySelector<HTMLElement>('.article-toc-drawer__backdrop')!.click()
    await flush()
    expect(isDrawerVisible()).toBe(false)
  })
})
