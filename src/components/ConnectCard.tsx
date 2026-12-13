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
  const opened = href ? apps.opened[href] : false
  const busy = !href && !apps.composio && Boolean(apps.pending)
  const label = opened ? 'Opened' : busy ? (apps.pending === 'checking' ? 'Signing in to Composio...' : 'Opening...') : 'Connect'
  const press = () => {
    if (busy) return
    setProblem('')
    ;(href ? apps.openLink(href) : apps.connect(name)).catch((failure) => setProblem(failure.message))
  }
  return <View style={[styles.card, compact && styles.compact]}>
    <View style={styles.top}>
      <AppLogo slug={slug} name={name} size={compact ? 44 : 52} />
      <View style={styles.words}>
        <T weight="medium" numberOfLines={1} style={styles.name}>{name}</T>
        <T style={styles.kind}>{href ? 'Sign in to connect' : 'Connector'}</T>
      </View>
    </View>
    <Springy accessibilityRole="button" accessibilityLabel={`${label}: ${name}`} accessibilityState={{ disabled: busy }} onPress={press}
      style={[styles.button, opened ? styles.done : styles.go]}>
      {busy ? <ActivityIndicator size="small" color={colors.onMine} /> : opened ? <Icon name="check" size={18} color={colors.muted} /> : null}
      <T weight="bold" style={[styles.label, opened && styles.labelDone]}>{label}</T>
    </Springy>
    {problem ? <T style={styles.problem}>{problem}</T> : null}
  </View>
}

const styles = themed(() => StyleSheet.create({
  card: { backgroundColor: colors.theirs, borderRadius: 26, padding: 16, gap: 14 },
  compact: { maxWidth: 320, width: '100%' },
  top: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  words: { flex: 1, gap: 2 },
  name: { fontSize: 17.5 },
  kind: { color: colors.muted, fontSize: 14.5 },
  button: { minHeight: 46, borderRadius: 23, flexDirection: 'row', gap: 8, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 14 },
  go: { backgroundColor: colors.mine },
  done: { backgroundColor: '#2a2a2d' },
  label: { color: colors.onMine, fontSize: 16 },
  labelDone: { color: colors.text },
  problem: { color: colors.danger, fontSize: 13.5 },
}))
