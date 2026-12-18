import { Repository } from 'typeorm'
import type { IArticleSearchResult, IQueryPaginatedResData } from 'types'
import { Injectable } from '@nestjs/common'
import { InjectRepository } from '@nestjs/typeorm'

import { Article } from '../../../entities/article'
import type { SearchArticleBodyDto } from './dto/search-article-body.dto'
import { createSearchSnippet } from './search-snippet'

@Injectable()
export class ArticleSearchService {
  constructor(
    @InjectRepository(Article)
    private readonly _articleRepo: Repository<Article>,
  ) {}

  public async search(body: SearchArticleBodyDto): Promise<IQueryPaginatedResData<IArticleSearchResult>> {
    const keyword = body.keyword.trim().replace(/\s+/g, ' ').toLowerCase()
    const keywords = [...new Set(keyword.split(' ').filter(Boolean))]
    const page = body.page ?? 1
    const pageSize = body.pageSize ?? 10

    if (!keywords.length)
      return { page, pageSize, total: 0, data: [] }

    const query = this._articleRepo.createQueryBuilder('article')
      .select(['article.id', 'article.name', 'article.abstract', 'article.content', 'article.createdAt'])
      .where('article.status = :published', { published: true })

    // LOCATE 按字面匹配，不会把用户输入的 %、_ 当成 SQL 通配符。
    const relevance = [
      'CASE WHEN LOWER(article.name) = :phrase THEN 1000 WHEN LOCATE(:phrase, LOWER(article.name)) > 0 THEN 100 ELSE 0 END',
    ]
    query.setParameter('phrase', keyword)

    keywords.forEach((term, index) => {
      const parameter = `keyword${index}`
      const fields = ['name', 'abstract', 'content'] as const
      const matches = fields.map(field => `LOCATE(:${parameter}, LOWER(article.${field})) > 0`)
      query.andWhere(`(${matches.join(' OR ')})`, { [parameter]: term })
      matches.forEach((match, fieldIndex) => {
        relevance.push(`CASE WHEN ${match} THEN ${[10, 3, 1][fieldIndex]} ELSE 0 END`)
      })
    })

    const [articles, total] = await query
      .addSelect(relevance.join(' + '), 'relevance')
      .orderBy('relevance', 'DESC')
      .addOrderBy('article.createdAt', 'DESC')
      .addOrderBy('article.id', 'ASC')
      .skip((page - 1) * pageSize)
      .take(pageSize)
      .getManyAndCount()

    return {
      page,
      pageSize,
      total,
      data: articles.map((article) => {
        const containsKeyword = (text: string) => keywords.some(term => (text || '').toLowerCase().includes(term))
        const matchField = containsKeyword(article.name) ? 'name' : containsKeyword(article.abstract) ? 'abstract' : 'content'
        // 正文命中时优先给出正文片段，避免标题匹配掩盖真正有用的上下文。
        const source = containsKeyword(article.content) ? article.content : article.abstract || article.content
        return {
          id: article.id,
          name: article.name,
          createdAt: article.createdAt,
          snippet: createSearchSnippet(source || '', keywords),
          matchField,
        }
      }),
    }
  }
}
