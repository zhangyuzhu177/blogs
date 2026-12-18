/** 目录最大缩进深度（对应 0~3 共 4 级缩进） */
export const MAX_TOC_DEPTH = 3

/** md-editor-v3 返回的原始标题项 */
export interface ICatalogHeading {
  /** 标题文本 */
  text: string
  /** 标题层级（1~6） */
  level: number
}

/** 归一化后的目录项 */
export interface ITocHeading {
  /** 对应正文标题 DOM 元素 id */
  id: string
  /** 标题展示文本 */
  text: string
  /** 原始标题层级（1~6） */
  level: number
  /** 归一化缩进层级（0~MAX_TOC_DEPTH） */
  depth: number
}

/** 标题位置测量信息 */
export interface IHeadingPosition {
  /** 标题 DOM 元素 id */
  id: string
  /** 标题相对滚动容器顶部的偏移量（px） */
  top: number
}

/**
 * 将 Markdown 解析出的标题列表转换为带 1-based DOM id 与归一化缩进深度的目录数据
 * @param {ICatalogHeading[]} catalog - md-editor-v3 输出的标题列表
 * @param {(text: string, level: number, index: number) => string} getHeadingId - 标题 id 生成函数
 * @returns {ITocHeading[]} 可用于渲染目录的标题数组
 */
export function buildTocHeadings(
  catalog: ICatalogHeading[],
  getHeadingId: (text: string, level: number, index: number) => string,
): ITocHeading[] {
  if (!catalog.length)
    return []

  // md-editor-v3 渲染 DOM 时传入的 index 为 1-based，需在过滤空标题前生成 id 以保证一一对应
  const rawHeadings = catalog
    .map((item, idx) => ({
      id: getHeadingId(item.text, item.level, idx + 1),
      text: item.text.trim(),
      level: item.level,
    }))
    .filter(item => item.text.length > 0)

  if (!rawHeadings.length)
    return []

  const minLevel = Math.min(...rawHeadings.map(item => item.level))

  return rawHeadings.map(item => ({
    ...item,
    depth: Math.min(MAX_TOC_DEPTH, Math.max(0, item.level - minLevel)),
  }))
}

/**
 * 根据各标题相对滚动容器的位置计算当前激活标题 id
 * @param {IHeadingPosition[]} positions - 按文档流顺序排列的标题位置列表
 * @param {number} threshold - 判定标题已滚入阅读区的顶部阈值（px）
 * @returns {string} 当前激活的标题 id，无标题时返回空字符串
 */
export function resolveActiveHeadingId(
  positions: IHeadingPosition[],
  threshold: number,
): string {
  if (!positions.length)
    return ''

  let activeId = positions[0].id

  for (const item of positions) {
    if (item.top <= threshold)
      activeId = item.id
    else
      break
  }

  return activeId
}
