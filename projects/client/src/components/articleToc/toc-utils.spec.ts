import { describe, expect, it } from 'vitest'
import { buildTocHeadings, resolveActiveHeadingId } from './toc-utils'

function createHeadingId(_text: string, level: number, index: number) {
  return `h-${level}-${index}`
}

describe('文章目录工具函数', () => {
  it('空列表或全空白标题返回空数组', () => {
    expect(buildTocHeadings([], createHeadingId)).toEqual([])
    expect(buildTocHeadings([{ text: '   ', level: 2 }], createHeadingId)).toEqual([])
  })

  it('过滤空标题时不偏移后续标题的 1-based DOM id，并归一化缩进深度', () => {
    const result = buildTocHeadings([
      { text: '背景介绍', level: 2 },
      { text: '   ', level: 3 },
      { text: '核心设计', level: 3 },
      { text: '极端深层标题', level: 6 },
    ], createHeadingId)

    expect(result).toEqual([
      { id: 'h-2-1', text: '背景介绍', level: 2, depth: 0 },
      { id: 'h-3-3', text: '核心设计', level: 3, depth: 1 },
      { id: 'h-6-4', text: '极端深层标题', level: 6, depth: 3 },
    ])
  })

  it('根据滚动阈值准确解析当前激活标题', () => {
    expect(resolveActiveHeadingId([], 100)).toBe('')

    const positions = [
      { id: 'h-2-1', top: -120 },
      { id: 'h-3-2', top: 48 },
      { id: 'h-3-3', top: 260 },
    ]
    expect(resolveActiveHeadingId(positions, 100)).toBe('h-3-2')

    const allBelow = [
      { id: 'h-2-1', top: 180 },
      { id: 'h-3-2', top: 420 },
    ]
    expect(resolveActiveHeadingId(allBelow, 100)).toBe('h-2-1')
  })
})
