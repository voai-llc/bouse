// The conversation with Bouse, laid out like a messaging app.
import { useEffect, useRef, useState } from 'react'
import { ActivityIndicator, AppState, FlatList, KeyboardAvoidingView, Pressable, Share, StyleSheet, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import type { Message } from '../api'
import { toBubbles } from '../bubbles'
import { Bubble, type Actions } from '../components/Bubble'
import { ApprovalCard } from '../components/ApprovalCard'
import { Composer } from '../components/Composer'
import { upgrade } from '../components/Limits'
import { Fade } from '../components/Fade'
import { Mascot, type Mood } from '../components/Mascot'
import { Appear, Springy } from '../components/motion'
import { Welcome } from '../components/Welcome'
import { Icon, T } from '../components/ui'
import { ownMode } from '../own'
import { colors, themed } from '../theme'
import type { useChat } from '../useChat'

const INVITE = 'I use Bouse, an assistant that gets things done in my apps. Get it for Android: https://bouse.voai.im'

const QUIET = 3 * 60 * 60 * 1000

/** Bouse's face: thinking, at its laptop while it works, asleep at night or after a quiet while. */
function useMood(chat: ReturnType<typeof useChat>): Mood {
  const [now, setNow] = useState(Date.now())
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 60_000)
    const subscription = AppState.addEventListener('change', (state) => { if (state === 'active') setNow(Date.now()) })
    return () => { clearInterval(timer); subscription.remove() }
  }, [])
  if (chat.thought || chat.greeting || (chat.busy && (!chat.status || chat.status.state === 'connecting') && !chat.messages.at(-1)?.content)) return 'thinking'
  if (chat.busy) return 'working'
  const hour = new Date(now).getHours()
  const last = chat.messages.at(-1)?.createdAt
  const quiet = last ? now - Date.parse(last) > QUIET : false
  return hour < 6 || quiet ? 'sleeping' : 'happy'
}

export function ChatScreen({ chat, name, known, updateReady, onMenu, onApps, onHold }: { chat: ReturnType<typeof useChat>; name?: string; /** The chat on the server has been looked for. */ known: boolean; updateReady: boolean; onMenu: () => void; onApps: () => void; onHold: NonNullable<Actions['onHold']> }) {
  const insets = useSafeAreaInsets()
  const [problem, setProblem] = useState('')
  const list = useRef<FlatList<Message>>(null)
  const [atEnd, setAtEnd] = useState(true)
  const mood = useMood(chat)

  useEffect(() => { setProblem('') }, [chat.chatId])
  const shownProblem = problem || chat.error?.message || ''
  // Bouse's answers as the bubbles they are sent as, and its typing while it writes first.
  const bubbles = toBubbles(chat.messages)
  const shown: Message[] = chat.greeting ? [...bubbles, { id: 'hello', key: 'hello', role: 'assistant', content: '', status: 'writing' }] : bubbles
  const lastAnswer = [...shown].reverse().find((item) => item.role === 'assistant')
  // The list is drawn newest first, so it opens at the latest message.
  const reversed = [...shown].reverse()
  const top = insets.top + 150

  return <KeyboardAvoidingView style={styles.screen} behavior="padding">
    <View style={styles.screen}>
      {/* A new chat offers messages to start with. */}
      {chat.loading ? <View style={styles.center}><ActivityIndicator color={colors.muted} /></View>
        : shown.length ? <FlatList ref={list} inverted data={reversed} keyExtractor={(item) => item.key || item.id}
          keyboardShouldPersistTaps="handled" keyboardDismissMode="interactive"
          onScroll={(event) => setAtEnd(event.nativeEvent.contentOffset.y < 120)} scrollEventThrottle={64}
          contentContainerStyle={[styles.list, { paddingTop: 22, paddingBottom: top }]}
          renderItem={({ item }) => <Bubble message={item} chatId={chat.chatId} status={item.status === 'writing' ? chat.status : null} thought={item.status === 'writing' ? chat.thought : ''}
            onRetry={item === lastAnswer && !chat.busy && chat.chatId ? chat.regenerate : undefined} onProblem={setProblem}
            onSuggest={item === lastAnswer && !chat.busy ? (text) => chat.ask(text) : undefined} onHold={onHold} />} />
          : known && !chat.chatId ? <Welcome name={name} top={top} onSend={(words) => chat.ask(words)} onApps={onApps} />
            : <View style={styles.screen} />}

      {/* Soft shadows at the top and bottom, so messages fade under the header and the box. */}
      <Fade from="top" height={insets.top + 132} />
      <Fade from="bottom" height={34} strength={0.9} />

      {/* The header floats over the conversation. */}
      <View pointerEvents="box-none" style={[styles.header, { paddingTop: insets.top + 8 }]}>
        <Springy accessibilityRole="button" accessibilityLabel={updateReady ? 'Open the menu. An update is ready' : 'Open the menu'} onPress={onMenu} style={styles.headerButton}>
          <Icon name="menu" size={24} />
          {updateReady ? <View style={styles.dot} /> : null}
        </Springy>
        <View style={styles.who} accessibilityRole="header" pointerEvents="none">
          <View style={styles.avatar}><Mascot size={78} working={chat.busy} mood={mood} /></View>
          <View style={styles.nameChip}><T weight="bold" style={styles.name}>Bouse</T></View>
        </View>
        <Springy accessibilityRole="button" accessibilityLabel="Invite a friend" onPress={() => Share.share({ message: INVITE }).catch(() => {})} style={styles.invite}>
          <T weight="medium" style={styles.inviteText}>Invite</T>
        </Springy>
      </View>

      {!atEnd && chat.messages.length ? <Appear offset={6} style={styles.downWrap}>
        <Springy accessibilityRole="button" accessibilityLabel="Go to the latest message" onPress={() => list.current?.scrollToOffset({ offset: 0, animated: true })} style={styles.down}>
          <Icon name="downArrow" size={22} color={colors.onMine} />
        </Springy>
      </Appear> : null}
    </View>

    <View style={styles.bottom}>
      {shownProblem ? <Pressable accessibilityRole="button" onPress={() => { setProblem(''); chat.error?.retry?.() }} style={styles.problem}>
        <T style={styles.problemText}>{shownProblem}{chat.error?.retry && !problem ? '  Tap to try again.' : ''}</T>
      </Pressable> : null}
      {!problem && chat.error?.plan && !ownMode() ? <Springy accessibilityRole="button" onPress={upgrade} style={styles.upgrade}>
        <T weight="bold" style={styles.upgradeText}>Upgrade plan</T>
      </Springy> : null}
      <ApprovalCard />
      <Composer chat={chat} onProblem={setProblem} onApps={onApps} />
    </View>
  </KeyboardAvoidingView>
}

const styles = themed(() => StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  list: { paddingHorizontal: 14, gap: 14 },
  header: { position: 'absolute', left: 0, right: 0, top: 0, flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', paddingHorizontal: 14 },
  headerButton: { width: 54, height: 54, borderRadius: 27, backgroundColor: 'rgba(40,40,43,0.94)', alignItems: 'center', justifyContent: 'center', borderWidth: StyleSheet.hairlineWidth, borderColor: 'rgba(255,255,255,0.08)' },
  dot: { position: 'absolute', top: 9, right: 9, width: 10, height: 10, borderRadius: 5, backgroundColor: colors.mine },
  who: { alignItems: 'center', position: 'absolute', left: 0, right: 0, top: 0 },
  avatar: { width: 88, height: 88, borderRadius: 44, backgroundColor: '#000000', alignItems: 'center', justifyContent: 'center', marginTop: 30, borderWidth: 2, borderColor: 'rgba(165,148,255,0.45)' },
  nameChip: { marginTop: -14, paddingHorizontal: 16, paddingVertical: 5, borderRadius: 16, backgroundColor: 'rgba(40,40,43,0.97)', borderWidth: StyleSheet.hairlineWidth, borderColor: 'rgba(255,255,255,0.08)' },
  name: { fontSize: 15.5 },
  invite: { height: 54, paddingHorizontal: 20, borderRadius: 27, backgroundColor: 'rgba(40,40,43,0.94)', alignItems: 'center', justifyContent: 'center', borderWidth: StyleSheet.hairlineWidth, borderColor: 'rgba(255,255,255,0.08)' },
  inviteText: { fontSize: 17 },
  downWrap: { position: 'absolute', alignSelf: 'center', bottom: 14 },
  down: { width: 44, height: 44, borderRadius: 22, backgroundColor: colors.mine, alignItems: 'center', justifyContent: 'center' },
  bottom: { paddingHorizontal: 12, paddingTop: 2, paddingBottom: 8, gap: 8, backgroundColor: colors.background },
  problem: { alignSelf: 'center', paddingHorizontal: 14, paddingVertical: 8, borderRadius: 16, backgroundColor: '#2a1414' },
  problemText: { color: colors.danger, fontSize: 14, textAlign: 'center' },
  upgrade: { alignSelf: 'center', paddingHorizontal: 18, height: 38, borderRadius: 19, justifyContent: 'center', backgroundColor: colors.mine },
  upgradeText: { color: colors.onMine, fontSize: 14.5 },
}))
