export interface SearchTextPart {
  text: string
  highlighted: boolean
}

/** 返回文本片段，由模板渲染，避免把文章或关键词作为 HTML 注入。 */
export function splitSearchHighlight(text: string, keyword: string): SearchTextPart[] {
  const keywords = [...new Set(keyword.trim().split(/\s+/).filter(Boolean))]
    .sort((left, right) => right.length - left.length)

  if (!keywords.length)
    return [{ text, highlighted: false }]

  const pattern = keywords.map(term => term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')
  const matcher = new RegExp(pattern, 'gi')
  const parts: SearchTextPart[] = []
  let cursor = 0

  for (const match of text.matchAll(matcher)) {
    const index = match.index!
    if (index > cursor)
      parts.push({ text: text.slice(cursor, index), highlighted: false })
    parts.push({ text: match[0], highlighted: true })
    cursor = index + match[0].length
  }

  if (cursor < text.length)
    parts.push({ text: text.slice(cursor), highlighted: false })

  return parts
}
