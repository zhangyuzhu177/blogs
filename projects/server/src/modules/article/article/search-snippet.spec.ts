import { plainToInstance } from 'class-transformer'
import { validate } from 'class-validator'
import { createSearchSnippet } from './search-snippet'
import { SearchArticleBodyDto } from './dto/search-article-body.dto'

describe('文章搜索片段', () => {
  it('围绕正文深处的中文关键词截取片段', () => {
    const snippet = createSearchSnippet(`${'前文'.repeat(200)}全文搜索${'后文'.repeat(200)}`, ['全文搜索'])
    expect(snippet).toContain('全文搜索')
    expect(snippet.startsWith('…')).toBe(true)
    expect(snippet.endsWith('…')).toBe(true)
    expect(snippet.length).toBeLessThanOrEqual(182)
  })

  it('去掉预览中的 Markdown 标记、HTML 和脚本内容', () => {
    expect(createSearchSnippet('# 标题\n[Vue](https://vuejs.org) 与 `C++`\n<script>alert(1)</script><b>正文</b>', ['Vue']))
      .toBe('标题 Vue 与 C++ 正文')
  })

  it('找不到关键词时回退到开头，空正文返回空字符串', () => {
    expect(createSearchSnippet('简短摘要', ['未知'])).toBe('简短摘要')
    expect(createSearchSnippet('', ['关键词'])).toBe('')
  })
})

describe('文章搜索参数', () => {
  it('接受中文和特殊字符搜索', async () => {
    const body = plainToInstance(SearchArticleBodyDto, { keyword: '  中文 C++ 100% a_b ', page: 1, pageSize: 10 })
    expect(await validate(body)).toHaveLength(0)
    expect(body.keyword).toBe('中文 C++ 100% a_b')
  })

  it.each([
    { keyword: '   ' },
    { keyword: 'a'.repeat(101) },
    { keyword: 123 },
    { keyword: 'Vue', page: 0 },
    { keyword: 'Vue', page: 1.5 },
    { keyword: 'Vue', page: 10001 },
    { keyword: 'Vue', pageSize: 31 },
    { keyword: 'Vue', pageSize: -1 },
  ])('拒绝无效参数 %j', async (input) => {
    expect((await validate(plainToInstance(SearchArticleBodyDto, input))).length).toBeGreaterThan(0)
  })
})
