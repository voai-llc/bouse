// The open conversation and the answer being written. It follows the website's
// useAiChat: an answer carries on at the server and is picked up again.
import { useCallback, useEffect, useRef, useState } from 'react'
import { AppState } from 'react-native'
import * as api from './api'
import { tap } from './haptics'
import type { ApiError, Attachment, Message } from './api'
import { isImage, type PickedFile } from './attachments'
import { prepareFiles } from './pickers'
import type { AiEvent } from './sse'

const REJOINS = 3
export type Status = { text: string; state: 'composing' | 'searching' | 'working' | 'shaping' | 'connecting' }
export type Problem = { message: string; retry?: (() => void) | null; /** A bigger plan would have allowed it. */ plan?: boolean }
/** A message the server refused, to be put back in the box. */
export type Returned = { text: string; files: PickedFile[] }

// Cards for work that never finished go; a half-written page is kept.
const finished = (file: Attachment) => file.kind !== 'generating' && file.kind !== 'creating'
const unfinished = (file: Attachment): Attachment => (file.status === 'writing' ? { ...file, status: undefined, truncated: true } : file)

type Running = { abort: AbortController; chatId: string | null; isNew: boolean; spoke?: boolean; received: boolean; started: boolean; saved: boolean; stopped?: boolean }

/** `onMissing` hears of a chat that no longer exists on the server. */
export function useChat(onListChanged: () => void, onMissing?: (id: string) => void) {
  const missing = useRef(onMissing)
  missing.current = onMissing
  const [chatId, setChatId] = useState<string | null>(null)
  const [title, setTitle] = useState('')
  const [messages, setMessages] = useState<Message[]>([])
  const [busy, setBusy] = useState(false)
  const [loading, setLoading] = useState(false)
  const [status, setStatus] = useState<Status | null>(null)
  const [thought, setThought] = useState('')
  const [error, setError] = useState<Problem | null>(null)
  const [returned, setReturned] = useState<Returned | null>(null)
  const chatIdRef = useRef<string | null>(null)
  chatIdRef.current = chatId
  const running = useRef<Running | null>(null)
  const opening = useRef<AbortController | null>(null)
  const busyRef = useRef(false)
  // Words to send as a new message once the answer being written is done.
  const queued = useRef<string[]>([])
  const askLater = useRef<(text: string) => void>(() => {})
  // Bouse is writing first, unasked.
  const [greeting, setGreeting] = useState(false)
  // Counts the times a conversation was left, so late work does not reopen it.
  const visit = useRef(0)

  const setWorking = (value: boolean) => { busyRef.current = value; setBusy(value) }

  // Leaving only stops listening; the server finishes the answer.
  const leave = useCallback(() => {
    visit.current++
    running.current?.abort.abort()
    running.current = null
    queued.current = []
    opening.current?.abort()
    setWorking(false)
    setLoading(false)
    setStatus(null)
    setThought('')
    setError(null)
  }, [])
  useEffect(() => leave, [leave])

  const newChat = useCallback(() => {
    leave()
    setChatId(null)
    setTitle('')
    setMessages([])
  }, [leave])

  type Follow = { id: string | null; asked?: Message | null; previous: Message[]; old?: Message; rejoins?: number; source?: (stream: { signal: AbortSignal; onEvent: (event: AiEvent) => void }) => Promise<AiEvent>; retry?: () => void; giveBack?: Returned }

  const openChat = useCallback(async (id: string, rejoins = 0) => {
    leave()
    setChatId(id)
    setMessages([])
    queued.current = []
    const abort = new AbortController()
    opening.current = abort
    setLoading(true)
    try {
      const data = await api.getChat(id, abort.signal)
      if (abort.signal.aborted) return
      setTitle(data.chat?.title || '')
      setLoading(false)
      if (data.running) {
        const asked = data.messages.at(-1)?.role === 'user' ? data.messages.at(-1)! : null
        follow({ id, asked, previous: asked ? data.messages.slice(0, -1) : data.messages, rejoins })
      } else setMessages(data.messages)
    } catch (failure: any) {
      if (abort.signal.aborted) return
      setLoading(false)
      if (failure.status === 404) { setChatId(null); setTitle(''); missing.current?.(id); return }
      setError({ message: failure.message, retry: () => openChat(id) })
    }
  }, [leave])

  function follow({ id, asked, previous, old, rejoins = 0, source, retry, giveBack }: Follow) {
    const run: Running = { abort: new AbortController(), chatId: id, isNew: !id, received: false, started: false, saved: false }
    running.current = run
    setWorking(true)
    setError(null)
    setStatus(null)
    setThought('')
    const pending: Message = { id: `local-${Date.now()}-answer`, role: 'assistant', content: '', status: 'writing' }
    setMessages(asked ? [...previous, asked, pending] : [...previous, pending])
    const current = () => running.current === run
    const patch = (change: (item: Message) => Partial<Message>) => setMessages((list) => list.map((item) => (item.id === pending.id ? { ...item, ...change(item) } : item)))

    // Words arrive many times a second; they are drawn a few times a second.
    let waiting = ''
    let timer: ReturnType<typeof setTimeout> | null = null
    const codeWaiting = { text: '', title: '' }
    const flush = () => {
      if (timer) clearTimeout(timer)
      timer = null
      const text = waiting
      waiting = ''
      if (text || codeWaiting.text) tap('writing')
      if (text) patch((item) => ({ content: item.content + text }))
      const code = codeWaiting.text
      codeWaiting.text = ''
      if (code) patch((item) => ({ attachments: (item.attachments || []).map((file) => (file.status === 'writing' ? { ...file, title: codeWaiting.title, code: String(file.code || '') + code } : file)) }))
    }
    const without = (kind: string) => patch((item) => ({ attachments: (item.attachments || []).filter((file) => file.kind !== kind) }))
    // One card for each file being made; a later event may only name it.
    const working = (name: string, id?: string) => {
      setStatus(null)
      patch((item) => {
        const list = item.attachments || []
        const card = { kind: 'creating', name, id }
        const at = list.findIndex((file) => file.kind === 'creating' && (!file.name || file.name === name || (id && file.id === id)))
        return { attachments: at < 0 ? [...list, card] : list.map((file, index) => (index === at ? { ...file, name: name || file.name, id: id || file.id } : file)) }
      })
    }

    const onEvent = (event: AiEvent) => {
      if (!current()) return
      if (event.type === 'thinking') return setThought(String(event.text || '').slice(0, 120))
      setThought('')
      const say = (text: string, state: Status['state'] = 'working') => setStatus({ text, state })
      switch (event.type) {
        case 'start':
          run.chatId = event.chatId
          run.started = true
          setChatId(event.chatId)
          if (!id) setTimeout(onListChanged, 300)
          break
        case 'app': say('Working in your apps...'); break
        // Words the person sent while this was written joined the answer here.
        case 'interjected':
          patch((item) => {
            const list = item.interjections || []
            const at = list.findIndex((entry) => entry.at === undefined && entry.text === event.text)
            const placed = { text: String(event.text || ''), at: Number(event.at) || 0 }
            return { interjections: at < 0 ? [...list, { key: `seen-${list.length}-${Date.now()}`, ...placed }] : list.map((entry, index) => (index === at ? { ...entry, at: placed.at } : entry)) }
          })
          break
        // Words that came too late for this answer are sent as the next message.
        case 'unanswered':
          for (const text of event.texts || []) if (!queued.current.includes(text)) queued.current.push(text)
          patch((item) => ({ interjections: (item.interjections || []).filter((entry) => entry.at !== undefined) }))
          break
        case 'searching': say(`Searching: ${event.query}`, 'searching'); break
        case 'mail': say(event.action === 'draft' ? 'Writing your email...' : 'Reading your inbox...'); break
        case 'drive': say(event.action === 'read' ? 'Reading a file in your Drive...' : 'Searching your Drive...', 'searching'); break
        case 'photos': say('Finding photos...', 'searching'); break
        case 'charting': say('Drawing your chart...', 'shaping'); break
        case 'creating': working(event.filename || ''); break
        case 'planning': say('Planning your tasks...'); break
        case 'tasks': case 'task': say('Working on your tasks...'); break
        // A document being designed arrives as its code.
        case 'deck': working(event.filename || '', event.id); break
        case 'deck_code': break
        case 'deck_end': if (!event.name) patch((item) => ({ attachments: (item.attachments || []).filter((file) => file.id !== event.id) })); break
        case 'sandbox':
          setStatus(null)
          patch((item) => ({ attachments: [...(item.attachments || []).filter((file) => file.status !== 'writing'), { kind: 'sandbox', name: 'page.html', title: '', code: '', status: 'writing' }] }))
          break
        case 'sandbox_code':
          run.received = run.saved = true
          codeWaiting.text += event.text
          codeWaiting.title = event.title
          if (!timer) timer = setTimeout(flush, 120)
          break
        case 'sandbox_failed': codeWaiting.text = ''; patch((item) => ({ attachments: (item.attachments || []).filter((file) => file.status !== 'writing') })); break
        case 'imaging':
          setStatus(null)
          patch((item) => ({ attachments: [...(item.attachments || []).filter((file) => file.kind !== 'generating'), { kind: 'generating', name: 'generating', width: event.width, height: event.height }] }))
          break
        case 'image_failed': setStatus(null); without('generating'); break
        case 'tasks_zip':
        case 'file':
          if (event.file) {
            setStatus(null)
            if (event.file.kind !== 'photos') run.received = run.saved = true
            // The finished file takes the place of its working card.
            flush()
            patch((item) => {
              const list = item.attachments || []
              const kind = event.file.kind
              const at = kind === 'generated' ? list.findIndex((file) => file.kind === 'generating')
                : kind === 'sandbox' ? list.findIndex((file) => file.status === 'writing')
                  : kind === 'created' ? list.findIndex((file) => file.kind === 'creating') : -1
              return { attachments: at < 0 ? [...list, event.file] : list.map((file, index) => (index === at ? event.file : file)) }
            })
          }
          break
        case 'delta':
          if (!waiting && !run.spoke) tap('start')
          run.spoke = true
          run.received = true
          setStatus(null)
          waiting += event.text
          if (!timer) timer = setTimeout(flush, 90)
          break
      }
    }

    const watching = !source
    let rejoin: { id: string; times: number } | null = null
    const stream = { signal: run.abort.signal, onEvent }
    ;(source ? source(stream) : api.watchAnswer(id!, stream)).then((done) => {
      if (!current()) return
      flush()
      tap('done')
      const question: Message | null | undefined = (!old && done.userMessage) || asked
      // An answer saved as several messages comes with all of them, from the question on.
      if (Array.isArray(done.messages) && done.messages.length) setMessages([...previous, ...(done.messages as Message[]).map((item, index) => (index === 0 ? { ...item, key: asked?.key || asked?.id } : item))])
      else setMessages([...previous, ...(question ? [{ ...question, key: asked?.key || asked?.id }] : []), { ...(done.message as Message), key: pending.id }])
      if (done.chat) { setChatId(done.chat.id); setTitle(done.chat.title || '') }
    }).catch((failure: ApiError) => {
      if (!current() || run.abort.signal.aborted) return
      flush()
      // A dropped connection leaves the server writing; it is picked up again.
      const lost = !failure.answered && !failure.status && run.chatId && (watching || run.started)
      if ((lost || (watching && failure.status === 404)) && rejoins < REJOINS) {
        rejoin = { id: run.chatId!, times: rejoins + 1 }
        return
      }
      if (failure.chatId) setChatId(failure.chatId)
      else if (!id) setChatId(null)
      // The old answer stays if a rewrite got nowhere.
      const kept = old && asked && !run.saved
      if (kept) setMessages([...previous, asked!, old!])
      else setMessages((list) => list.flatMap((item) => {
        if (item.id !== pending.id) return [item]
        const attachments = item.attachments?.filter(finished).map(unfinished)
        return item.content || attachments?.length ? [{ ...item, attachments, status: 'error' }] : []
      }))
      const final = ['AI_CHAT_LIMIT', 'AI_CHAT_STORAGE', 'MESSAGE_TOO_LONG', 'ATTACHMENT'].includes(failure.code || '') || [401, 403, 413, 415, 422].includes(failure.status || 0)
      const again = retry && !final && (kept || !run.received) ? retry : null
      // Nothing was accepted and there is no retry: the words and files go back.
      if (!again && !run.started && giveBack) {
        setReturned(giveBack)
        setMessages(previous)
      }
      // Writing too quickly is a short wait, not a matter of the plan.
      const plan = ['AI_CHAT_LIMIT', 'AI_CHAT_PLAN'].includes(failure.code || '') && !/too quickly/i.test(failure.message)
      setError({ message: failure.message, retry: again, plan })
    }).finally(() => {
      if (timer) clearTimeout(timer)
      if (!current()) return
      running.current = null
      setWorking(false)
      setStatus(null)
      setThought('')
      onListChanged()
      const here = visit.current
      // What was written meanwhile and not taken in goes next, as its own message.
      if (!rejoin && queued.current.length) {
        const text = queued.current.splice(0).join('\n\n')
        setTimeout(() => { if (visit.current === here) askLater.current(text) }, 60)
      }
      if (rejoin) setTimeout(() => { if (!running.current && visit.current === here) openChat(rejoin!.id, rejoin!.times) }, 1000 * rejoin.times)
    })
  }

  /** Returns false if the question was not accepted. */
  function ask(question: string, options: { id?: string | null; previous?: Message[]; old?: Message; asked?: Message; files?: PickedFile[] } = {}): boolean {
    const { id = chatId, previous = messages, old, files = [] } = options
    const content = question.trim()
    if ((!content && !files.length && !old) || busyRef.current || loading) return false
    setReturned(null)
    // Chosen pictures show at once, from the phone.
    const asked: Message = options.asked || { id: `local-${Date.now()}`, role: 'user', content, attachments: files.map((file) => ({ name: file.name, kind: isImage(file) ? 'image' : 'file', url: isImage(file) ? file.uri : undefined })) }
    follow({
      id, asked, previous, old,
      giveBack: old ? undefined : { text: content, files },
      retry: () => ask(content, options.old ? options : { id, previous, files }),
      source: async (stream) => {
        if (files.length) setStatus({ text: files.length > 1 ? 'Preparing your files...' : 'Preparing your file...', state: 'connecting' })
        const attachments = await prepareFiles(files).catch((failure) => { throw Object.assign(failure, { answered: true }) })
        if (stream.signal.aborted) throw new Error('Stopped')
        return api.streamMessage({ chatId: id, content: old ? '' : content, attachments, regenerate: Boolean(old), ...stream })
      },
    })
    return true
  }

  askLater.current = (text: string) => { ask(text) }

  /** Sends words while Bouse is still answering; they join that answer at its next step. */
  function interject(text: string): boolean {
    const content = text.trim()
    const run = running.current
    if (!content || !run) return false
    const key = `local-${Date.now()}-more`
    const pendingId = () => setMessages((list) => list.map((item) => (item.status === 'writing' ? { ...item, interjections: [...(item.interjections || []), { key, text: content }] } : item)))
    const drop = () => setMessages((list) => list.map((item) => (item.interjections?.some((entry) => entry.key === key) ? { ...item, interjections: item.interjections!.filter((entry) => entry.key !== key) } : item)))
    pendingId()
    // A new chat has no id until it starts; its words wait for the answer to end.
    if (!run.chatId) { drop(); queued.current.push(content); return true }
    api.interject(run.chatId, content).catch((failure: ApiError) => {
      drop()
      if (failure.status === 409) {
        // The answer just ended: the words become the next message.
        if (running.current) queued.current.push(content)
        else askLater.current(content)
      } else setError({ message: failure.message })
    })
    return true
  }

  /** The person's emoji on a message, or none. */
  async function react(message: Message, reaction: string | null) {
    if (!chatId || !message.id || message.id.startsWith('local-') || message.id.includes(':')) return
    const mark = (value: string | null | undefined) => setMessages((list) => list.map((item) => (item.id === message.id ? { ...item, reaction: value } : item)))
    mark(reaction)
    try {
      await api.reactToMessage(chatId, message.id, reaction)
    } catch {
      mark(message.reaction)
      setError({ message: 'Your reaction could not be saved.' })
    }
  }

  /** Bouse writes first when it has something to say; the app asks when it is opened. */
  const hello = useCallback(async () => {
    if (busyRef.current || !chatIdRef.current) return
    const here = visit.current
    const id = chatIdRef.current
    try {
      if (!(await api.helloDue()) || busyRef.current || visit.current !== here) return
      setGreeting(true)
      const result = await api.hello()
      if (visit.current !== here || chatIdRef.current !== id || !result.messages.length) return
      tap('done')
      setMessages((list) => [...list, ...result.messages])
    } catch { /* nothing to say this time */ } finally {
      setGreeting(false)
    }
  }, [])

  function regenerate() {
    const [asked, old] = messages.slice(-2)
    if (chatId && asked?.role === 'user' && old?.role === 'assistant') ask('', { previous: messages.slice(0, -2), asked, old })
  }

  function stop() {
    const run = running.current
    if (!run) return
    running.current = null
    // Closing the connection is not enough: the server is told to stop.
    if (run.chatId) api.stopAnswer(run.chatId).catch(() => {}).finally(onListChanged)
    run.abort.abort()
    setWorking(false)
    setStatus(null)
    setThought('')
    // Words waiting for this answer go now, as their own message.
    if (queued.current.length) {
      const text = queued.current.splice(0).join('\n\n')
      setTimeout(() => askLater.current(text), 400)
    }
    // The server saves a partial answer. Before any, nothing is saved.
    if (run.received) setMessages((list) => list.map((item) => (item.status === 'writing' ? { ...item, status: 'stopped', attachments: item.attachments?.filter(finished).map(unfinished) } : item)))
    else {
      // Drop the unanswered question; if the server did keep something, show it.
      setMessages((list) => list.slice(0, -2))
      const here = visit.current
      const id = run.chatId
      if (id) setTimeout(() => {
        api.getChat(id).then((data) => { if (visit.current === here && !running.current) setMessages(data.messages) }).catch(() => {
          if (visit.current === here && !running.current && run.isNew) setChatId(null)
        })
      }, 900)
    }
  }

  async function rate(message: Message, rating: 'up' | 'down' | null) {
    const mark = (value: Message['rating']) => setMessages((list) => list.map((item) => (item.id === message.id ? { ...item, rating: value } : item)))
    mark(rating)
    try {
      await api.rateMessage(chatId!, message.id, rating)
    } catch {
      mark(message.rating)
      setError({ message: 'Your rating could not be saved.' })
    }
  }

  // Phones drop connections while an app is away. Coming back picks it up.
  const latest = useRef({ openChat, away: 0 })
  latest.current.openChat = openChat
  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'background') latest.current.away = Date.now()
      else if (state === 'active') {
        const run = running.current
        if (run?.chatId && latest.current.away && Date.now() - latest.current.away > 15_000) latest.current.openChat(run.chatId)
        latest.current.away = 0
      }
    })
    return () => subscription.remove()
  }, [])

  const takeReturned = () => setReturned(null)

  return { chatId, title, messages, busy, loading, status, thought, error, returned, takeReturned, setTitle, ask, regenerate, stop, rate, newChat, openChat, interject, react, hello, greeting }
}
