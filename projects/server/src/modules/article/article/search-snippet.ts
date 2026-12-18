/** 只用于结果预览；原始文章内容始终由 Vue 作为文本渲染。 */
export function createSearchSnippet(source: string, keywords: string[], length = 180) {
  const text = source
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/^\s{0,3}(?:#{1,6}\s+|>\s*|[-*+]\s+)/gm, '')
    .replace(/```[^\n]*\n?/g, '')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/\s+/g, ' ')
    .trim()

  const normalized = text.toLowerCase()
  const matches = keywords
    .map(keyword => normalized.indexOf(keyword.toLowerCase()))
    .filter(index => index >= 0)
  const firstMatch = matches.length ? Math.min(...matches) : 0
  const start = Math.min(Math.max(0, firstMatch - 45), Math.max(0, text.length - length))
  const end = Math.min(text.length, start + length)

  return `${start > 0 ? '…' : ''}${text.slice(start, end)}${end < text.length ? '…' : ''}`
}
