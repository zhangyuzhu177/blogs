import { Module } from '@nestjs/common'
import { TypeOrmModule } from '@nestjs/typeorm'

import { Article } from 'src/entities/article'
import { ArticleTag } from 'src/entities/article-tag'
import { ArticleType } from 'src/entities/article-type'
import { AgentModule } from 'src/modules/agent/agent.module'

import { ArticleService } from './article.service'
import { ArticleTagService } from './tag/tag.service'
import { ArticleTypeService } from './type/type.service'
import { ArticleTagController } from './tag/tag.controller'
import { ArticleTypeController } from './type/type.controller'
import { ArticleEntitiesService } from './article/article.service'
import { ArticleEntitiesController } from './article/article.controller'
import { ArticleSearchService } from './article/article-search.service'

@Module({
  imports: [
    TypeOrmModule.forFeature([Article, ArticleType, ArticleTag]),
    AgentModule,
  ],
  providers: [
    ArticleService,
    ArticleTagService,
    ArticleTypeService,
    ArticleEntitiesService,
    ArticleSearchService,
  ],
  exports: [
    ArticleService,
    ArticleTagService,
    ArticleTypeService,
    ArticleEntitiesService,
  ],
  controllers: [
    ArticleTagController,
    ArticleTypeController,
    ArticleEntitiesController,
  ],
})
export class ArticleModule {}
