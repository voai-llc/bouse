// Splits a stream of server-sent events into the objects they carry. Text can
// arrive cut anywhere, so what is unfinished is kept for the next piece.
export type AiEvent = { type: string; [key: string]: any }

export function createEventParser(onEvent: (event: AiEvent) => void) {
  let buffer = ''
  const read = (block: string) => {
    const line = block.split(/\r?\n/).find((item) => item.startsWith('data:'))
    if (!line) return // a keep-alive
    let event: AiEvent
    try { event = JSON.parse(line.slice(5)) } catch { return }
    onEvent(event)
  }
  return {
    push(text: string) {
      buffer += text
      const blocks = buffer.split(/\r?\n\r?\n/)
      buffer = blocks.pop() ?? ''
      blocks.forEach(read)
    },
    end() {
      if (buffer.trim()) read(buffer)
      buffer = ''
    },
  }
}
