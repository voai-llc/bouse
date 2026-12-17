// "What's new", written on the VOAI admin page. The newest notice opens once on each phone.
import { useCallback, useEffect, useRef, useState } from 'react'
import { AppState, Image } from 'react-native'
import * as api from './api'
import { loadSeenNews, saveSeenNews } from './storage'

export type News = { id: string; title: string; body: string; image: string }

/** `free` is false while something else is open over the app; the notice waits for it. */
export function useNews(free: boolean) {
  const [news, setNews] = useState<News | null>(null)
  const checking = useRef(false)

  const check = useCallback(async () => {
    // With an own key there is no VOAI account, and nothing is asked.
    if (checking.current || !api.getToken()) return
    checking.current = true
    try {
      const found = (await api.getNews()).news
      if (found && !(await loadSeenNews()).includes(found.id)) {
        // The picture is fetched first, so the sheet does not open with a hole in it.
        const image = found.image ? `${api.API_BASE}${found.image}` : ''
        const loaded = image ? await Image.prefetch(image).catch(() => false) : false
        setNews({ ...found, image: loaded ? image : '' })
      }
    } catch { /* asked again the next time the app is opened */ }
    checking.current = false
  }, [])

  useEffect(() => {
    check()
    const subscription = AppState.addEventListener('change', (state) => { if (state === 'active') check() })
    return () => subscription.remove()
  }, [check])

  const shown = free ? news : null
  // Seen as soon as it is on screen, however it is closed.
  useEffect(() => { if (shown) saveSeenNews(shown.id) }, [shown?.id])

  return { news: shown, close: () => setNews(null) }
}
