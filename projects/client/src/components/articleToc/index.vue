<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useClientApp } from '../../composables/app'
import type { IHeadingPosition, ITocHeading } from './toc-utils'
import { resolveActiveHeadingId } from './toc-utils'

/** 组件 Props */
interface ArticleTocProps {
  /** 目录标题列表 */
  headings: ITocHeading[]
  /** 顶部固定栏默认偏移量（px） */
  scrollOffset?: number
}

/** Quasar 滚动区域暴露接口 */
interface ScrollAreaExpose {
  getScrollTarget?: () => Element | undefined
  setScrollPosition?: (axis: 'vertical' | 'horizontal', offset: number, duration?: number) => void
  $el?: Element
}

defineOptions({
  name: 'ArticleToc',
})

const props = withDefaults(defineProps<ArticleTocProps>(), {
  scrollOffset: 84,
})

const { scrollEl } = useClientApp()

/** 当前高亮标题 id */
const activeId = ref('')
/** 移动端底部抽屉开关状态 */
const isDrawerOpen = ref(false)
/** 移动端抽屉列表容器引用 */
const drawerListRef = ref<HTMLElement>()

let scrollFrame = 0
let boundScrollTarget: HTMLElement | undefined

const scrollTarget = computed<HTMLElement | undefined>(() => {
  const area = scrollEl.value as ScrollAreaExpose | undefined
  const target = area?.getScrollTarget?.()
    ?? area?.$el?.querySelector('.q-scrollarea__container')
    ?? (typeof document === 'undefined' ? undefined : document.querySelector('.q-scrollarea__container'))
  return target instanceof HTMLElement ? target : undefined
})

/**
 * 计算固定顶栏相对滚动容器的底部偏移量
 * @param {HTMLElement} [container] - 滚动容器元素
 * @returns {number} 偏移像素值
 */
function getHeaderOffset(container?: HTMLElement): number {
  if (typeof document === 'undefined')
    return props.scrollOffset

  const header = document.querySelector('header.fixed')
  if (!header)
    return props.scrollOffset

  const containerTop = container ? container.getBoundingClientRect().top : 0
  return Math.max(props.scrollOffset, header.getBoundingClientRect().bottom - containerTop)
}

/**
 * 根据当前滚动位置更新激活的目录项 id
 * @returns {void} 无
 */
function updateActiveHeading(): void {
  if (!props.headings.length || typeof document === 'undefined') {
    activeId.value = ''
    return
  }

  const container = scrollTarget.value
  const containerTop = container ? container.getBoundingClientRect().top : 0
  const positions: IHeadingPosition[] = []

  for (const item of props.headings) {
    const el = document.getElementById(item.id)
    if (!el)
      continue
    positions.push({
      id: item.id,
      top: el.getBoundingClientRect().top - containerTop,
    })
  }

  if (!positions.length) {
    activeId.value = props.headings[0].id
    return
  }

  activeId.value = resolveActiveHeadingId(positions, getHeaderOffset(container) + 24)
}

/**
 * 使用动画帧节流调度激活标题计算
 * @returns {void} 无
 */
function scheduleUpdate(): void {
  if (typeof window === 'undefined' || scrollFrame)
    return

  scrollFrame = window.requestAnimationFrame(() => {
    scrollFrame = 0
    updateActiveHeading()
  })
}

/**
 * 解绑滚动与窗口监听并清理未执行的动画帧
 * @returns {void} 无
 */
function cleanupScrollListeners(): void {
  if (scrollFrame && typeof window !== 'undefined') {
    window.cancelAnimationFrame(scrollFrame)
    scrollFrame = 0
  }
  boundScrollTarget?.removeEventListener('scroll', scheduleUpdate)
  boundScrollTarget = undefined
  if (typeof window !== 'undefined')
    window.removeEventListener('resize', scheduleUpdate)
}

/**
 * 绑定滚动容器与窗口尺寸监听
 * @returns {void} 无
 */
function bindScrollListeners(): void {
  cleanupScrollListeners()
  if (typeof window === 'undefined')
    return

  const container = scrollTarget.value
  if (container) {
    boundScrollTarget = container
    container.addEventListener('scroll', scheduleUpdate, { passive: true })
  }
  window.addEventListener('resize', scheduleUpdate, { passive: true })
}

/**
 * 点击目录项并平滑滚动到对应正文标题
 * @param {string} id - 目标标题 DOM id
 * @param {boolean} [closeDrawer=false] - 跳转后是否关闭移动端抽屉
 * @returns {void} 无
 */
function handleSelectHeading(id: string, closeDrawer = false): void {
  activeId.value = id
  if (closeDrawer)
    isDrawerOpen.value = false

  if (typeof document === 'undefined')
    return

  const targetEl = document.getElementById(id)
  if (!targetEl)
    return

  const container = scrollTarget.value
  const area = scrollEl.value as ScrollAreaExpose | undefined

  if (container) {
    const targetTop = Math.max(
      0,
      targetEl.getBoundingClientRect().top
      - container.getBoundingClientRect().top
      + container.scrollTop
      - getHeaderOffset(container)
      - 20,
    )
    if (area?.setScrollPosition)
      area.setScrollPosition('vertical', targetTop, 300)
    else if (typeof container.scrollTo === 'function')
      container.scrollTo({ top: targetTop, behavior: 'smooth' })
    else
      container.scrollTop = targetTop
    return
  }

  targetEl.scrollIntoView?.({ behavior: 'smooth', block: 'start' })
}

/**
 * 打开移动端目录抽屉并将当前激活项滚动到可视区域
 * @returns {Promise<void>} 无
 */
async function handleOpenDrawer(): Promise<void> {
  isDrawerOpen.value = true
  await nextTick()
  const activeButton = drawerListRef.value?.querySelector<HTMLElement>('.is-active')
  activeButton?.scrollIntoView?.({ block: 'nearest' })
}

/**
 * 关闭移动端目录抽屉
 * @returns {void} 无
 */
function handleCloseDrawer(): void {
  isDrawerOpen.value = false
}

/**
 * 监听 Escape 键以关闭移动端目录抽屉
 * @param {KeyboardEvent} event - 键盘事件对象
 * @returns {void} 无
 */
function handleKeydown(event: KeyboardEvent): void {
  if (event.key === 'Escape' && isDrawerOpen.value)
    handleCloseDrawer()
}

watch(
  () => props.headings,
  (list) => {
    if (!list.length) {
      activeId.value = ''
      isDrawerOpen.value = false
      return
    }
    nextTick(() => {
      bindScrollListeners()
      updateActiveHeading()
    })
  },
  { immediate: true },
)

watch(scrollTarget, () => {
  bindScrollListeners()
  updateActiveHeading()
})

onMounted(() => {
  bindScrollListeners()
  updateActiveHeading()
  if (typeof window !== 'undefined')
    window.addEventListener('keydown', handleKeydown)
})

onBeforeUnmount(() => {
  cleanupScrollListeners()
  if (typeof window !== 'undefined')
    window.removeEventListener('keydown', handleKeydown)
})
</script>

<template>
  <aside
    v-if="headings.length"
    class="article-toc-desktop"
    aria-label="文章目录"
  >
    <div class="article-toc-desktop__card">
      <div class="article-toc-desktop__header">
        <div class="article-toc-desktop__icon i-mingcute:list-ordered-line" />
        <span>目录</span>
      </div>
      <nav class="article-toc-desktop__nav" aria-label="桌面端文章目录">
        <button
          v-for="item in headings"
          :key="item.id"
          type="button"
          class="article-toc__item"
          :class="[
            `article-toc__item--depth-${item.depth}`,
            { 'is-active': activeId === item.id },
          ]"
          :title="item.text"
          @click="handleSelectHeading(item.id)"
        >
          <span class="article-toc__text">{{ item.text }}</span>
        </button>
      </nav>
    </div>
  </aside>

  <button
    v-if="headings.length"
    type="button"
    class="article-toc-fab"
    aria-label="打开文章目录"
    @click="handleOpenDrawer"
  >
    <div class="article-toc-fab__icon i-mingcute:list-ordered-line" />
    <span>目录</span>
  </button>

  <Teleport to="body">
    <Transition name="article-toc-drawer">
      <div
        v-if="isDrawerOpen && headings.length"
        class="article-toc-drawer"
        role="dialog"
        aria-modal="true"
        aria-label="文章目录"
      >
        <div class="article-toc-drawer__backdrop" @click="handleCloseDrawer" />
        <div class="article-toc-drawer__panel">
          <div class="article-toc-drawer__header">
            <div class="article-toc-drawer__title">
              <div class="article-toc-drawer__icon i-mingcute:list-ordered-line" />
              <span>文章目录</span>
            </div>
            <button
              type="button"
              class="article-toc-drawer__close"
              aria-label="关闭文章目录"
              @click="handleCloseDrawer"
            >
              <div class="i-mingcute:close-line" />
            </button>
          </div>
          <nav ref="drawerListRef" class="article-toc-drawer__nav" aria-label="移动端文章目录">
            <button
              v-for="item in headings"
              :key="item.id"
              type="button"
              class="article-toc__item article-toc__item--mobile"
              :class="[
                `article-toc__item--depth-${item.depth}`,
                { 'is-active': activeId === item.id },
              ]"
              @click="handleSelectHeading(item.id, true)"
            >
              <span class="article-toc__text">{{ item.text }}</span>
            </button>
          </nav>
        </div>
      </div>
    </Transition>
  </Teleport>
</template>

<style scoped lang="scss">
.article-toc-desktop {
  position: sticky;
  top: 96px;
  max-height: calc(100vh - 128px);
  display: flex;
  flex-direction: column;
}

.article-toc-desktop__card {
  display: flex;
  flex-direction: column;
  max-height: calc(100vh - 128px);
  padding: 16px 14px;
  border: 1px solid var(--grey-3);
  border-radius: 10px;
  background: var(--grey-1);
}

.article-toc-desktop__header {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 0 8px 12px;
  border-bottom: 1px solid var(--grey-3);
  color: var(--grey-9);
  font-size: 14px;
  font-weight: 600;
}

.article-toc-desktop__icon,
.article-toc-drawer__icon,
.article-toc-fab__icon {
  width: 16px;
  height: 16px;
  flex-shrink: 0;
}

.article-toc-desktop__nav {
  display: flex;
  flex-direction: column;
  gap: 2px;
  margin-top: 10px;
  overflow-y: auto;
  scrollbar-width: thin;
}

.article-toc__item {
  position: relative;
  display: flex;
  align-items: center;
  width: 100%;
  padding: 6px 10px;
  border: none;
  border-radius: 6px;
  background: transparent;
  color: var(--grey-6);
  font-size: 13px;
  line-height: 1.5;
  text-align: left;
  cursor: pointer;
  transition: color 150ms, background-color 150ms;

  &:hover {
    color: var(--grey-9);
    background: var(--grey-2);
  }

  &:focus-visible {
    outline: 2px solid var(--primary-1);
    outline-offset: -2px;
  }

  &.is-active {
    color: var(--primary-1);
    font-weight: 600;
    background: var(--grey-2);

    &::before {
      content: '';
      position: absolute;
      left: 0;
      top: 6px;
      bottom: 6px;
      width: 3px;
      border-radius: 2px;
      background: var(--primary-1);
    }
  }
}

.article-toc__item--depth-0 {
  padding-left: 10px;
}

.article-toc__item--depth-1 {
  padding-left: 22px;
}

.article-toc__item--depth-2 {
  padding-left: 34px;
}

.article-toc__item--depth-3 {
  padding-left: 46px;
}

.article-toc__text {
  display: -webkit-box;
  overflow: hidden;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  word-break: break-word;
}

.article-toc-fab {
  display: none;
  position: fixed;
  left: 24px;
  bottom: 24px;
  z-index: 100;
  align-items: center;
  gap: 6px;
  height: 40px;
  padding: 0 14px;
  border: 1px solid var(--grey-3);
  border-radius: 999px;
  background: var(--grey-1);
  color: var(--grey-8);
  font-size: 13px;
  font-weight: 600;
  box-shadow: 0 10px 26px rgba(15, 23, 42, 0.12);
  cursor: pointer;
  transition: transform 150ms, box-shadow 150ms, background-color 150ms;

  &:hover {
    background: var(--grey-2);
    transform: translateY(-1px);
  }

  &:focus-visible {
    outline: 2px solid var(--primary-1);
    outline-offset: 2px;
  }
}

.article-toc-drawer {
  position: fixed;
  inset: 0;
  z-index: 1000;
  display: flex;
  flex-direction: column;
  justify-content: flex-end;
}

.article-toc-drawer__backdrop {
  position: absolute;
  inset: 0;
  background: rgba(15, 23, 42, 0.45);
}

.article-toc-drawer__panel {
  position: relative;
  display: flex;
  flex-direction: column;
  width: 100%;
  max-height: 70vh;
  padding: 16px 16px calc(16px + env(safe-area-inset-bottom));
  border-top: 1px solid var(--grey-3);
  border-radius: 16px 16px 0 0;
  background: var(--grey-1);
  box-shadow: 0 -12px 32px rgba(15, 23, 42, 0.16);
}

.article-toc-drawer__header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding-bottom: 12px;
  border-bottom: 1px solid var(--grey-3);
}

.article-toc-drawer__title {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  color: var(--grey-9);
  font-size: 15px;
  font-weight: 600;
}

.article-toc-drawer__close {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 36px;
  height: 36px;
  border: 1px solid var(--grey-3);
  border-radius: 8px;
  background: var(--grey-1);
  color: var(--grey-7);
  cursor: pointer;

  &:hover {
    background: var(--grey-2);
    color: var(--grey-9);
  }
}

.article-toc-drawer__nav {
  display: flex;
  flex-direction: column;
  gap: 4px;
  margin-top: 12px;
  overflow-y: auto;
  overscroll-behavior: contain;
}

.article-toc__item--mobile {
  min-height: 40px;
  padding-top: 8px;
  padding-bottom: 8px;
  font-size: 14px;
}

.article-toc-drawer-enter-active,
.article-toc-drawer-leave-active {
  transition: opacity 200ms ease;

  .article-toc-drawer__panel {
    transition: transform 220ms ease;
  }
}

.article-toc-drawer-enter-from,
.article-toc-drawer-leave-to {
  opacity: 0;

  .article-toc-drawer__panel {
    transform: translateY(100%);
  }
}

@media (max-width: 1180px) {
  .article-toc-desktop {
    display: none;
  }

  .article-toc-fab {
    display: inline-flex;
  }
}

@media (max-width: 640px) {
  .article-toc-fab {
    left: 12px;
    bottom: 12px;
  }
}
</style>
