// What the chat shows, bubble by bubble. Bouse may send up to three messages in a row (it writes
// <next> between them), may react to the person's message (<react: 😂> at the start), and takes in
// words the person sends while it works. Saved answers already arrive split by the server; the
// answer being written is split here, as it arrives.
import type { Message } from './api'

const REACT = /<react:\s*([^<>\n]{1,16}?)\s*>/gi
const NEXT = /\s*<next\s*\/?>\s*/gi
// A tag still being written at the very end of the answer.
const UNFINISHED = /<(?:r|re|rea|reac|react|react:[^<>\n]{0,16}|n|ne|nex|next\s*\/?)$/i
const IN_A_ROW = 3

/** A part of Bouse's answer: its emoji for the person's message before it, and its messages. */
export function splitPart(content: string, writing = false) {
  let reaction: string | null = null
  let text = content.replace(REACT, (_tag, emoji: string) => {
    if (!reaction) reaction = emoji.trim()
    return ''
  })
  if (writing) text = text.replace(UNFINISHED, '')
  const parts = text.split(NEXT).map((part) => part.trim())
  const kept = parts.length > IN_A_ROW ? [...parts.slice(0, IN_A_ROW - 1), parts.slice(IN_A_ROW - 1).join('\n')] : parts
  // While writing, an empty last part is the next message on its way.
  const messages = kept.filter((part, index) => part || (writing && index === kept.length - 1))
  return { reaction: reaction as string | null, messages }
}

/** The messages as bubbles. The last bubble of an answer keeps its files, sources and state. */
export function toBubbles(messages: Message[]): Message[] {
  const out: Message[] = []
  const reactTo = (emoji: string | null) => {
    if (!emoji) return
    for (let index = out.length - 1; index >= 0; index--) {
      if (out[index].role === 'user') { out[index] = { ...out[index], assistantReaction: emoji }; return }
      if (out[index].role === 'assistant' && out[index].content.trim()) return
    }
  }
  for (const message of messages) {
    if (message.role === 'user') { out.push(message); continue }
    const writing = message.status === 'writing'
    const key = message.key || message.id
    const joined = (message.interjections || []).filter((item) => item.at !== undefined).sort((a, b) => a.at! - b.at!)
    const waiting = (message.interjections || []).filter((item) => item.at === undefined)
    const pieces: (string | { key: string; text: string })[] = []
    let from = 0
    for (const item of joined) {
      pieces.push(message.content.slice(from, item.at))
      pieces.push(item)
      from = item.at!
    }
    pieces.push(message.content.slice(from))
    const bubbles: Message[] = []
    pieces.forEach((piece, pieceIndex) => {
      if (typeof piece !== 'string') { bubbles.push({ id: piece.key, key: piece.key, role: 'user', content: piece.text }); return }
      const last = pieceIndex === pieces.length - 1
      const part = splitPart(piece, writing && last)
      // The emoji belongs on the person's message just before this part.
      if (part.reaction) {
        const before = bubbles.length ? bubbles[bubbles.length - 1] : null
        if (before?.role === 'user') bubbles[bubbles.length - 1] = { ...before, assistantReaction: part.reaction }
        else if (!bubbles.length) reactTo(part.reaction)
      }
      part.messages.forEach((text, index) => bubbles.push({ id: `${key}:${pieceIndex}:${index}`, key: `${key}:${pieceIndex}:${index}`, role: 'assistant', content: text, status: 'complete' }))
    })
    // The last bubble of Bouse's carries everything else about the answer.
    let at = -1
    for (let index = bubbles.length - 1; index >= 0; index--) if (bubbles[index].role === 'assistant') { at = index; break }
    const full = { ...message, interjections: undefined }
    if (at < 0) bubbles.push({ ...full, content: '', key })
    else bubbles[at] = { ...full, content: bubbles[at].content, key: bubbles.length === 1 ? key : bubbles[at].key }
    // A saved message with one bubble keeps its own id; a split one being written has none to react to.
    if (bubbles.length === 1 && !writing) bubbles[0] = { ...bubbles[0], id: message.id }
    out.push(...bubbles)
    for (const item of waiting) out.push({ id: item.key, key: item.key, role: 'user', content: item.text, status: 'sending' })
  }
  return out
}
