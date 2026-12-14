// The agent loop for own-key mode, run on the phone: it asks the person's own provider (any
// OpenAI-compatible chat completions API), runs the tools it calls, and goes round again until it
// answers. It knows nothing of React Native: fetch and the tools are passed in, so it can be tested.
import { ApiError } from '../errors'
import type { AiEvent } from '../sse'

export type Provider = { baseUrl: string; apiKey: string; model: string }
export type ToolDef = { name: string; description: string; parameters: Record<string, unknown> }
export type ToolResult = {
  /** What the model reads back. */
  result: unknown
  /** A file, chart, page or card shown under the answer. */
  file?: Record<string, any>
  source?: { title?: string; url: string }
}
export type Tool = {
  def: ToolDef
  run: (args: any, signal: AbortSignal) => Promise<ToolResult>
  /** A few words for the status line while it runs. */
  status?: (args: any) => AiEvent | null
  /** What to ask the person before it runs, or null when it only reads. */
  approval?: (args: any) => { title: string; detail: string } | null
}
export type ChatTurn = { role: 'system' | 'user' | 'assistant' | 'tool'; content: any; tool_calls?: any[]; tool_call_id?: string; reasoning_content?: string }
export type Inbox = { take: () => string[]; waiting: () => boolean }

type Options = {
  provider: Provider
  fetch: (url: string, init: any) => Promise<any>
  messages: ChatTurn[]
  tools: Tool[]
  signal: AbortSignal
  onEvent: (event: AiEvent) => void
  /** Asks the person to allow an action; resolves with their tap. */
  approve: (request: { title: string; detail: string }) => Promise<boolean>
  inbox?: Inbox
  maxSteps?: number
}

const NAME = /^[a-zA-Z0-9_-]{1,64}$/
const RESULT_CHARS = 20_000

/** Reads a streamed chat completion: its words, its tool calls (which arrive in pieces) and its reasoning. */
async function readCompletion(response: any, onText: (text: string) => void) {
  let text = ''
  let reasoning = ''
  let finish = ''
  const calls: { id: string; type: 'function'; function: { name: string; arguments: string } }[] = []
  const handle = (line: string) => {
    if (!line.startsWith('data:')) return
    const data = line.slice(5).trim()
    if (!data || data === '[DONE]') return
    let chunk: any
    try { chunk = JSON.parse(data) } catch { return }
    if (chunk.error) throw new ApiError(chunk.error.message || 'The provider returned an error.', { answered: true })
    const choice = chunk.choices?.[0]
    if (!choice) return
    const delta = choice.delta || choice.message || {}
    if (typeof delta.content === 'string' && delta.content) { text += delta.content; onText(delta.content) }
    const thought = delta.reasoning_content ?? delta.reasoning
    if (typeof thought === 'string') reasoning += thought
    for (const piece of delta.tool_calls || []) {
      const at = typeof piece.index === 'number' ? piece.index : calls.length
      calls[at] ||= { id: '', type: 'function', function: { name: '', arguments: '' } }
      if (piece.id) calls[at].id = piece.id
      if (piece.function?.name) calls[at].function.name += piece.function.name
      if (piece.function?.arguments) calls[at].function.arguments += piece.function.arguments
    }
    if (choice.finish_reason) finish = choice.finish_reason
  }
  const type = String(response.headers?.get?.('content-type') || '')
  if (!type.includes('event-stream') || !response.body?.getReader) {
    // A provider that ignored stream: true answers in one piece.
    const body = await response.text()
    if (type.includes('json')) handle(`data: ${body}`)
    else body.split(/\r?\n/).forEach(handle)
  } else {
    const reader = response.body.getReader()
    const decoder = new TextDecoder()
    let buffer = ''
    try {
      for (;;) {
        const { value, done } = await reader.read()
        if (value) buffer += decoder.decode(value, { stream: true })
        const lines = buffer.split(/\r?\n/)
        buffer = lines.pop() ?? ''
        lines.forEach(handle)
        if (done) break
      }
      if (buffer) handle(buffer)
    } finally {
      reader.cancel?.().catch?.(() => {})
    }
  }
  return { text, reasoning, finish, calls: calls.filter(Boolean).map((call, index) => ({ ...call, id: call.id || `call_${Date.now()}_${index}` })) }
}

async function providerError(response: any) {
  const body = await response.text().catch(() => '')
  let message = ''
  try { const data = JSON.parse(body); message = data.error?.message || data.message || data.detail || '' } catch { message = body.slice(0, 200) }
  const status = response.status
  const said = status === 401 || status === 403 ? 'Your provider did not accept the key. Check it in your account settings.'
    : status === 404 ? `Your provider does not know this model or address${message ? `: ${message}` : '.'}`
      : status === 429 ? `Your provider is limiting requests or your balance is empty${message ? `: ${message}` : '.'}`
        : `Your provider returned an error (${status})${message ? `: ${message}` : '.'}`
  return new ApiError(said, { status, answered: true })
}

/**
 * Runs one answer. Returns the words written (all rounds together), the files and sources, and
 * `turns`: the person's words that arrived meanwhile, with where in the words each one came.
 */
export async function runAgent({ provider, fetch, messages, tools, signal, onEvent, approve, inbox, maxSteps = 10 }: Options) {
  const offered = tools.filter((tool) => NAME.test(tool.def.name))
  const byName = new Map(offered.map((tool) => [tool.def.name, tool]))
  let content = ''
  const files: Record<string, any>[] = []
  const sources: { title?: string; url: string }[] = []
  const turns: { at: number; text: string }[] = []
  let useTools = offered.length > 0
  const keepReasoning = /deepseek/i.test(provider.baseUrl) || /deepseek/i.test(provider.model)

  for (let step = 0; step <= maxSteps; step += 1) {
    for (const text of inbox?.take() || []) {
      turns.push({ at: content.length, text })
      messages.push({ role: 'user', content: text })
      onEvent({ type: 'interjected', text, at: content.length })
    }
    const mayCall = useTools && step < maxSteps
    const body = {
      model: provider.model, messages, stream: true,
      ...(useTools ? { tools: offered.map((tool) => ({ type: 'function', function: tool.def })), tool_choice: mayCall ? 'auto' : 'none' } : {}),
    }
    let response: any
    try {
      response = await fetch(`${provider.baseUrl}/chat/completions`, {
        method: 'POST', signal,
        headers: { 'Content-Type': 'application/json', Accept: 'text/event-stream', Authorization: `Bearer ${provider.apiKey}` },
        body: JSON.stringify(body),
      })
    } catch (error) {
      if (signal.aborted) throw error
      throw new ApiError('Could not reach your provider. Check your connection.')
    }
    if (!response.ok) {
      // A provider or model without tools: answer without them.
      if (useTools && response.status === 400 && !content) {
        const failure = await providerError(response)
        if (/tool|function/i.test(failure.message)) { useTools = false; step -= 1; continue }
        throw failure
      }
      throw await providerError(response)
    }
    // Words written after a tool step start a new message instead of running on.
    let fresh = step > 0
    const result = await readCompletion(response, (text) => {
      if (fresh && text && content.trim() && !/<next>\s*$/i.test(content)) { content += '<next>'; onEvent({ type: 'delta', text: '<next>' }) }
      if (text) fresh = false
      content += text
      onEvent({ type: 'delta', text })
    })
    const calls = mayCall ? result.calls : []
    if (!calls.length) {
      // Something new from the person arrived while this was written: answer it too.
      if (inbox?.waiting() && step < maxSteps) { messages.push({ role: 'assistant', content: result.text }); continue }
      break
    }
    messages.push({ role: 'assistant', content: result.text || null, tool_calls: calls, ...(keepReasoning && result.reasoning ? { reasoning_content: result.reasoning } : {}) })
    for (const call of calls) {
      if (signal.aborted) throw new ApiError('Stopped.', { status: 499 })
      const tool = byName.get(call.function.name)
      let args: any = null
      try { args = JSON.parse(call.function.arguments || '{}') } catch {}
      let outcome: unknown
      if (!tool) outcome = { error: `There is no tool named ${call.function.name}.` }
      else if (!args || typeof args !== 'object') outcome = { error: 'The tool call arguments were not valid JSON.' }
      else {
        const ask = tool.approval?.(args)
        const allowed = ask ? await approve(ask) : true
        if (signal.aborted) throw new ApiError('Stopped.', { status: 499 })
        if (!allowed) outcome = { error: 'The user did not allow this action. Do not try it again; ask what they want instead.' }
        else {
          const status = tool.status?.(args)
          if (status) onEvent(status)
          try {
            const done = await tool.run(args, signal)
            outcome = done.result
            if (done.file) { files.push(done.file); onEvent({ type: 'file', file: done.file }) }
            if (done.source && !sources.some((item) => item.url === done.source!.url)) sources.push(done.source)
          } catch (error: any) {
            if (signal.aborted) throw error
            outcome = { error: error?.message || 'The tool failed.' }
          }
        }
      }
      const text = typeof outcome === 'string' ? outcome : JSON.stringify(outcome)
      messages.push({ role: 'tool', tool_call_id: call.id, content: text.length > RESULT_CHARS ? `${text.slice(0, RESULT_CHARS)}\n[cut short]` : text })
    }
  }
  if (!content.trim() && files.length) {
    const words = 'Done.'
    content += words
    onEvent({ type: 'delta', text: words })
  }
  return { content, files, sources, turns }
}
