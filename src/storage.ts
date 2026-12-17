// What the app keeps on the phone: the sign-in (encrypted), unsent text and a
// few settings. A failure to store never stops the app.
import AsyncStorage from '@react-native-async-storage/async-storage'
import * as SecureStore from 'expo-secure-store'
import type { User } from './api'

const TOKEN = 'bouse_token'
const USER = 'bouse.user'
const DRAFTS = 'bouse.drafts'
const SETTINGS = 'bouse.settings'
// Everything is one chat with Bouse: this is its id, until the person deletes it.
const CHAT = 'bouse.chat'
// The notices already shown on this phone. Signing out keeps them.
const NEWS = 'bouse.news.seen'

async function read<T>(key: string, fallback: T): Promise<T> {
  try {
    const value = await AsyncStorage.getItem(key)
    return value ? (JSON.parse(value) as T) : fallback
  } catch {
    return fallback
  }
}
const write = (key: string, value: unknown) => AsyncStorage.setItem(key, JSON.stringify(value)).catch(() => {})

export async function loadSession() {
  try {
    const token = await SecureStore.getItemAsync(TOKEN)
    if (!token) return null
    return { token, user: await read<User | null>(USER, null) }
  } catch {
    return null
  }
}
export async function saveSession(token: string, user: User) {
  await SecureStore.setItemAsync(TOKEN, token)
  await write(USER, user)
}
export const saveUser = (user: User) => write(USER, user)

/** Signing out leaves nothing typed behind. */
export async function clearSession() {
  drafts = {}
  await Promise.all([SecureStore.deleteItemAsync(TOKEN).catch(() => {}), AsyncStorage.multiRemove([USER, DRAFTS, CHAT]).catch(() => {})])
}

// Unsent text, one for each chat ('new' for one not started).
let drafts: Record<string, string> = {}
export const loadDrafts = async () => { drafts = await read(DRAFTS, {}) }
export const getDraft = (chatId: string | null) => drafts[chatId || 'new'] || ''
export function setDraft(chatId: string | null, text: string) {
  const key = chatId || 'new'
  delete drafts[key]
  if (text.trim()) drafts[key] = text.slice(0, 8000)
  // Only the latest forty are kept.
  for (const old of Object.keys(drafts).slice(0, -40)) delete drafts[old]
  write(DRAFTS, drafts)
}

export type Settings = { vibrate?: boolean; voice?: string }
export const loadSettings = () => read<Settings>(SETTINGS, {})
export const saveSettings = (settings: Settings) => write(SETTINGS, settings)

export const loadSeenNews = () => read<string[]>(NEWS, [])
export const saveSeenNews = async (id: string) => write(NEWS, [...(await loadSeenNews()).filter((old) => old !== id), id].slice(-20))

// Whether notifications have been asked for on this phone.
const PUSH_ASKED = 'bouse.push.asked'
export const loadPushAsked = () => read<boolean>(PUSH_ASKED, false)
export const savePushAsked = () => write(PUSH_ASKED, true)

export const loadChatId = () => read<string | null>(CHAT, null)
export const saveChatId = (id: string | null) => (id ? write(CHAT, id) : AsyncStorage.removeItem(CHAT).catch(() => {}))
