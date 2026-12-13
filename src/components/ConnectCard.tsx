// One app as a card with its connect button, in the Apps tab and in the chat.
// Apps are reached through the person's own Composio account: tapping Connect
// signs in to Composio first if needed, then Bouse gives the app's sign-in link.
import { useState } from 'react'
import { ActivityIndicator, StyleSheet, View } from 'react-native'
import { useApps } from '../apps'
import { colors, themed } from '../theme'
import { AppLogo } from './AppLogo'
import { Springy } from './motion'
import { Icon, T } from './ui'

export function ConnectCard({ slug, name, href, compact }: { slug: string; name: string; href?: string; compact?: boolean }) {
  const apps = useApps()
  const [problem, setProblem] = useState('')
  const connected = Boolean(slug) && apps.isConnected(slug)
  const started = Boolean(slug) && apps.connections[slug] === 'initiated'
  const opened = href ? apps.opened[href] : false
  const busy = !href && !apps.composio && Boolean(apps.pending)
  const label = connected ? 'Connected'
    : busy ? (apps.pending === 'checking' ? 'Signing in to Composio...' : 'Opening...')
      : opened ? 'Opened. Finish in the browser' : started && !href ? 'Finish connecting' : 'Connect'
  const press = () => {
    if (busy || connected) return
    setProblem('')
    ;(href ? apps.openLink(href) : apps.connect(name)).catch((failure) => setProblem(failure.message))
  }
  return <View style={[styles.card, compact && styles.compact]}>
    <View style={styles.top}>
      <AppLogo slug={slug} name={name} size={compact ? 46 : 52} />
      <View style={styles.words}>
        <T weight="medium" numberOfLines={1} style={styles.name}>{name}</T>
        <T numberOfLines={1} style={styles.kind}>{connected ? 'Connected through Composio' : 'Connector'}</T>
      </View>
    </View>
    <Springy accessibilityRole="button" accessibilityLabel={`${label}: ${name}`} accessibilityState={{ disabled: busy || connected }} onPress={press}
      style={[styles.button, connected || opened ? styles.done : styles.go]}>
      {busy ? <ActivityIndicator size="small" color={colors.onMine} /> : connected ? <Icon name="check" size={18} color={colors.text} /> : null}
      <T weight="bold" numberOfLines={1} style={[styles.label, (connected || opened) && styles.labelDone]}>{label}</T>
    </Springy>
    {problem ? <T style={styles.problem}>{problem}</T> : null}
  </View>
}

const styles = themed(() => StyleSheet.create({
  card: { backgroundColor: colors.theirs, borderRadius: 26, padding: 16, gap: 14 },
  // In the chat the card keeps a steady width, so its words are not squeezed.
  compact: { width: 300, maxWidth: '100%' },
  top: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  words: { flex: 1, minWidth: 0, gap: 2 },
  name: { fontSize: 17.5 },
  kind: { color: colors.muted, fontSize: 14.5 },
  button: { minHeight: 48, borderRadius: 24, flexDirection: 'row', gap: 8, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 16 },
  go: { backgroundColor: colors.mine },
  done: { backgroundColor: '#2c2c2f' },
  label: { color: colors.onMine, fontSize: 16, flexShrink: 1 },
  labelDone: { color: colors.text },
  problem: { color: colors.danger, fontSize: 13.5 },
}))
