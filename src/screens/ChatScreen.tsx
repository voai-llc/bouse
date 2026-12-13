// The conversation with Bouse, laid out like a messaging app.
import { useEffect, useRef, useState } from 'react'
import { ActivityIndicator, FlatList, KeyboardAvoidingView, Pressable, Share, StyleSheet, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import type { Message } from '../api'
import { mentionOf, useApps } from '../apps'
import { AppLogo } from '../components/AppLogo'
import { Bubble } from '../components/Bubble'
import { Composer } from '../components/Composer'
import { Mascot } from '../components/Mascot'
import { Appear, Springy } from '../components/motion'
import { Icon, T } from '../components/ui'
import { colors, fonts, themed } from '../theme'
import type { useChat } from '../useChat'

const INVITE = 'I use Bouse, an assistant that gets things done in my apps. Make a VOAI account to try it: https://www.voai.im'

// Things to try, each one a real thing Bouse can do with the server today.
const STARTERS = [
  'What is on my calendar this week?',
  'Summarise my unread emails',
  'Find the latest files in my Drive',
  'Write a short plan for my day',
]

export function ChatScreen({ chat, name, onMenu, onApps }: { chat: ReturnType<typeof useChat>; name?: string; onMenu: () => void; onApps: () => void }) {
  const insets = useSafeAreaInsets()
  const apps = useApps()
  const [problem, setProblem] = useState('')
  const list = useRef<FlatList<Message>>(null)
  const [atEnd, setAtEnd] = useState(true)

  useEffect(() => { setProblem('') }, [chat.chatId])
  const shownProblem = problem || chat.error?.message || ''
  const lastAnswer = [...chat.messages].reverse().find((item) => item.role === 'assistant')
  // The list is drawn newest first, so it opens at the latest message.
  const reversed = [...chat.messages].reverse()
  const first = (name || '').trim().split(/\s+/)[0]

  return <KeyboardAvoidingView style={styles.screen} behavior="padding">
    <View style={styles.screen}>
      {chat.loading ? <View style={styles.center}><ActivityIndicator color={colors.muted} /></View>
        : chat.messages.length ? <FlatList ref={list} inverted data={reversed} keyExtractor={(item) => item.key || item.id}
          keyboardShouldPersistTaps="handled" keyboardDismissMode="interactive"
          onScroll={(event) => setAtEnd(event.nativeEvent.contentOffset.y < 120)} scrollEventThrottle={64}
          contentContainerStyle={[styles.list, { paddingTop: 16, paddingBottom: insets.top + 150 }]}
          renderItem={({ item }) => <Bubble message={item} chatId={chat.chatId} status={item.status === 'writing' ? chat.status : null} thought={item.status === 'writing' ? chat.thought : ''}
            onRetry={item === lastAnswer && !chat.busy && chat.chatId ? chat.regenerate : undefined} onProblem={setProblem} />} />
          : <Welcome first={first} top={insets.top} onAsk={(text) => chat.ask(text)} connected={apps.connected} onApps={onApps} onUse={(appName) => chat.ask(`${mentionOf(appName)} What can you do for me in ${appName}?`)} />}

      {/* The header floats over the conversation, as in the reference layout. */}
      <View pointerEvents="box-none" style={[styles.header, { paddingTop: insets.top + 8 }]}>
        <Springy accessibilityRole="button" accessibilityLabel="Open the menu" onPress={onMenu} style={styles.headerButton}><Icon name="menu" size={24} /></Springy>
        <View style={styles.who} accessibilityRole="header">
          <View style={styles.avatar}><Mascot size={64} working={chat.busy} /></View>
          <View style={styles.nameChip}><T weight="bold" style={styles.name} numberOfLines={1}>{chat.title && chat.messages.length ? chat.title : 'Bouse'}</T></View>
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
      <Composer chat={chat} onProblem={setProblem} onApps={onApps} />
    </View>
  </KeyboardAvoidingView>
}

function Welcome({ first, top, onAsk, connected, onApps, onUse }: { first: string; top: number; onAsk: (text: string) => void; connected: { id: string; name: string }[]; onApps: () => void; onUse: (name: string) => void }) {
  return <View style={[styles.welcome, { paddingTop: top + 150 }]}>
    <Appear style={styles.hello}>
      <T weight="bold" style={styles.helloTitle}>{first ? `Hi ${first}, what should we get done?` : 'What should we get done?'}</T>
      <T style={styles.helloLead}>Ask me anything, or connect your apps and I will read your mail, calendar, files and more for you.</T>
    </Appear>
    <Appear delay={90} style={styles.starters}>
      {STARTERS.map((text) => <Springy key={text} accessibilityRole="button" onPress={() => onAsk(text)} style={styles.starter}>
        <T style={styles.starterText}>{text}</T>
      </Springy>)}
    </Appear>
    <Appear delay={160} style={styles.appsRow}>
      {connected.length ? connected.slice(0, 5).map((app) => <Springy key={app.id} accessibilityRole="button" accessibilityLabel={`Use ${app.name}`} onPress={() => onUse(app.name)}>
        <AppLogo slug={app.id} name={app.name} size={44} />
      </Springy>) : null}
      <Springy accessibilityRole="button" accessibilityLabel="Connect apps" onPress={onApps} style={styles.addApp}><Icon name="plug" size={20} /><T weight="medium" style={styles.addAppText}>{connected.length ? 'More apps' : 'Connect apps'}</T></Springy>
    </Appear>
  </View>
}

const styles = themed(() => StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  list: { paddingHorizontal: 14, gap: 14 },
  header: { position: 'absolute', left: 0, right: 0, top: 0, flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', paddingHorizontal: 14 },
  headerButton: { width: 54, height: 54, borderRadius: 27, backgroundColor: 'rgba(44,44,46,0.92)', alignItems: 'center', justifyContent: 'center' },
  who: { alignItems: 'center', position: 'absolute', left: 0, right: 0, top: 0, pointerEvents: 'none' },
  avatar: { width: 84, height: 84, borderRadius: 42, backgroundColor: '#000000', alignItems: 'center', justifyContent: 'center', marginTop: 34 },
  nameChip: { marginTop: -12, maxWidth: 220, paddingHorizontal: 14, paddingVertical: 5, borderRadius: 16, backgroundColor: 'rgba(44,44,46,0.95)' },
  name: { fontSize: 15.5 },
  invite: { height: 54, paddingHorizontal: 20, borderRadius: 27, backgroundColor: 'rgba(44,44,46,0.92)', alignItems: 'center', justifyContent: 'center' },
  inviteText: { fontSize: 17 },
  downWrap: { position: 'absolute', alignSelf: 'center', bottom: 12 },
  down: { width: 44, height: 44, borderRadius: 22, backgroundColor: colors.mine, alignItems: 'center', justifyContent: 'center' },
  bottom: { paddingHorizontal: 12, paddingTop: 6, paddingBottom: 8, gap: 8, backgroundColor: colors.background },
  problem: { alignSelf: 'center', paddingHorizontal: 14, paddingVertical: 8, borderRadius: 16, backgroundColor: '#2a1414' },
  problemText: { color: colors.danger, fontSize: 14, textAlign: 'center' },
  welcome: { flex: 1, paddingHorizontal: 20, gap: 22 },
  hello: { gap: 10 },
  helloTitle: { fontSize: 28, lineHeight: 34, fontFamily: fonts.heading, letterSpacing: -0.6 },
  helloLead: { color: colors.muted, fontSize: 16, lineHeight: 23 },
  starters: { gap: 10, alignItems: 'flex-start' },
  starter: { backgroundColor: colors.theirs, borderRadius: 22, paddingHorizontal: 16, paddingVertical: 11 },
  starterText: { fontSize: 15.5 },
  appsRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 10 },
  addApp: { flexDirection: 'row', alignItems: 'center', gap: 8, height: 44, paddingHorizontal: 16, borderRadius: 22, borderWidth: 1, borderColor: colors.line },
  addAppText: { fontSize: 15 },
}))
