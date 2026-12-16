// The apps Bouse can connect, through the person's own Composio account. The
// list is a starting point: any app in Composio's catalogue can be named.
import * as WebBrowser from 'expo-web-browser'
import { createContext, createElement, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import { AppState } from 'react-native'
import * as api from './api'
import * as ownApps from './local/mcp'
import { ownMode } from './own'
import type { AppsStatus, McpServer } from './api'

export type CatalogApp = { slug: string; name: string }
export const CATALOG: { title: string; apps: CatalogApp[] }[] = [
  { title: 'Everyday', apps: [
    { slug: 'gmail', name: 'Gmail' },
    { slug: 'googlecalendar', name: 'Google Calendar' },
    { slug: 'googledrive', name: 'Google Drive' },
    { slug: 'googledocs', name: 'Google Docs' },
    { slug: 'googlesheets', name: 'Google Sheets' },
    { slug: 'googletasks', name: 'Google Tasks' },
    { slug: 'outlook', name: 'Outlook' },
    { slug: 'todoist', name: 'Todoist' },
  ] },
  { title: 'Work', apps: [
    { slug: 'slack', name: 'Slack' },
    { slug: 'notion', name: 'Notion' },
    { slug: 'microsoft_teams', name: 'Microsoft Teams' },
    { slug: 'zoom', name: 'Zoom' },
    { slug: 'calendly', name: 'Calendly' },
    { slug: 'linear', name: 'Linear' },
    { slug: 'jira', name: 'Jira' },
    { slug: 'asana', name: 'Asana' },
    { slug: 'trello', name: 'Trello' },
    { slug: 'clickup', name: 'ClickUp' },
    { slug: 'airtable', name: 'Airtable' },
    { slug: 'hubspot', name: 'HubSpot' },
  ] },
  { title: 'Build and sell', apps: [
    { slug: 'github', name: 'GitHub' },
    { slug: 'figma', name: 'Figma' },
    { slug: 'canva', name: 'Canva' },
    { slug: 'stripe', name: 'Stripe' },
    { slug: 'shopify', name: 'Shopify' },
    { slug: 'dropbox', name: 'Dropbox' },
  ] },
  { title: 'Social', apps: [
    { slug: 'twitter', name: 'X (Twitter)' },
    { slug: 'linkedin', name: 'LinkedIn' },
    { slug: 'instagram', name: 'Instagram' },
    { slug: 'youtube', name: 'YouTube' },
    { slug: 'reddit', name: 'Reddit' },
    { slug: 'discord', name: 'Discord' },
  ] },
]
const ALL = CATALOG.flatMap((group) => group.apps)
export const appName = (slug: string) => ALL.find((app) => app.slug === slug)?.name || slug

/** A name typed by the person, as Composio writes it: "Google Calendar" → "googlecalendar". */
export const slugOf = (text: string) => {
  const plain = text.trim().toLowerCase()
  const known = ALL.find((app) => app.name.toLowerCase() === plain)
  return known ? known.slug : plain.replace(/[^a-z0-9_]+/g, '')
}

/** How a message names an app so the assistant uses it: "@Google-Calendar". */
export const mentionOf = (name: string) => `@${name.trim().replace(/\s+/g, '-')}`

// Sign-in links the assistant writes when it connects an app from the chat.
export const isConnectLink = (href: string) => {
  try { return /(^|\.)composio\.dev$/i.test(new URL(href).hostname) && new URL(href).protocol === 'https:' } catch { return false }
}

// The person's own Composio account, linked to their VOAI account as an MCP server.
export const COMPOSIO_URL = 'https://connect.composio.dev/mcp'
export const COMPOSIO_NAME = 'Composio'
const isComposio = (server: McpServer) => server.host === 'connect.composio.dev'

/** What Bouse asks itself when the person taps Connect on one app. */
export const connectRequest = (name: string) => `${mentionOf(COMPOSIO_NAME)} Connect my ${name} account. Give me the sign-in link.`

/** With an own key, Composio is linked from the phone; every change is asked about in the chat. */
const OWN_COMPOSIO: api.McpServer = { id: 'own-composio', name: 'Composio', host: 'connect.composio.dev', auth: 'signin', allowChanges: true }

export type Pending = 'opening' | 'checking' | null
type Apps = {
  status: AppsStatus | null
  /** The linked Composio account, or null before the person signs in to Composio. */
  composio: McpServer | null
  error: string
  loading: boolean
  pending: Pending
  refresh: () => Promise<void>
  /** Signs in to Composio in the browser, then watches for the link to be saved. */
  linkComposio: () => Promise<void>
  unlinkComposio: () => Promise<void>
  setChanges: (allow: boolean) => Promise<void>
  /** Connects one app: links Composio first if needed, then asks Bouse for the app's sign-in link. */
  connect: (name: string) => Promise<void>
  /** Opens a sign-in link the assistant gave in the chat. */
  openLink: (href: string) => Promise<void>
  opened: Record<string, boolean>
  /** Each app's status in Composio, by its slug: "active" when connected. */
  connections: Record<string, string>
  refreshConnections: () => Promise<void>
  isConnected: (slug: string) => boolean
}

const Context = createContext<Apps | null>(null)
export const useApps = () => useContext(Context)!

// Sign-in pages open in Bouse's own task. In a task of their own, the last page stays alive and
// the next link only brings it back: after Gmail, Calendar showed Gmail's "connected" page again.
const openPage = (url: string) => WebBrowser.openBrowserAsync(url, { createTask: false }).catch(() => {})

// The server saves the link when the browser returns from Composio, so the list
// is read again a few times while the person signs in.
const CHECK_EVERY = 3000
const CHECK_FOR = 5 * 60_000

export function AppsProvider({ children, onAsk }: { children: ReactNode; onAsk: (text: string) => void }) {
  const [status, setStatus] = useState<AppsStatus | null>(null)
  const [composio, setComposio] = useState<McpServer | null>(null)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)
  const [pending, setPending] = useState<Pending>(null)
  const [opened, setOpened] = useState<Record<string, boolean>>({})
  const [connections, setConnections] = useState<Record<string, string>>({})
  const linked = useRef<McpServer | null>(null)
  linked.current = composio
  const alive = useRef(true)
  const watching = useRef(0)
  useEffect(() => () => { alive.current = false; watching.current++ }, [])
  const ask = useRef(onAsk)
  ask.current = onAsk

  // Which apps are connected in Composio. Apps typed by name are asked about too, once seen.
  const asked = useRef(new Set(ALL.map((app) => app.slug)))
  const refreshConnections = useCallback(async () => {
    const server = linked.current
    if (!server) { setConnections({}); return }
    try {
      const found = ownMode() ? await ownApps.connectionStatuses([...asked.current]) : await api.composioConnections(server.id, [...asked.current])
      if (alive.current) setConnections(found)
    } catch { /* the statuses stay as they were */ }
  }, [])

  const read = useCallback(async () => {
    const found = ownMode() ? ((await ownApps.composioLinked()) ? OWN_COMPOSIO : null) : (await api.listServers()).servers.find(isComposio) || null
    if (alive.current) {
      const was = linked.current
      linked.current = found
      setComposio(found)
      if (found && found.id !== was?.id) refreshConnections()
      if (!found) setConnections({})
    }
    return found
  }, [refreshConnections])

  // Coming back from signing in to an app in the browser: read the statuses again.
  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => { if (state === 'active') refreshConnections() })
    return () => subscription.remove()
  }, [refreshConnections])

  const refresh = useCallback(async () => {
    try {
      const next = ownMode() ? { allowed: true, available: true, enabled: true } : await api.getApps()
      if (!alive.current) return
      setStatus(next)
      if (next.allowed) await read()
      setError('')
    } catch (failure: any) {
      if (alive.current) setError(failure.message)
    }
    if (alive.current) setLoading(false)
  }, [read])
  useEffect(() => { refresh() }, [refresh])

  const planProblem = (failure: any) => (failure.code === 'AI_CHAT_PLAN' || failure.status === 403
    ? 'Connecting apps is part of VOAI Plus, PRO and Galaxy. You can upgrade on voai.im.'
    : failure.message)

  const linkComposio = useCallback(async () => {
    if (pending) return
    setPending('opening')
    setError('')
    if (ownMode()) {
      // With an own key, the phone signs in to Composio itself.
      try {
        if (await ownApps.linkComposio()) await read()
      } catch (failure: any) {
        setError(failure.message)
      }
      setPending(null)
      return
    }
    let result: Awaited<ReturnType<typeof api.addServer>>
    try {
      result = await api.addServer({ url: COMPOSIO_URL, name: COMPOSIO_NAME, allowChanges: true })
    } catch (failure: any) {
      setPending(null)
      // Already linked: nothing to do but show it.
      if (failure.status === 409 && (await read().catch(() => null))) return
      setError(planProblem(failure))
      throw new Error(planProblem(failure))
    }
    if (result.server) { await read().catch(() => setComposio(result.server!)); setPending(null); return }
    setPending('checking')
    await openPage(result.authorizationUrl!)
    const mine = ++watching.current
    const until = Date.now() + CHECK_FOR
    while (alive.current && watching.current === mine && Date.now() < until) {
      if (AppState.currentState === 'active') {
        try { if (await read()) break } catch { /* tried again in a moment */ }
      }
      await new Promise((resolve) => setTimeout(resolve, CHECK_EVERY))
    }
    if (alive.current && watching.current === mine) setPending(null)
  }, [pending, read])

  const unlinkComposio = useCallback(async () => {
    if (!composio) return
    try {
      if (ownMode()) await ownApps.unlinkComposio()
      else await api.removeServer(composio.id)
      linked.current = null
      setComposio(null)
      setConnections({})
      setError('')
    } catch (failure: any) {
      setError(failure.message)
    }
  }, [composio])

  const setChanges = useCallback(async (allow: boolean) => {
    if (!composio) return
    const before = composio
    setComposio({ ...composio, allowChanges: allow })
    if (ownMode()) return
    try {
      await api.updateServer(composio.id, { allowChanges: allow })
    } catch (failure: any) {
      setComposio(before)
      setError(failure.message)
    }
  }, [composio])

  const connect = useCallback(async (name: string) => {
    const slug = slugOf(name)
    if (slug) asked.current.add(slug)
    if (!composio) {
      await linkComposio()
      if (!(await read().catch(() => null))) return
    }
    ask.current(connectRequest(name))
  }, [composio, linkComposio, read])

  const openLink = useCallback(async (href: string) => {
    if (!isConnectLink(href)) return
    setOpened((old) => ({ ...old, [href]: true }))
    await openPage(href)
    refreshConnections()
  }, [refreshConnections])

  const isConnected = useCallback((slug: string) => connections[slug] === 'active', [connections])

  return createElement(Context.Provider, { value: { status, composio, error, loading, pending, refresh, linkComposio, unlinkComposio, setChanges, connect, openLink, opened, connections, refreshConnections, isConnected } }, children)
}
