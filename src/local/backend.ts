// Own-key mode's stand-in for the VOAI server: the same calls and events as api.ts, answered on
// the phone. The chat screen does not know which one it is talking to.
import { fetch as streamingFetch } from 'expo/fetch'
import { File } from 'expo-file-system'
import type { Chat, Message } from '../api'
import { ApiError } from '../errors'
import { ownSettings } from '../own'
import type { AiEvent } from '../sse'
import { runAgent, type ChatTurn } from './agent'
import { composioLinked } from './mcp'
import { ownPrompt } from './prompt'
import { splitAnswer } from './shape'
import * as store from './store'
import { ownTools } from './tools'

const HISTORY_CHARS = 60_000
const HISTORY_MESSAGES = 40
const MAX_INTERJECTIONS = 3
const TEXT_FILE = /\.(txt|md|csv|tsv|json|xml|html?|ics|log|ya?ml|js|ts|py|css)$/i
const IMAGE_FILE = /\.(jpe?g|png|webp|gif|heic)$/i

// ---- Allow cards: an action waits for the person's tap ----
export type ApprovalRequest = { id: string; title: string; detail: string }
let approval: (ApprovalRequest & { resolve: (yes: boolean) => void }) | null = null
const listeners = new Set<() => void>()
const changed = () => listeners.forEach((listener) => listener())
export const approvals = {
  subscribe: (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener) } },
  current: (): ApprovalRequest | null => (approval ? { id: approval.id, title: approval.title, detail: approval.detail } : null),
  answer(id: string, yes: boolean) {
    if (!approval || approval.id !== id) return
    const { resolve } = approval
    approval = null
    changed()
    resolve(yes)
  },
}
function askApproval(request: { title: string; detail: string }, signal: AbortSignal) {
  return new Promise<boolean>((resolve) => {
    const id = store.newId('ask')
    approval = { id, ...request, resolve }
    changed()
    signal.addEventListener('abort', () => approvals.answer(id, false), { once: true })
  })
}

// ---- The answer being written ----
let running: { chatId: string; abort: AbortController; inbox: string[]; taken: number } | null = null

function settings() {
  const own = ownSettings()
  if (!own) throw new ApiError('Add your provider and key first.', { status: 401 })
  return own
}

/** The chat so far, newest last, as the provider reads it. */
function history(messages: Message[]): ChatTurn[] {
  const turns: ChatTurn[] = []
  let chars = 0
  for (const item of messages.slice(-HISTORY_MESSAGES).reverse()) {
    if (!item.content && !item.attachments?.length) continue
    const files = (item.attachments || []).filter((file) => file.kind === 'local' || file.kind === 'page').map((file) => `[made ${file.name}]`).join(' ')
    const text = `${item.content || ''}${files ? `\n${files}` : ''}`.slice(0, 8000)
    chars += text.length
    if (chars > HISTORY_CHARS) break
    turns.unshift({ role: item.role, content: text })
  }
  // A provider wants the user to speak first, and no two turns of the same speaker in a row.
  while (turns[0]?.role === 'assistant') turns.shift()
  return turns.reduce<ChatTurn[]>((list, turn) => {
    const last = list.at(-1)
    if (last && last.role === turn.role && typeof last.content === 'string') last.content += turn.role === 'assistant' ? `<next>${turn.content}` : `\n\n${turn.content}`
    else list.push({ ...turn })
    return list
  }, [])
}

/** The question with its files: pictures for models that see, text files as text. */
function questionOf(content: string, attachments: { name: string; data: string }[] = []) {
  const parts: any[] = []
  const notes: string[] = []
  for (const file of attachments) {
    if (IMAGE_FILE.test(file.name)) parts.push({ type: 'image_url', image_url: { url: `data:image/jpeg;base64,${file.data}` } })
    else if (TEXT_FILE.test(file.name)) {
      let text = ''
      try { text = decodeURIComponent(escape(atob(file.data))) } catch { text = atob(file.data) }
      notes.push(`File ${file.name}:\n${text.slice(0, 30_000)}`)
    } else notes.push(`(The user attached ${file.name}, which Bouse can't read in this mode.)`)
  }
  const text = [content, ...notes].filter(Boolean).join('\n\n') || 'Here is a picture.'
  return parts.length ? [{ type: 'text', text }, ...parts] : text
}

export async function bouseChat() { return store.getChat() }

export async function getChat(id: string) {
  const chat = await store.getChat()
  if (!chat || chat.id !== id) throw new ApiError('That chat was not found.', { status: 404 })
  // An answer being written here is followed by the screen that asked; there is nothing to rejoin.
  return { chat, messages: await store.getMessages(), running: false }
}

export async function deleteChat(id: string) {
  if (running?.chatId === id) running.abort.abort()
  await store.deleteChat()
}

export async function interject(chatId: string, content: string) {
  if (!running || running.chatId !== chatId || running.taken + running.inbox.length >= MAX_INTERJECTIONS) throw new ApiError('Bouse is not writing an answer.', { status: 409 })
  running.inbox.push(content.slice(0, 4000))
  return { ok: true }
}

export async function reactToMessage(_chatId: string, id: string, reaction: string | null) { await store.updateMessage(id, { reaction }) }
export async function rateMessage(_chatId: string, id: string, rating: 'up' | 'down' | null) { await store.updateMessage(id, { rating }) }
export async function stopAnswer(chatId: string) { if (running?.chatId === chatId) running.abort.abort() }

export async function streamMessage({ chatId, content, attachments, regenerate, signal, onEvent }: { chatId: string | null; content: string; attachments?: { name: string; data: string }[]; regenerate?: boolean; signal: AbortSignal; onEvent: (event: AiEvent) => void }) {
  const own = settings()
  if (running) throw new ApiError('Bouse is already answering.', { status: 409, answered: true })
  const chat = await store.ensureChat(content)
  if (chatId && chatId !== chat.id) throw new ApiError('That chat was not found.', { status: 404, answered: true })
  let saved = await store.getMessages()
  let userMessage: Message
  if (regenerate) {
    // Writing the last answer again: it goes, the question stays.
    while (saved.at(-1)?.role === 'assistant') saved = saved.slice(0, -1)
    userMessage = saved.at(-1)!
    if (userMessage?.role !== 'user') throw new ApiError('There is nothing to write again.', { status: 400, answered: true })
  } else {
    userMessage = { id: store.newId('u'), role: 'user', content, attachments: (attachments || []).map((file) => ({ kind: IMAGE_FILE.test(file.name) ? 'image' : 'file', name: file.name })) }
  }
  const abort = new AbortController()
  const stopWith = () => abort.abort()
  signal.addEventListener('abort', stopWith, { once: true })
  const run = { chatId: chat.id, abort, inbox: [] as string[], taken: 0 }
  running = run
  onEvent({ type: 'start', chatId: chat.id })
  // What was written so far, kept if the person stops the answer.
  let written = ''
  const tell = (event: AiEvent) => { if (event.type === 'delta') written += event.text; onEvent(event) }
  try {
    const memories = await store.getMemories()
    const composio = await composioLinked()
    const messages: ChatTurn[] = [
      { role: 'system', content: ownPrompt({ name: own.name, memories, composio }) },
      ...history(regenerate ? saved.slice(0, -1) : saved),
      { role: 'user', content: regenerate ? userMessage.content : questionOf(content, attachments) },
    ]
    const done = await runAgent({
      provider: own, fetch: (url, init) => streamingFetch(url, init), messages, signal: abort.signal, onEvent: tell,
      tools: await ownTools(abort.signal),
      approve: (request) => askApproval(request, abort.signal),
      inbox: { take: () => { const items = run.inbox.splice(0); run.taken += items.length; return items }, waiting: () => run.inbox.length > 0 },
    })
    const rows = splitAnswer(done.content, done.turns)
    const made: Message[] = []
    let question: Message = userMessage
    rows.forEach((row, index) => {
      if (row.role === 'reaction') { question = { ...question, assistantReaction: row.reaction }; return }
      if (row.role === 'user') { made.push({ id: store.newId('u'), role: 'user', content: row.content }); return }
      made.push({ id: `${store.newId('a')}${index}`, role: 'assistant', content: row.content, status: 'complete' })
    })
    const last = made.map((item) => item.role).lastIndexOf('assistant')
    if (last >= 0) made[last] = { ...made[last], attachments: done.files as any, sources: done.sources }
    else made.push({ id: store.newId('a'), role: 'assistant', content: '', status: 'complete', attachments: done.files as any, sources: done.sources })
    if (regenerate) await store.replaceMessages([...saved.slice(0, -1), question, ...made])
    else await store.appendMessages([question, ...made])
    const finalChat: Chat = (await store.getChat()) || chat
    return { type: 'done', chat: finalChat, userMessage: question, message: made[made.length - 1], messages: [question, ...made] } as AiEvent
  } catch (error: any) {
    if (abort.signal.aborted) {
      // A stopped answer keeps its question and what was written, as on the server.
      if (written.trim()) {
        const partial: Message = { id: store.newId('a'), role: 'assistant', content: splitAnswer(written).filter((row) => row.role === 'assistant').map((row: any) => row.content).join('\n\n'), status: 'stopped' }
        if (regenerate) await store.replaceMessages([...saved, partial]).catch(() => {})
        else await store.appendMessages([userMessage, partial]).catch(() => {})
      }
      throw new ApiError('Stopped.', { status: 499, answered: true })
    }
    // The answer is made here: there is no connection to pick up again.
    if (error instanceof ApiError) { error.answered = true; throw error }
    throw new ApiError(error?.message || 'Something went wrong.', { answered: true })
  } finally {
    signal.removeEventListener('abort', stopWith)
    if (running === run) running = null
    for (const text of run.inbox) onEvent({ type: 'unanswered', texts: [text] })
  }
}

/** Files Bouse made on the phone, for the Files screen. */
export function localFile(uri: string) { return new File(uri) }
