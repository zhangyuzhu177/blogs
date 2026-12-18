import type { ISearchArticleBodyDto } from 'types'
import { Transform } from 'class-transformer'
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger'
import { IsInt, IsNotEmpty, IsOptional, IsString, Max, MaxLength, Min } from 'class-validator'

export class SearchArticleBodyDto implements ISearchArticleBodyDto {
  @ApiProperty({ description: '搜索关键词，多个关键词使用空格分隔', maxLength: 100 })
  @Transform(({ value }) => typeof value === 'string' ? value.trim() : value)
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  keyword: string

  @ApiPropertyOptional({ description: '页码', default: 1, minimum: 1, maximum: 10000 })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(10000)
  page?: number

  @ApiPropertyOptional({ description: '每页结果数', default: 10, minimum: 1, maximum: 30 })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(30)
  pageSize?: number
}
