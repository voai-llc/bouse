// Suggested replies. The assistant ends an answer with <suggestion: text> for each message the
// person could send next; Bouse shows them as buttons instead of text. The same rules as the
// website's aiSuggestions.js (see the backend's AI_CHAT.md).
export const MAX_SUGGESTIONS = 3
// The model sometimes leaves out the closing ">" or puts several tags on one line, so a tag also
// ends at the next tag or at the end of the line. Only a finished answer may end a tag at its end.
const TAG = /<suggestion:\s*([^<>\n]{1,200}?)\s*(?:>|(?=<)|(?=\n)|$)/gi
const TAG_WRITING = /<suggestion:\s*([^<>\n]{1,200}?)\s*(?:>|(?=<)|(?=\n))/gi
// A tag still being written, at the very end of a streaming answer.
const UNFINISHED = /<(?:s|su|sug|sugg|sugge|sugges|suggest|suggesti|suggestio|suggestion\b[^<>\n]*)$/i

/** Splits an answer into what is shown and its suggestions. A tag inside a code block is code. */
export function splitSuggestions(content: string, writing = false) {
  const suggestions: string[] = []
  const parts = String(content || '').split(/(```[\s\S]*?(?:```|$))/)
  let text = parts.map((part, index) => {
    if (index % 2) return part
    let removed = false
    const rest = part.replace(writing ? TAG_WRITING : TAG, (_match, words: string) => {
      const suggestion = words.replace(/\s+/g, ' ').trim()
      if (suggestion && !suggestions.includes(suggestion)) suggestions.push(suggestion)
      removed = true
      return ''
    })
    // A paragraph that held only tags is left empty.
    return removed ? rest.replace(/<p>\s*<\/p>/gi, '') : rest
  }).join('')
  if (writing && !/```[^`]*$/.test(text)) text = text.replace(UNFINISHED, '')
  return { text: suggestions.length || writing ? text.trimEnd() : text, suggestions: suggestions.slice(0, MAX_SUGGESTIONS) }
}
