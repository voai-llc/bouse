// The side menu: the tabs, starting a chat, and every earlier chat.
import { useEffect, useRef, useState } from 'react'
import { ActivityIndicator, FlatList, Pressable, StyleSheet, TextInput, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import * as api from '../api'
import type { Chat } from '../api'
import { Springy } from '../components/motion'
import { Button, Icon, Sheet, T, type IconName } from '../components/ui'
import { colors, fonts, themed } from '../theme'

export type Tab = 'chat' | 'apps' | 'files'
export const TABS: [Tab, IconName, string][] = [['chat', 'bubble', 'Chat'], ['apps', 'apps', 'Apps'], ['files', 'folder', 'Files']]

type Props = {
  tab: Tab
  chats: Chat[] | null
  error: string
  openId: string | null
  onTab: (tab: Tab) => void
  onOpen: (id: string) => void
  onNew: () => void
  onDeleted: (id: string) => void
  onAccount: () => void
}

export function SideMenu({ tab, chats, error, openId, onTab, onOpen, onNew, onDeleted, onAccount }: Props) {
  const insets = useSafeAreaInsets()
  const [query, setQuery] = useState('')
  const [found, setFound] = useState<Chat[] | null>(null)
  const [picked, setPicked] = useState<Chat | null>(null)
  const [deleting, setDeleting] = useState(false)
  const [problem, setProblem] = useState('')
  const searching = useRef<AbortController | null>(null)

  // Searching asks the server, which looks inside the messages too.
  useEffect(() => {
    searching.current?.abort()
    const words = query.trim()
    if (!words) { setFound(null); return }
    const abort = new AbortController()
    searching.current = abort
    const timer = setTimeout(() => {
      api.searchChats(words, abort.signal).then((list) => { if (!abort.signal.aborted) setFound(list) }).catch(() => {})
    }, 280)
    return () => { clearTimeout(timer); abort.abort() }
  }, [query])

  const remove = async () => {
    const chat = picked!
    setDeleting(true)
    try {
      await api.deleteChat(chat.id)
      onDeleted(chat.id)
      setProblem('')
    } catch (failure: any) {
      setProblem(failure.message)
    }
    setDeleting(false)
    setPicked(null)
  }

  const shown = found ?? chats
  return <View style={[styles.menu, { paddingTop: insets.top + 16, paddingBottom: insets.bottom + 12 }]}>
    <T weight="bold" style={styles.title}>Bouse</T>
    <T style={styles.section}>TABS</T>
    {TABS.map(([key, icon, label]) => <Pressable key={key} accessibilityRole="button" accessibilityState={{ selected: tab === key }} onPress={() => onTab(key)}
      style={({ pressed }) => [styles.row, tab === key && styles.rowOn, pressed && styles.pressed]}>
      <Icon name={icon} size={26} filled={key === 'chat' && tab === key} />
      <T weight="medium" style={styles.rowText}>{label}</T>
    </Pressable>)}
    <View style={styles.rule} />
    <T style={styles.section}>CHATS</T>
    {problem || error ? <T style={styles.error}>{problem || error}</T> : null}
    {!shown ? <ActivityIndicator color={colors.muted} style={styles.loading} />
      : <FlatList data={shown} keyExtractor={(item) => item.id} style={styles.list} keyboardShouldPersistTaps="handled"
        ListEmptyComponent={<T style={styles.empty}>{found ? 'No chats match.' : 'Your chats with Bouse will appear here.'}</T>}
        renderItem={({ item }) => <Pressable accessibilityRole="button" accessibilityHint="Opens the chat. Hold to delete." onPress={() => onOpen(item.id)} onLongPress={() => setPicked(item)} delayLongPress={350}
          style={({ pressed }) => [styles.chat, item.id === openId && styles.rowOn, pressed && styles.pressed]}>
          <T numberOfLines={1} style={styles.chatTitle}>{item.title || 'New chat'}</T>
          {item.snippet ? <T numberOfLines={1} style={styles.snippet}>{item.snippet}</T> : null}
        </Pressable>} />}
    <View style={styles.bottom}>
      <Springy accessibilityRole="button" accessibilityLabel="Your account" onPress={onAccount} style={styles.round}><Icon name="settings" size={24} /></Springy>
      <View style={styles.search}>
        <Icon name="search" size={20} color={colors.muted} />
        <TextInput value={query} onChangeText={setQuery} placeholder="Search" placeholderTextColor={colors.placeholder} style={styles.searchInput} cursorColor={colors.mine} accessibilityLabel="Search chats" />
      </View>
      <Springy accessibilityRole="button" accessibilityLabel="New chat" onPress={onNew} style={styles.round}><Icon name="compose" size={24} /></Springy>
    </View>
    <Sheet visible={Boolean(picked)} onClose={() => { if (!deleting) setPicked(null) }}>
      {picked ? <>
        <T weight="bold" numberOfLines={2}>{picked.title || 'New chat'}</T>
        <T style={styles.snippet}>Deleting removes this chat and its messages. This cannot be undone.</T>
        <Button kind="danger" label="Delete chat" busy={deleting} onPress={remove} />
        <Button kind="quiet" label="Keep it" onPress={() => setPicked(null)} />
      </> : null}
    </Sheet>
  </View>
}

const styles = themed(() => StyleSheet.create({
  menu: { flex: 1, backgroundColor: colors.drawer, paddingHorizontal: 12 },
  title: { fontSize: 32, fontFamily: fonts.heading, letterSpacing: -0.6, paddingHorizontal: 12, marginBottom: 18 },
  section: { color: colors.faint, fontSize: 13.5, fontFamily: fonts.medium, letterSpacing: 0.6, paddingHorizontal: 12, marginBottom: 6, marginTop: 4 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 16, paddingHorizontal: 14, height: 52, borderRadius: 18 },
  rowOn: { backgroundColor: colors.drawerActive },
  pressed: { opacity: 0.7 },
  rowText: { fontSize: 19 },
  rule: { height: StyleSheet.hairlineWidth, backgroundColor: colors.line, marginHorizontal: 12, marginVertical: 14 },
  list: { flex: 1 },
  loading: { marginTop: 24 },
  chat: { paddingHorizontal: 14, paddingVertical: 11, borderRadius: 16, gap: 2 },
  chatTitle: { fontSize: 16.5 },
  snippet: { color: colors.muted, fontSize: 13.5 },
  empty: { color: colors.muted, fontSize: 15, paddingHorizontal: 12, paddingTop: 4 },
  error: { color: colors.danger, fontSize: 13.5, paddingHorizontal: 12 },
  bottom: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingTop: 10 },
  round: { width: 54, height: 54, borderRadius: 27, backgroundColor: colors.theirs, alignItems: 'center', justifyContent: 'center' },
  search: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8, height: 54, borderRadius: 27, backgroundColor: colors.theirs, paddingHorizontal: 16 },
  searchInput: { flex: 1, color: colors.text, fontFamily: fonts.regular, fontSize: 17 },
}))
