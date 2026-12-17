// Bouse runs on the VOAI server: VOAI accounts at /api/auth, the assistant at
// /api/ai and connected apps (Composio) at /api/ai/mcp. See the backend's AI_CHAT.md.
import { fetch as streamingFetch } from 'expo/fetch'
import { createEventParser, type AiEvent } from './sse'
import * as local from './local/backend'
import { ownMode } from './own'
import { madeFile, madeFiles } from './local/tools'

export const API_BASE = (process.env.EXPO_PUBLIC_API_URL || 'https://api.voai.im/api').replace(/\/+$/, '')
export const CHAT_MODEL = 'deepseek-ai/DeepSeek-V4.1-Flash-1017'

export type User = { id: string | number; email: string; name?: string; avatar_url?: string; plan?: string }
export type Source = { title?: string; url: string }
export type Attachment = {
  kind: string
  name: string
  size?: number
  width?: number
  height?: number
  title?: string
  status?: string
  preview?: string
  url?: string
  photos?: Photo[]
  [key: string]: any
}
export type Photo = { file?: string; url?: string; page?: string; author?: string; authorPage?: string; sourcePage?: string; source?: string }
export type Message = {
  id: string
  key?: string
  role: 'user' | 'assistant'
  content: string
  status?: string
  rating?: 'up' | 'down' | null
  sources?: Source[]
  attachments?: Attachment[]
  /** The person's emoji on this message. */
  reaction?: string | null
  /** Bouse's emoji on the person's message. */
  assistantReaction?: string | null
  /** When it was written (ISO time). */
  createdAt?: string
  /** Bouse wrote this without being asked. */
  unprompted?: boolean
  /** Words the person sent while this answer was being written; `at` is where they came in it. */
  interjections?: { key: string; text: string; at?: number }[]
}
export type Chat = { id: string; title: string; updatedAt?: string; snippet?: string }
export type Allowance = { limit: number; used: number; remaining: number; resetAt?: string }

export { ApiError } from './errors'
import { ApiError } from './errors'

let token: string | null = null
let onSignedOut: () => void = () => {}
export const setToken = (value: string | null) => { token = value }
export const getToken = () => token
export const onSessionEnded = (listener: () => void) => { onSignedOut = listener }
export const authHeaders = (): Record<string, string> => (token ? { Authorization: `Bearer ${token}` } : {})

const OFFLINE = 'Could not reach Bouse. Check your connection and try again.'

async function send(path: string, { method = 'GET', body, signal }: { method?: string; body?: unknown; signal?: AbortSignal } = {}) {
  const sentWith = token
  let response: Awaited<ReturnType<typeof streamingFetch>>
  try {
    response = await streamingFetch(`${API_BASE}${path}`, {
      method,
      signal,
      headers: { Accept: 'application/json', ...authHeaders(), ...(body ? { 'Content-Type': 'application/json' } : {}) },
      ...(body ? { body: JSON.stringify(body) } : {}),
    })
  } catch (error) {
    if (signal?.aborted) throw error
    throw new ApiError(OFFLINE)
  }
  if (!response.ok) {
    const data: any = await response.json().catch(() => null)
    // A refused sign-in attempt is not the end of a session.
    if (response.status === 401 && sentWith && sentWith === token && !path.startsWith('/auth/login')) {
      onSignedOut()
      throw new ApiError('Your session has ended. Sign in again.', { status: 401 })
    }
    throw new ApiError(data?.error || `Request failed (${response.status}).`, { status: response.status, code: data?.code, chatId: data?.chatId })
  }
  return response
}

const json = async <T = any>(path: string, options?: Parameters<typeof send>[1]): Promise<T> => (await send(path, options)).json() as Promise<T>

// ---- Accounts ----
type Session = { token: string; user: User }
export const login = (email: string, password: string) => json<Session>('/auth/login', { method: 'POST', body: { email, password } })
export const requestSignupCode = (email: string) => json<{ message: string; emailSent: boolean }>('/auth/request-signup-otp', { method: 'POST', body: { email } })
export const signup = (details: { email: string; password: string; name: string; otp: string }) => json<Session>('/auth/signup', { method: 'POST', body: details })
// Google blocks sign-in inside apps, so it happens in the phone's browser and the
// app asks the server for the result with a one-use secret.
export const startGoogle = () => json<{ sessionId: string; pollToken: string; authorizationUrl: string; expiresAt: number }>('/auth/google/desktop/start', { method: 'POST', body: {} })
export const pollGoogle = (sessionId: string, pollToken: string) => json<{ status: string } & Partial<Session>>('/auth/google/desktop/poll', { method: 'POST', body: { sessionId, pollToken } })
export const getAccount = async () => (await json<{ user: User }>('/auth/me')).user

// ---- Chat ----
// Bouse has its own endpoints on the VOAI server (BOUSE.js): its own prompt and its own chats.
/** The person's chat with Bouse, kept on the server, or null before the first message. */
export const bouseChat = async () => (ownMode() ? local.bouseChat() : (await json<{ chat: Chat | null }>('/bouse/chat')).chat)
/** Adds words to the answer Bouse is writing. Fails with 409 when it is no longer writing one. */
export const interject = (chatId: string, content: string) => ownMode() ? local.interject(chatId, content) : json(`/bouse/chats/${encodeURIComponent(chatId)}/interject`, { method: 'POST', body: { content } })
/** The person's emoji on a message, or null to take it away. */
export const reactToMessage = (chatId: string, id: string, reaction: string | null) => ownMode() ? local.reactToMessage(chatId, id, reaction) : json(`/bouse/chats/${encodeURIComponent(chatId)}/messages/${encodeURIComponent(id)}/reaction`, { method: 'PATCH', body: { reaction } })
/** Whether Bouse has something to say first. */
// With the person's own key, Bouse does not write first: it would spend their money unasked.
export const helloDue = async () => (ownMode() ? false : (await json<{ due: boolean }>('/bouse/hello')).due)
/** Bouse writes first: the messages it saved at the end of the chat. */
export const hello = () => json<{ chatId?: string; messages: Message[] }>('/bouse/hello', { method: 'POST', body: {} })
export const getChat = (id: string, signal?: AbortSignal) => ownMode() ? local.getChat(id) : json<{ chat: Chat; messages: Message[]; running?: boolean }>(`/ai/chats/${encodeURIComponent(id)}`, { signal })
export const renameChat = (id: string, title: string) => json(`/ai/chats/${encodeURIComponent(id)}`, { method: 'PATCH', body: { title } })
export const deleteChat = (id: string) => ownMode() ? local.deleteChat(id) : json(`/ai/chats/${encodeURIComponent(id)}`, { method: 'DELETE' })
export const rateMessage = (chatId: string, id: string, rating: 'up' | 'down' | null) => ownMode() ? local.rateMessage(chatId, id, rating) : json(`/ai/chats/${encodeURIComponent(chatId)}/messages/${encodeURIComponent(id)}`, { method: 'PATCH', body: { rating } })
export const stopAnswer = (chatId: string) => ownMode() ? local.stopAnswer(chatId) : json(`/ai/chats/${encodeURIComponent(chatId)}/stop`, { method: 'POST', body: {} })
export type Allowances = Allowance & { monthly: Allowance }
export type Limits = { plan: string; daily: Allowance; monthly: Allowance; images: Allowances; pictures: Allowances; documents: Allowances; files: Allowances }
export const getLimits = () => json<Limits>('/ai/limits')
/** The newest "What's new" notice for this account, or null. */
export const getNews = () => json<{ news: { id: string; title: string; body: string; image: string } | null }>('/bouse/news')
// The phone to notify when an answer is ready.
export const addPushToken = (token: string) => json('/bouse/push-token', { method: 'POST', body: { token } })
export const removePushToken = (token: string) => json('/bouse/push-token', { method: 'DELETE', body: { token } })
export type CloudFile = { filename: string; size: number; folder: string; kind: string; modifiedAt?: string }
export const listFiles = async () => (ownMode() ? madeFiles() : (await json<{ files: CloudFile[] }>('/files')).files)
export const deleteFile = async (name: string) => {
  if (ownMode()) { madeFile(name).delete(); return }
  const result = await json<{ success?: boolean; error?: string }>(`/files/${encodeURIComponent(name)}`, { method: 'DELETE' })
  if (result.success === false) throw new ApiError(result.error || 'That file could not be deleted.')
}
export const fileUrl = (name: string) => `${API_BASE}/files/download/${encodeURIComponent(name)}`

type Stream = { signal: AbortSignal; onEvent: (event: AiEvent) => void }

export async function streamMessage({ chatId, content, attachments, regenerate, signal, onEvent }: Stream & { chatId: string | null; content: string; attachments?: { name: string; data: string }[]; regenerate?: boolean }) {
  if (ownMode()) return local.streamMessage({ chatId, content, attachments, regenerate, signal, onEvent })
  // `background` keeps the answer being written if the app is put away.
  const response = await send('/bouse/messages', { method: 'POST', signal, body: { ...(chatId ? { chatId } : {}), content, ...(attachments?.length ? { attachments } : {}), model: CHAT_MODEL, search: 'auto', ...(regenerate ? { regenerate } : {}), stream: true, background: true } })
  return readAnswer(response, onEvent)
}

/** Follow an answer the server is already writing. */
export const watchAnswer = async (chatId: string, { signal, onEvent }: Stream) => ownMode() ? Promise.reject(new ApiError('Nothing is being written.', { status: 404, answered: true })) : readAnswer(await send(`/ai/chats/${encodeURIComponent(chatId)}/stream`, { signal }), onEvent)

async function readAnswer(response: Awaited<ReturnType<typeof send>>, onEvent: (event: AiEvent) => void) {
  const reader = response.body!.getReader()
  const decoder = new TextDecoder()
  let done: AiEvent | null = null
  let failure: ApiError | null = null
  const parser = createEventParser((event) => {
    if (failure) return
    if (event.type === 'error') failure = new ApiError(event.error, { code: event.code, chatId: event.chatId, answered: true })
    else {
      if (event.type === 'done') done = event
      onEvent(event)
    }
  })
  try {
    for (;;) {
      const chunk = await reader.read()
      if (chunk.value) parser.push(decoder.decode(chunk.value, { stream: true }))
      if (chunk.done) break
      if (failure) break
    }
    parser.end()
  } finally {
    reader.cancel().catch(() => {})
  }
  if (failure) throw failure
  if (!done) throw new ApiError('The connection closed before the answer finished.')
  return done as AiEvent
}

// ---- Voice typing ----
/** The words in a recording (base64), by ElevenLabs speech to text. */
export const transcribe = (audio: string, mimeType: string, language: string, signal?: AbortSignal) => json<{ text: string }>('/ai/transcribe', { method: 'POST', body: { audio, mimeType, language }, signal })

// ---- Connected apps: the person's own Composio account, as an MCP server ----
// Each person signs in to Composio (https://connect.composio.dev/mcp) with their
// own account; the VOAI server keeps the sign-in and gives the assistant its
// tools. Apps such as Gmail are then signed in to through Composio, when the
// assistant first needs them. See "MCP servers added by link" in AI_CHAT.md.
export type AppsStatus = { allowed: boolean; available: boolean; enabled: boolean }
export type McpServer = { id: string; name: string; host: string; auth: 'none' | 'token' | 'signin' | 'unreadable'; allowChanges: boolean; createdAt?: string }
export const getApps = () => json<AppsStatus>('/ai/mcp')
export const listServers = async () => (await json<{ allowed: boolean; servers: McpServer[] }>('/ai/mcp/servers'))
/** Adds a server by its link: `{ server }` when ready, or `{ authorizationUrl }` to sign in first. */
export const addServer = (details: { url: string; name: string; allowChanges: boolean }) => json<{ server?: McpServer; authorizationUrl?: string }>('/ai/mcp/servers', { method: 'POST', body: { ...details, returnTo: 'bouse' } })
export const updateServer = (id: string, change: { allowChanges: boolean }) => json(`/ai/mcp/servers/${encodeURIComponent(id)}`, { method: 'PATCH', body: change })
export const removeServer = (id: string) => json(`/ai/mcp/servers/${encodeURIComponent(id)}`, { method: 'DELETE' })
/** For the linked Composio account: each named app's status there ("active" when connected). */
export const composioConnections = async (id: string, toolkits: string[]) => (await json<{ connections: Record<string, string> }>(`/ai/mcp/servers/${encodeURIComponent(id)}/connections?toolkits=${encodeURIComponent(toolkits.join(','))}`)).connections
