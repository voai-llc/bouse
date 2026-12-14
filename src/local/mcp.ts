// Own-key mode: the phone talks to the person's Composio account directly, over MCP (streamable
// HTTP, JSON-RPC). Signing in is OAuth with PKCE: the app registers itself with Composio's sign-in
// server, opens it in the browser, and Composio sends the person back to bouse://oauth.
import * as Crypto from 'expo-crypto'
import * as SecureStore from 'expo-secure-store'
import * as WebBrowser from 'expo-web-browser'

export const COMPOSIO_URL = 'https://connect.composio.dev/mcp'
const RETURN = 'bouse://oauth'
const STORE = 'bouse_composio'
const VERSION = '2025-06-18'

type Saved = { clientId: string; tokenUrl: string; accessToken: string; refreshToken?: string; expiresAt?: number }
let saved: Saved | null | undefined

async function load() {
  if (saved !== undefined) return saved
  try { const text = await SecureStore.getItemAsync(STORE); saved = text ? JSON.parse(text) : null } catch { saved = null }
  return saved
}
async function keep(value: Saved | null) {
  saved = value
  if (value) await SecureStore.setItemAsync(STORE, JSON.stringify(value))
  else await SecureStore.deleteItemAsync(STORE).catch(() => {})
}

export const composioLinked = async () => Boolean(await load())
export const unlinkComposio = () => { session = null; return keep(null) }

const base64url = (bytes: Uint8Array) => {
  let text = ''
  bytes.forEach((byte) => { text += String.fromCharCode(byte) })
  return btoa(text).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}
const form = (values: Record<string, string>) => Object.entries(values).map(([key, value]) => `${encodeURIComponent(key)}=${encodeURIComponent(value)}`).join('&')

async function json(url: string, init: RequestInit = {}) {
  const response = await fetch(url, init)
  const body: any = await response.json().catch(() => ({}))
  if (!response.ok) throw new Error(body.error_description || body.error || `Composio refused (${response.status}).`)
  return body
}

/** Signs in to Composio in the browser. Resolves true once signed in, false if the person closed it. */
export async function linkComposio() {
  const resource = await json(`${new URL(COMPOSIO_URL).origin}/.well-known/oauth-protected-resource`)
  const issuer = resource.authorization_servers?.[0] || new URL(COMPOSIO_URL).origin
  const meta = await json(`${issuer.replace(/\/+$/, '')}/.well-known/oauth-authorization-server`)
  const client = await json(meta.registration_endpoint, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ client_name: 'Bouse', redirect_uris: [RETURN], grant_types: ['authorization_code', 'refresh_token'], response_types: ['code'], token_endpoint_auth_method: 'none' }),
  })
  const verifier = base64url(Crypto.getRandomBytes(32))
  const challenge = (await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, verifier, { encoding: Crypto.CryptoEncoding.BASE64 })).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
  const state = base64url(Crypto.getRandomBytes(16))
  const scope = (meta.scopes_supported || []).includes('offline_access') ? 'openid profile email offline_access' : undefined
  const url = `${meta.authorization_endpoint}?${form({ response_type: 'code', client_id: client.client_id, redirect_uri: RETURN, code_challenge: challenge, code_challenge_method: 'S256', state, resource: COMPOSIO_URL, ...(scope ? { scope } : {}) })}`
  const result = await WebBrowser.openAuthSessionAsync(url, RETURN)
  if (result.type !== 'success') return false
  const back = new URL(result.url)
  if (back.searchParams.get('state') !== state) throw new Error('The sign-in did not match. Try again.')
  const code = back.searchParams.get('code')
  if (!code) throw new Error(back.searchParams.get('error_description') || 'Composio did not finish the sign-in.')
  const token = await json(meta.token_endpoint, {
    method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json' },
    body: form({ grant_type: 'authorization_code', code, redirect_uri: RETURN, client_id: client.client_id, code_verifier: verifier, resource: COMPOSIO_URL }),
  })
  await keep({ clientId: client.client_id, tokenUrl: meta.token_endpoint, accessToken: token.access_token, refreshToken: token.refresh_token, expiresAt: token.expires_in ? Date.now() + token.expires_in * 1000 : undefined })
  session = null
  return true
}

async function accessToken(force = false) {
  const current = await load()
  if (!current) throw new Error('Composio is not linked. Link it in Apps.')
  const stale = force || (current.expiresAt && current.expiresAt - 60_000 < Date.now())
  if (!stale) return current.accessToken
  if (!current.refreshToken) { await keep(null); throw new Error('The sign-in to Composio ended. Link it again in Apps.') }
  const response = await fetch(current.tokenUrl, {
    method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json' },
    body: form({ grant_type: 'refresh_token', refresh_token: current.refreshToken, client_id: current.clientId, resource: COMPOSIO_URL }),
  })
  const token: any = await response.json().catch(() => ({}))
  if (!response.ok || !token.access_token) { await keep(null); throw new Error('The sign-in to Composio ended. Link it again in Apps.') }
  await keep({ ...current, accessToken: token.access_token, refreshToken: token.refresh_token || current.refreshToken, expiresAt: token.expires_in ? Date.now() + token.expires_in * 1000 : undefined })
  return token.access_token as string
}

// ---- MCP over streamable HTTP ----
let session: { id?: string } | null = null
let nextId = 1

/** The JSON-RPC reply, from a JSON body or an event stream. */
async function replyOf(response: Response, id: number) {
  const type = response.headers.get('content-type') || ''
  const text = await response.text()
  if (type.includes('event-stream')) {
    for (const block of text.split(/\r?\n\r?\n/)) {
      const data = block.split(/\r?\n/).filter((line) => line.startsWith('data:')).map((line) => line.slice(5).trim()).join('')
      if (!data) continue
      try { const message = JSON.parse(data); if (message.id === id) return message } catch {}
    }
    return null
  }
  try { return JSON.parse(text) } catch { return null }
}

async function rpc(method: string, params: unknown, signal?: AbortSignal, retried = false, opening = false): Promise<any> {
  if (!opening && starting) await starting
  const id = nextId++
  const headers: Record<string, string> = { 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream', 'MCP-Protocol-Version': VERSION, Authorization: `Bearer ${await accessToken()}` }
  if (session?.id) headers['Mcp-Session-Id'] = session.id
  const response = await fetch(COMPOSIO_URL, { method: 'POST', headers, signal, body: JSON.stringify({ jsonrpc: '2.0', id, method, params }) })
  if (response.status === 401 && !retried) { await accessToken(true); return rpc(method, params, signal, true, opening) }
  if (response.status === 404 && session?.id && !retried && !opening) { session = null; await start(signal); return rpc(method, params, signal, true) }
  if (!response.ok) throw new Error(response.status === 401 ? 'The sign-in to Composio ended. Link it again in Apps.' : `Composio could not be reached (${response.status}).`)
  const sessionId = response.headers.get('mcp-session-id')
  if (sessionId && session) session.id = sessionId
  const reply = await replyOf(response, id)
  if (!reply) throw new Error('Composio sent no answer.')
  if (reply.error) throw new Error(reply.error.message || 'Composio refused the request.')
  return reply.result
}

let starting: Promise<void> | null = null
/** Opens the MCP session once; calls made meanwhile wait for it. */
function start(signal?: AbortSignal) {
  if (session) return starting || Promise.resolve()
  session = {}
  starting = (async () => {
    try {
      await rpc('initialize', { protocolVersion: VERSION, capabilities: {}, clientInfo: { name: 'Bouse', version: '1' } }, signal, false, true)
      const headers: Record<string, string> = { 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream', 'MCP-Protocol-Version': VERSION, Authorization: `Bearer ${await accessToken()}` }
      if (session?.id) headers['Mcp-Session-Id'] = session.id
      await fetch(COMPOSIO_URL, { method: 'POST', headers, signal, body: JSON.stringify({ jsonrpc: '2.0', method: 'notifications/initialized' }) }).catch(() => {})
    } catch (error) {
      session = null
      throw error
    } finally {
      starting = null
    }
  })()
  return starting
}

export type McpTool = { name: string; description?: string; inputSchema?: Record<string, unknown> }
let toolList: { at: number; tools: McpTool[] } | null = null

export async function listTools(signal?: AbortSignal) {
  if (toolList && Date.now() - toolList.at < 10 * 60_000) return toolList.tools
  await start(signal)
  const result = await rpc('tools/list', {}, signal)
  toolList = { at: Date.now(), tools: Array.isArray(result?.tools) ? result.tools : [] }
  return toolList.tools
}

/** Calls a tool; its result as text the model can read. */
export async function callTool(name: string, args: unknown, signal?: AbortSignal) {
  await start(signal)
  const result = await rpc('tools/call', { name, arguments: args }, signal)
  const text = (Array.isArray(result?.content) ? result.content : []).filter((part: any) => part?.type === 'text').map((part: any) => part.text).join('\n')
  return { text: text || (result?.structuredContent ? JSON.stringify(result.structuredContent) : ''), data: result?.structuredContent, isError: Boolean(result?.isError) }
}

/** Each app's status in Composio ("active" when connected). */
export async function connectionStatuses(toolkits: string[]) {
  const names = [...new Set(toolkits.map((name) => name.toLowerCase()))].filter((name) => /^[a-z0-9_-]{1,40}$/.test(name)).slice(0, 40)
  if (!names.length) return {}
  const { text, data } = await callTool('COMPOSIO_MANAGE_CONNECTIONS', { toolkits: names.map((name) => ({ name, action: 'list' })) })
  let parsed: any = data
  if (!parsed) { try { parsed = JSON.parse(text) } catch { parsed = null } }
  const found = parsed?.data?.results || parsed?.results || {}
  return Object.fromEntries(names.map((name) => [name, typeof found?.[name]?.status === 'string' ? found[name].status : 'none'])) as Record<string, string>
}

