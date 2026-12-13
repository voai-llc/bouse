// The apps Bouse can connect, through Composio. The list is a starting point:
// any app in Composio's catalogue can be connected by its name ("Any app").
import * as WebBrowser from 'expo-web-browser'
import { createContext, createElement, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import { AppState } from 'react-native'
import * as api from './api'
import type { AppsStatus, ConnectedApp } from './api'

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

export type Pending = 'opening' | 'checking'
type Apps = {
  status: AppsStatus | null
  connected: ConnectedApp[]
  error: string
  loading: boolean
  pending: Record<string, Pending>
  refresh: () => Promise<void>
  /** Opens the app's sign-in page, then watches for the connection. */
  connect: (slug: string) => Promise<void>
  /** Opens a sign-in link the assistant gave in the chat. */
  openLink: (href: string) => Promise<void>
  isConnected: (slug: string) => boolean
}

const Context = createContext<Apps | null>(null)
export const useApps = () => useContext(Context)!

// The server keeps the connected list for a minute, so a new connection is
// looked for a few times before giving up.
const CHECK_EVERY = 5000
const CHECK_FOR = 100_000

export function AppsProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<AppsStatus | null>(null)
  const [connected, setConnected] = useState<ConnectedApp[]>([])
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)
  const [pending, setPending] = useState<Record<string, Pending>>({})
  const alive = useRef(true)
  useEffect(() => () => { alive.current = false }, [])

  const refresh = useCallback(async () => {
    try {
      const next = await api.getApps()
      if (!alive.current) return
      setStatus(next)
      setConnected(next.allowed && next.enabled ? await api.connectedApps() : [])
      setError('')
    } catch (failure: any) {
      if (alive.current) setError(failure.message)
    }
    if (alive.current) setLoading(false)
  }, [])
  useEffect(() => { refresh() }, [refresh])

  const mark = (slug: string, value: Pending | null) => setPending((old) => {
    const next = { ...old }
    if (value) next[slug] = value
    else delete next[slug]
    return next
  })

  // `before` is how many apps were connected when the sign-in page opened.
  const watch = useCallback(async (slug: string | null, before = 0) => {
    const until = Date.now() + CHECK_FOR
    while (alive.current && Date.now() < until) {
      await new Promise((resolve) => setTimeout(resolve, CHECK_EVERY))
      if (AppState.currentState !== 'active') continue
      try {
        const list = await api.connectedApps()
        if (!alive.current) return
        setConnected(list)
        if (slug ? list.some((app) => app.id === slug) : list.length > before) break
      } catch { /* tried again in a moment */ }
    }
    if (slug) mark(slug, null)
    refresh()
  }, [refresh])

  const connect = useCallback(async (slug: string) => {
    if (!slug) return
    mark(slug, 'opening')
    setError('')
    let address: string
    try {
      address = await api.connectApp(slug)
    } catch (failure: any) {
      mark(slug, null)
      const plan = failure.code === 'AI_CHAT_PLAN'
      setError(plan ? 'Connecting apps is part of VOAI Plus, PRO and Galaxy. You can upgrade on voai.im.' : failure.message)
      throw new Error(plan ? 'Connecting apps needs VOAI Plus or above.' : failure.message)
    }
    mark(slug, 'checking')
    setStatus((old) => (old ? { ...old, enabled: true } : old))
    await WebBrowser.openBrowserAsync(address).catch(() => {})
    watch(slug)
  }, [watch])

  const openLink = useCallback(async (href: string) => {
    if (!isConnectLink(href)) return
    const before = connected.length
    await WebBrowser.openBrowserAsync(href).catch(() => {})
    watch(null, before)
  }, [watch, connected.length])

  const isConnected = useCallback((slug: string) => connected.some((app) => app.id === slug), [connected])

  return createElement(Context.Provider, { value: { status, connected, error, loading, pending, refresh, connect, openLink, isConnected } }, children)
}
