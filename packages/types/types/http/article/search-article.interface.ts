import type { IArticle } from '../../entities/article.interface'

export interface ISearchArticleBodyDto {
  keyword: string
  page?: number
  pageSize?: number
}

export interface IArticleSearchResult extends Pick<IArticle, 'id' | 'name' | 'createdAt'> {
  /** 关键词附近的纯文本片段，不包含 HTML。 */
  snippet: string
  matchField: 'name' | 'abstract' | 'content'
}
