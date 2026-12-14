// Own-key mode: Bouse runs on the phone with the person's own AI provider (any OpenAI-compatible
// API) instead of the VOAI server. The key is kept in the phone's secure storage and sent only to
// the provider's own address.
import * as SecureStore from 'expo-secure-store'

export type OwnSettings = {
  /** The provider's base address, ending before /chat/completions, e.g. https://api.deepseek.com/v1 */
  baseUrl: string
  apiKey: string
  model: string
  /** A name to show, e.g. DeepSeek. */
  provider: string
  /** The person's name, if they gave it. */
  name?: string
}

export const PROVIDERS: { name: string; baseUrl: string; keys: string }[] = [
  { name: 'DeepSeek', baseUrl: 'https://api.deepseek.com/v1', keys: 'https://platform.deepseek.com/api_keys' },
  { name: 'OpenAI', baseUrl: 'https://api.openai.com/v1', keys: 'https://platform.openai.com/api-keys' },
  { name: 'OpenRouter', baseUrl: 'https://openrouter.ai/api/v1', keys: 'https://openrouter.ai/keys' },
  { name: 'Groq', baseUrl: 'https://api.groq.com/openai/v1', keys: 'https://console.groq.com/keys' },
]

const KEY = 'bouse_own'
let current: OwnSettings | null = null

/** True when Bouse runs on the phone with the person's own key. */
export const ownMode = () => current !== null
export const ownSettings = () => current

export async function loadOwn() {
  try {
    const saved = await SecureStore.getItemAsync(KEY)
    current = saved ? JSON.parse(saved) : null
  } catch { current = null }
  return current
}

export async function saveOwn(settings: OwnSettings) {
  await SecureStore.setItemAsync(KEY, JSON.stringify(settings))
  current = settings
}

export async function clearOwn() {
  current = null
  await SecureStore.deleteItemAsync(KEY).catch(() => {})
}

/** Only https addresses, so the key never travels unencrypted. */
export function cleanBaseUrl(value: string) {
  const text = value.trim().replace(/\/+$/, '').replace(/\/chat\/completions$/i, '')
  let url: URL
  try { url = new URL(text) } catch { throw new Error('Enter the provider address, starting with https://') }
  if (url.protocol !== 'https:') throw new Error('The address must start with https://')
  return text
}
