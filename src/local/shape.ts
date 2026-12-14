// Splits a finished own-key answer into the messages it is saved as: words the person sent
// meanwhile go between them, <next> starts a new message (3 at most), and a <react: emoji> at the
// start of a part is Bouse's reaction to the message before it.
const ALLOWED = ['❤️', '👍', '😂', '😮', '😢', '🔥', '🎉', '🙏']
const REACT = /<react:\s*([^<>\n]{1,16}?)\s*>/i
const MAX_PARTS = 3

export type Row = { role: 'assistant' | 'user'; content: string } | { role: 'reaction'; reaction: string }

export function splitAnswer(content: string, turns: { at: number; text: string }[] = []): Row[] {
  const rows: Row[] = []
  let from = 0
  const segments: { text: string; after?: string }[] = []
  for (const turn of [...turns].sort((a, b) => a.at - b.at)) {
    segments.push({ text: content.slice(from, turn.at), after: turn.text })
    from = turn.at
  }
  segments.push({ text: content.slice(from) })
  for (const segment of segments) {
    let text = segment.text
    const found = text.match(REACT)
    if (found) {
      const emoji = found[1].trim()
      if (ALLOWED.includes(emoji)) rows.push({ role: 'reaction', reaction: emoji })
      text = text.replace(new RegExp(REACT.source, 'gi'), '')
    }
    const parts = text.split(/<next>/i).map((part) => part.trim()).filter(Boolean)
    const kept = parts.length > MAX_PARTS ? [...parts.slice(0, MAX_PARTS - 1), parts.slice(MAX_PARTS - 1).join('\n\n')] : parts
    kept.forEach((part) => rows.push({ role: 'assistant', content: part }))
    if (segment.after) rows.push({ role: 'user', content: segment.after })
  }
  return rows
}
