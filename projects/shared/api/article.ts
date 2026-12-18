import type {
  IArticle,
  IArticleCount,
  IArticleSearchResult,
  IChangeStatusBodyDto,
  ICreateLikeBodyDto,
  IIdsDto,
  IQueryDto,
  IQueryPaginatedResData,
  ISearchArticleBodyDto,
  IUpsertArticleBodyDto,
} from 'types'
import { useRequest } from '../composables/request'

const { $post, $get, $patch, $delete } = useRequest()

/**
 * 获取文章,标签,分类数量
 */
export function getArticleAndTypeAndTagCountApi() {
  return $get<IArticleCount[]>('/article/entities/count')
}

/**
 * 获取文章列表
 * @param {IQueryDto<IArticle>} body - 查询参数
 * @param {AbortSignal} [signal] - 请求取消信号
 * @returns {Promise<IQueryPaginatedResData<IArticle>>} 分页文章列表
 */
export function queryArticleListApi(body: IQueryDto<IArticle>, signal?: AbortSignal) {
  return $post<IQueryPaginatedResData<IArticle>>('/article/entities/query', body, signal ? { signal } : undefined)
}

/** 搜索已发布文章的标题、摘要和正文。 */
export function searchArticlesApi(body: ISearchArticleBodyDto, signal?: AbortSignal) {
  return $post<IQueryPaginatedResData<IArticleSearchResult>>('/article/entities/search', body, signal ? { signal } : undefined)
}

/**
 * 获取文章详情
 */
export function gerArticleDetailApi(articleId: string) {
  return $get<IArticle>(`/article/entities/detail/${articleId}`)
}

/**
 * 发布文章
 */
export function createArticleApi(body: IUpsertArticleBodyDto) {
  return $post<string>('/article/entities/create', body)
}

/**
 * 编辑文章
 */
export function updateArticleApi(body: IUpsertArticleBodyDto, articleId: string) {
  return $patch<string>(`/article/entities/update/${articleId}`, body)
}

/**
 * 修改文章状态
 */
export function changeArticleStatusApi(body: IChangeStatusBodyDto) {
  return $post<string>('/article/entities/status', body)
}

/**
 * 删除文章
 */
export function deleteArticleApi(body: IIdsDto) {
  return $delete<number>('/article/entities/delete', body)
}

/**
 * 删除指定文章
 */
export function deleteArticleByIdApi(articleId: string) {
  return $delete<number>(`/article/entities/delete/${articleId}`)
}

/**
 * 点赞
 */
export function likeArticleApi(body: ICreateLikeBodyDto) {
  return $post<string>('/article/entities/like', body)
}
