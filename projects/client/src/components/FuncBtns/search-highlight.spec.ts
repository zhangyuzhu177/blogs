import { createApp, h } from 'vue'
import { describe, expect, it } from 'vitest'
import SearchHighlight from './SearchHighlight.vue'
import { splitSearchHighlight } from './search-highlight'

describe('搜索关键词高亮', () => {
  it('保留原文并高亮中文、英文的每次出现', () => {
    const text = 'Vue 全文搜索：vue 与搜索'
    const parts = splitSearchHighlight(text, ' VUE   搜索 ')
    expect(parts.map(part => part.text).join('')).toBe(text)
    expect(parts.filter(part => part.highlighted).map(part => part.text)).toEqual(['Vue', '搜索', 'vue', '搜索'])
  })

  it('把正则元字符和 SQL 通配符视为字面字符', () => {
    const parts = splitSearchHighlight('C++ [a-z] 100% a_b .* aXb', 'C++ [a-z] % a_b .*')
    expect(parts.filter(part => part.highlighted).map(part => part.text)).toEqual(['C++', '[a-z]', '%', 'a_b', '.*'])
  })

  it('优先匹配较长的重叠关键词', () => {
    expect(splitSearchHighlight('Vue.js', 'Vue Vue.js')).toEqual([{ text: 'Vue.js', highlighted: true }])
  })

  it('空白搜索不创建高亮', () => {
    expect(splitSearchHighlight('全文搜索', '   ')).toEqual([{ text: '全文搜索', highlighted: false }])
  })

  it('文章片段和关键词中的 HTML 始终显示为文本', () => {
    const text = '<img src=x onerror="alert(1)"><script>alert(2)</script>'
    const container = document.createElement('div')
    const app = createApp({ render: () => h(SearchHighlight, { text, keyword: '<img script' }) })
    app.mount(container)
    try {
      expect(container.textContent).toBe(text)
      expect(container.querySelectorAll('img, script')).toHaveLength(0)
      expect(container.querySelectorAll('mark')).toHaveLength(3)
    }
    finally {
      app.unmount()
    }
  })
})
