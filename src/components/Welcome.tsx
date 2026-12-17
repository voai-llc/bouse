// An empty chat: Bouse says hello and offers messages to send with one tap.
import { ScrollView, StyleSheet, View } from 'react-native'
import { mentionOf, useApps } from '../apps'
import { ownMode } from '../own'
import { colors, themed } from '../theme'
import { Appear, Springy } from './motion'
import { Icon, T, type IconName } from './ui'

type Starter = { icon: IconName; tint: string; label: string; words: string }

const PLAN: Starter = { icon: 'check', tint: '#2fb457', label: 'Plan my day', words: 'Help me plan my day.' }
const WRITE: Starter = { icon: 'edit', tint: '#f08a1c', label: 'Write a message', words: 'Help me write a message.' }
const NEWS: Starter = { icon: 'search', tint: '#0a7cff', label: "Today's news", words: "What's in the news today? Give me the three things worth knowing." }
const PICTURE: Starter = { icon: 'photo', tint: '#7d6cf0', label: 'Make me a picture', words: 'Make me a picture of a tiny astronaut drinking tea on the moon.' }
// With an own key, Bouse cannot search the web or make pictures.
const CHART: Starter = { icon: 'usage', tint: '#0a7cff', label: 'Draw a chart', words: 'Draw a chart of a well balanced 24-hour day.' }
const LIST: Starter = { icon: 'file', tint: '#7d6cf0', label: 'Make a checklist', words: 'Make me a packing checklist file for a weekend trip.' }

export function Welcome({ name, top, onSend, onApps }: { name?: string; top: number; onSend: (words: string) => void; onApps: () => void }) {
  const apps = useApps()
  const own = ownMode()
  // Once an app is connected, the first choices are about the person's own day.
  const mine: Starter[] = [
    ...(apps.isConnected('gmail') ? [{ icon: 'bubble', tint: '#e0493e', label: 'Check my email', words: `What is important in my ${mentionOf('Gmail')} today?` } as Starter] : []),
    ...(apps.isConnected('googlecalendar') ? [{ icon: 'bolt', tint: '#1aa39a', label: "Today's calendar", words: `What is on my ${mentionOf('Google Calendar')} today?` } as Starter] : []),
  ]
  const starters = [...mine, ...(own ? [PLAN, WRITE, CHART, LIST] : [NEWS, PICTURE, PLAN, WRITE])].slice(0, 4)
  // Offered only where the plan allows apps.
  const offerApps = !apps.loading && !apps.composio && apps.status?.allowed !== false
  const first = name?.trim().split(/\s+/)[0]

  return <ScrollView style={styles.screen} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}
    contentContainerStyle={[styles.content, { paddingTop: top }]}>
    <Appear style={styles.hello}>
      <T style={styles.words}>{first ? `Hi ${first} 👋` : 'Hi 👋'} I'm Bouse. Ask me anything, or tap one to start.</T>
    </Appear>
    <Appear delay={90} style={styles.grid}>
      {starters.map((item) => <View key={item.label} style={styles.cell}>
        <Springy accessibilityRole="button" accessibilityLabel={item.label} accessibilityHint="Sends a message to Bouse" onPress={() => onSend(item.words)} style={styles.card}>
          <View style={[styles.icon, { backgroundColor: item.tint }]}><Icon name={item.icon} size={20} color="#ffffff" /></View>
          <T weight="medium" style={styles.label}>{item.label}</T>
        </Springy>
      </View>)}
    </Appear>
    {offerApps ? <Appear delay={180}>
      <Springy accessibilityRole="button" onPress={onApps} style={styles.apps}>
        <Icon name="plug" size={20} />
        <View style={styles.appsWords}>
          <T weight="medium">Connect your apps</T>
          <T style={styles.note}>Gmail, Calendar, Drive and more</T>
        </View>
        <Icon name="chevron" size={18} color={colors.faint} />
      </Springy>
    </Appear> : null}
  </ScrollView>
}

const styles = themed(() => StyleSheet.create({
  screen: { flex: 1 },
  content: { flexGrow: 1, justifyContent: 'flex-end', paddingHorizontal: 14, paddingBottom: 14, gap: 12 },
  hello: { alignSelf: 'flex-start', maxWidth: '90%', backgroundColor: colors.theirs, borderRadius: 26, paddingHorizontal: 18, paddingVertical: 12 },
  words: { fontSize: 17, lineHeight: 24 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', marginHorizontal: -5 },
  cell: { width: '50%', padding: 5 },
  card: { minHeight: 104, justifyContent: 'space-between', gap: 14, padding: 14, borderRadius: 24, backgroundColor: colors.theirs },
  icon: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  label: { fontSize: 15.5 },
  apps: { flexDirection: 'row', alignItems: 'center', gap: 14, padding: 16, borderRadius: 24, borderWidth: 1, borderColor: colors.line },
  appsWords: { flex: 1, gap: 2 },
  note: { color: colors.muted, fontSize: 13.5 },
}))
