// Bouse updates itself from its GitHub releases: it downloads the new APK and hands it to
// Android's installer, which only accepts it when it is signed with the same key.
import { useCallback, useEffect, useRef, useState } from 'react'
import { AppState } from 'react-native'
import { Directory, File, Paths } from 'expo-file-system'
import * as IntentLauncher from 'expo-intent-launcher'
import app from '../app.json'
import { isNewer, newerRelease, type Release } from './release'

const LATEST = 'https://api.github.com/repos/voai-llc/bouse/releases/latest'
// GitHub allows few unsigned requests from one address, which phone networks share.
const EVERY = 3 * 60 * 60_000
const folder = () => new Directory(Paths.cache, 'updates')

export type Update = { version: string; progress: number | null; problem: string; install: () => void }

/** A newer release to offer, or null. */
export function useUpdate(): Update | null {
  const [release, setRelease] = useState<Release | null>(null)
  const [progress, setProgress] = useState<number | null>(null)
  const [problem, setProblem] = useState('')
  const checked = useRef(0)
  const busy = useRef(false)

  const check = useCallback(async () => {
    if (Date.now() - checked.current < EVERY) return
    try {
      const response = await fetch(LATEST, { headers: { Accept: 'application/vnd.github+json' } })
      if (!response.ok) return
      setRelease(newerRelease(await response.json(), app.expo.version))
      checked.current = Date.now()
    } catch { /* offline: asked again when Bouse is next opened */ }
  }, [])

  useEffect(() => {
    // An update that has been installed leaves its download behind.
    try {
      if (folder().exists) {
        for (const item of folder().list()) {
          if (!isNewer(/(\d+\.\d+\.\d+)\.apk$/.exec(item.uri)?.[1] || '', app.expo.version)) item.delete()
        }
      }
    } catch { /* tried again next time */ }
    check()
    const subscription = AppState.addEventListener('change', (state) => { if (state === 'active') check() })
    return () => subscription.remove()
  }, [check])

  const install = useCallback(async () => {
    if (!release || busy.current) return
    busy.current = true
    setProblem('')
    try {
      const file = new File(folder(), `Bouse-${release.version}.apk`)
      // It may be here already: Android can ask to allow installs from Bouse first.
      if (!file.exists || file.size !== release.size) {
        folder().create({ intermediates: true, idempotent: true })
        if (file.exists) file.delete()
        setProgress(0)
        await File.createDownloadTask(release.url, file, {
          onProgress: ({ bytesWritten }) => setProgress(Math.min(99, Math.round((bytesWritten / release.size) * 100))),
        }).downloadAsync()
        if (file.size !== release.size) { file.delete(); throw new Error('incomplete') }
      }
      // 1 lets the installer read the file.
      await IntentLauncher.startActivityAsync('android.intent.action.VIEW', { data: file.contentUri, type: 'application/vnd.android.package-archive', flags: 1 })
    } catch {
      setProblem('The update did not download. Check your connection and try again.')
    } finally {
      setProgress(null)
      busy.current = false
    }
  }, [release])

  return release ? { version: release.version, progress, problem, install } : null
}
