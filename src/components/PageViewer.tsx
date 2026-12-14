// Pages and charts Bouse made on the phone (own-key mode), shown full screen in a web view. The
// page runs on its own: it cannot load anything from the internet, open links or talk to the app.
import { File } from 'expo-file-system'
import { useEffect, useState, useSyncExternalStore } from 'react'
import { Modal, StyleSheet, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { WebView } from 'react-native-webview'
import { colors, themed } from '../theme'
import { IconButton, T } from './ui'

type Open = { uri: string; title: string } | null
let current: Open = null
const listeners = new Set<() => void>()
const set = (next: Open) => { current = next; listeners.forEach((listener) => listener()) }
export const openPage = (uri: string, title: string) => set({ uri, title })
const subscribe = (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener) } }

export function PageViewer() {
  const page = useSyncExternalStore(subscribe, () => current)
  const insets = useSafeAreaInsets()
  const [html, setHtml] = useState<string | null>(null)
  useEffect(() => {
    setHtml(null)
    if (!page) return
    const file = new File(page.uri)
    if (!file.exists) { setHtml('<p style="font-family:sans-serif;color:#aaa">This page is no longer on this phone.</p>'); return }
    file.text().then(setHtml).catch(() => setHtml('<p style="font-family:sans-serif;color:#aaa">This page could not be opened.</p>'))
  }, [page])
  return <Modal visible={Boolean(page)} animationType="slide" onRequestClose={() => set(null)}>
    <View style={[styles.screen, { paddingTop: insets.top }]}>
      <View style={styles.bar}>
        <IconButton name="close" label="Close" onPress={() => set(null)} />
        <T weight="bold" numberOfLines={1} style={styles.title}>{page?.title}</T>
      </View>
      {html !== null ? <WebView
        source={{ html }}
        originWhitelist={['about:blank']}
        onShouldStartLoadWithRequest={(request) => request.url === 'about:blank' || request.url.startsWith('data:')}
        setSupportMultipleWindows={false}
        allowFileAccess={false}
        javaScriptCanOpenWindowsAutomatically={false}
        style={styles.page}
      /> : null}
    </View>
  </Modal>
}

const styles = themed(() => StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  bar: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 8, paddingVertical: 6 },
  title: { flex: 1, fontSize: 17 },
  page: { flex: 1, backgroundColor: '#111114' },
}))
