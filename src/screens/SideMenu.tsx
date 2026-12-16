// The side menu: the tabs, deleting the chat, and the account. Everything with
// Bouse is one chat, so there is no list of chats.
import { useState } from 'react'
import { Pressable, StyleSheet, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { Mascot } from '../components/Mascot'
import { Springy } from '../components/motion'
import { Button, Icon, Sheet, T, type IconName } from '../components/ui'
import { colors, fonts, themed } from '../theme'
import type { Update } from '../update'

export type Tab = 'chat' | 'apps' | 'files'
export const TABS: [Tab, IconName, string][] = [['chat', 'bubble', 'Chat'], ['apps', 'apps', 'Apps'], ['files', 'folder', 'Files']]

type Props = {
  tab: Tab
  name?: string
  /** A newer release of Bouse, when there is one. */
  update: Update | null
  hasChat: boolean
  onTab: (tab: Tab) => void
  /** Deletes the chat on the server; the next message starts a new one. */
  onDeleteChat: () => Promise<void>
  onAccount: () => void
}

export function SideMenu({ tab, name, update, hasChat, onTab, onDeleteChat, onAccount }: Props) {
  const insets = useSafeAreaInsets()
  const [asking, setAsking] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [problem, setProblem] = useState('')

  const remove = async () => {
    setDeleting(true)
    setProblem('')
    try {
      await onDeleteChat()
      setAsking(false)
    } catch (failure: any) {
      setProblem(failure.message || 'The chat could not be deleted.')
    }
    setDeleting(false)
  }

  return <View style={[styles.menu, { paddingTop: insets.top + 18, paddingBottom: insets.bottom + 14 }]}>
    <View style={styles.head}>
      <Mascot size={44} />
      <T weight="bold" style={styles.title}>Bouse</T>
    </View>
    {update ? <View style={styles.update}>
      <Springy accessibilityRole="button" accessibilityState={{ disabled: update.progress !== null }} onPress={update.install} style={styles.updateButton}>
        <Icon name="download" size={22} color={colors.onMine} />
        <T weight="bold" numberOfLines={1} style={styles.updateText}>{update.progress === null ? `Update to ${update.version}` : `Downloading ${update.progress}%`}</T>
      </Springy>
      <T style={update.problem ? styles.problem : styles.note}>{update.problem || 'The first time, Android asks you to allow installs from Bouse.'}</T>
    </View> : null}
    <T style={styles.section}>TABS</T>
    {TABS.map(([key, icon, label]) => <Pressable key={key} accessibilityRole="button" accessibilityState={{ selected: tab === key }} onPress={() => onTab(key)}
      style={({ pressed }) => [styles.row, tab === key && styles.rowOn, pressed && styles.pressed]}>
      <Icon name={icon} size={26} filled={key === 'chat' && tab === key} />
      <T weight="medium" style={styles.rowText}>{label}</T>
    </Pressable>)}
    <View style={styles.rule} />
    <T style={styles.section}>CHAT</T>
    <Pressable accessibilityRole="button" disabled={!hasChat} onPress={() => setAsking(true)}
      style={({ pressed }) => [styles.row, pressed && styles.pressed, !hasChat && styles.off]}>
      <Icon name="trash" size={26} color={colors.danger} />
      <T weight="medium" style={[styles.rowText, styles.danger]}>Delete chat</T>
    </Pressable>
    <T style={styles.note}>All your messages with Bouse are in one chat. Deleting it starts a new one.</T>
    <View style={styles.fill} />
    <Springy accessibilityRole="button" accessibilityLabel="Your account" onPress={onAccount} style={styles.account}>
      <Icon name="settings" size={24} />
      <T weight="medium" numberOfLines={1} style={styles.accountText}>{name || 'Your account'}</T>
    </Springy>
    <Sheet visible={asking} onClose={() => { if (!deleting) setAsking(false) }}>
      <T weight="bold">Delete the chat?</T>
      <T style={styles.note}>Every message in it is deleted. This cannot be undone. Your next message starts a new chat.</T>
      {problem ? <T style={styles.problem}>{problem}</T> : null}
      <Button kind="danger" label="Delete chat" busy={deleting} onPress={remove} />
      <Button kind="quiet" label="Keep it" onPress={() => setAsking(false)} />
    </Sheet>
  </View>
}

const styles = themed(() => StyleSheet.create({
  menu: { flex: 1, backgroundColor: colors.drawer, paddingHorizontal: 12 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 10, marginBottom: 22 },
  title: { fontSize: 30, fontFamily: fonts.heading, letterSpacing: -0.6 },
  section: { color: colors.faint, fontSize: 13.5, fontFamily: fonts.medium, letterSpacing: 0.6, paddingHorizontal: 12, marginBottom: 6, marginTop: 4 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 16, paddingHorizontal: 14, height: 52, borderRadius: 18 },
  rowOn: { backgroundColor: colors.drawerActive },
  pressed: { opacity: 0.7 },
  off: { opacity: 0.4 },
  rowText: { fontSize: 19 },
  danger: { color: colors.danger },
  rule: { height: StyleSheet.hairlineWidth, backgroundColor: colors.line, marginHorizontal: 12, marginVertical: 14 },
  note: { color: colors.muted, fontSize: 14, lineHeight: 20, paddingHorizontal: 14, marginTop: 4 },
  problem: { color: colors.danger, fontSize: 14 },
  fill: { flex: 1 },
  update: { gap: 8, marginBottom: 18 },
  updateButton: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10, minHeight: 52, borderRadius: 26, backgroundColor: colors.mine },
  updateText: { color: colors.onMine, fontSize: 17 },
  account: { flexDirection: 'row', alignItems: 'center', gap: 12, height: 56, paddingHorizontal: 18, borderRadius: 28, backgroundColor: colors.theirs },
  accountText: { fontSize: 17, flex: 1 },
}))
