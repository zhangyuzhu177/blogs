import { DataSource, EntitySchema } from 'typeorm'
import type { Article } from '../../../entities/article'
import { ArticleSearchService } from './article-search.service'

describe('文章全文搜索', () => {
  let search: ArticleSearchService
  let query: ReturnType<ReturnType<DataSource['getRepository']>['createQueryBuilder']>
  let execute: jest.SpyInstance

  beforeEach(async () => {
    // 使用真实的 MySQL QueryBuilder 生成 SQL，不建立数据库连接。
    const source = new DataSource({
      type: 'mysql',
      database: 'search_test',
      entities: [new EntitySchema({
        name: 'article_search_fixture',
        columns: {
          id: { type: String, primary: true },
          name: { type: String },
          abstract: { type: 'text' },
          content: { type: 'text' },
          createdAt: { type: Date },
          status: { type: Boolean },
        },
      })],
    })
    await (source as any).buildMetadatas()
    const repository = source.getRepository<Article>('article_search_fixture')
    query = repository.createQueryBuilder('article')
    jest.spyOn(repository, 'createQueryBuilder').mockReturnValue(query as any)
    execute = jest.spyOn(query, 'getManyAndCount').mockResolvedValue([[], 0])
    search = new ArticleSearchService(repository)
  })

  it('只查询已发布文章，所有关键词都必须匹配标题、摘要或正文', async () => {
    await search.search({ keyword: ' Vue  中文 ' })
    const [sql, parameters] = query.getQueryAndParameters()
    expect(sql).toContain('WHERE `article`.`status` = ? AND (')
    for (const field of ['name', 'abstract', 'content'])
      expect(sql).toContain(`LOWER(\`article\`.\`${field}\`)`)
    expect(sql).toContain(') AND (')
    expect(parameters).toContain(true)
    expect(parameters).toContain('vue')
    expect(parameters).toContain('中文')
    expect(sql).toContain('ORDER BY relevance DESC')
    expect(sql).toContain('LIMIT 10')
  })

  it('把引号、百分号、下划线和 SQL 片段作为参数绑定', async () => {
    await search.search({ keyword: '%\'_ OR 1=1 --' })
    const [sql, parameters] = query.getQueryAndParameters()
    expect(sql).not.toContain('%\'_')
    expect(sql).not.toContain('1=1')
    expect(parameters).toContain('%\'_')
    expect(parameters).toContain('1=1')
    expect(sql).toContain('LOCATE(')
  })

  it('按页查询并只返回命中片段，不返回完整正文', async () => {
    execute.mockResolvedValue([[{
      id: 'article-1',
      name: '搜索实现',
      abstract: '功能介绍',
      content: `${'前文'.repeat(200)}C++ 搜索${'后文'.repeat(200)}`,
      createdAt: new Date('2026-01-01'),
    }], 21])
    const result = await search.search({ keyword: 'C++', page: 2, pageSize: 10 })
    expect(query.getQuery()).toContain('LIMIT 10 OFFSET 10')
    expect(result).toMatchObject({ page: 2, pageSize: 10, total: 21 })
    expect(result.data[0]).toMatchObject({ id: 'article-1', matchField: 'content' })
    expect(result.data[0].snippet).toContain('C++')
    expect(result.data[0]).not.toHaveProperty('content')
    expect(result.data[0]).not.toHaveProperty('abstract')
  })

  it('摘要命中时展示摘要，空关键词不执行查询', async () => {
    execute.mockResolvedValue([[{
      id: 'article-1', name: '技术文章', abstract: '有关 Vue 的介绍', content: '其他正文', createdAt: new Date(),
    }], 1])
    expect((await search.search({ keyword: 'Vue' })).data[0])
      .toMatchObject({ matchField: 'abstract', snippet: '有关 Vue 的介绍' })
    execute.mockClear()
    expect(await search.search({ keyword: '  ' })).toMatchObject({ total: 0, data: [] })
    expect(execute).not.toHaveBeenCalled()
  })
})
