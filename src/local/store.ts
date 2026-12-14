// Own-key mode keeps everything on the phone: the one chat, what Bouse remembers, and the files it
// made. Nothing here is sent anywhere except, as part of a question, to the person's own provider.
import AsyncStorage from '@react-native-async-storage/async-storage'
import type { Chat, Message } from '../api'

const CHAT = 'bouse.own.chat'
const MESSAGES = 'bouse.own.messages'
const MEMORY = 'bouse.own.memory'
export const MAX_MESSAGES = 1000
export const MAX_MEMORIES = 60

async function read<T>(key: string, fallback: T): Promise<T> {
  try { const value = await AsyncStorage.getItem(key); return value ? JSON.parse(value) as T : fallback } catch { return fallback }
}
const write = (key: string, value: unknown) => AsyncStorage.setItem(key, JSON.stringify(value))

export const newId = (prefix: string) => `${prefix}_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`

export const getChat = () => read<Chat | null>(CHAT, null)
export const getMessages = () => read<Message[]>(MESSAGES, [])

export async function ensureChat(title: string) {
  const found = await getChat()
  if (found) return found
  const chat: Chat = { id: newId('own'), title: title.slice(0, 60) || 'Bouse', updatedAt: new Date().toISOString() }
  await write(CHAT, chat)
  await write(MESSAGES, [])
  return chat
}

export async function appendMessages(added: Message[]) {
  const at = new Date().toISOString()
  const list = [...(await getMessages()), ...added.map((item) => ({ createdAt: at, ...item }))].slice(-MAX_MESSAGES)
  await write(MESSAGES, list)
  const chat = await getChat()
  if (chat) await write(CHAT, { ...chat, updatedAt: new Date().toISOString() })
  return list
}

/** The whole chat at once, e.g. when an answer is written again. */
export async function replaceMessages(list: Message[]) {
  await write(MESSAGES, list.slice(-MAX_MESSAGES))
  const chat = await getChat()
  if (chat) await write(CHAT, { ...chat, updatedAt: new Date().toISOString() })
}

export async function updateMessage(id: string, change: Partial<Message>) {
  const list = await getMessages()
  await write(MESSAGES, list.map((item) => (item.id === id ? { ...item, ...change } : item)))
}

/** Deleting the chat keeps what Bouse remembers, as on the server. */
export async function deleteChat() {
  await AsyncStorage.multiRemove([CHAT, MESSAGES])
}

// ---- Memory ----
export type Memory = { id: string; text: string; at: string }
export const getMemories = () => read<Memory[]>(MEMORY, [])
export async function remember(text: string) {
  const list = await getMemories()
  const clean = text.trim().slice(0, 300)
  if (list.some((item) => item.text.toLowerCase() === clean.toLowerCase())) return list
  const next = [...list, { id: newId('m'), text: clean, at: new Date().toISOString() }].slice(-MAX_MEMORIES)
  await write(MEMORY, next)
  return next
}
export async function forget(id: string) {
  const list = await getMemories()
  const next = list.filter((item) => item.id !== id)
  await write(MEMORY, next)
  return list.length !== next.length
}
export const forgetAll = () => AsyncStorage.removeItem(MEMORY)
