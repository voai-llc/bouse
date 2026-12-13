// One app as a card with its connect button, in the Apps tab and in the chat.
import { ActivityIndicator, StyleSheet, View } from 'react-native'
import { useApps } from '../apps'
import { colors, themed } from '../theme'
import { AppLogo } from './AppLogo'
import { Springy } from './motion'
import { Icon, T } from './ui'

export function ConnectCard({ slug, name, href, compact }: { slug: string; name: string; href?: string; compact?: boolean }) {
  const apps = useApps()
  const done = slug ? apps.isConnected(slug) : false
  const state = apps.pending[slug]
  const label = done ? 'Connected' : state === 'opening' ? 'Opening...' : state === 'checking' ? 'Checking...' : 'Connect'
  const press = () => {
    if (done || state) return
    ;(href ? apps.openLink(href) : apps.connect(slug)).catch(() => {})
  }
  return <View style={[styles.card, compact && styles.compact]}>
    <View style={styles.top}>
      <AppLogo slug={slug} name={name} size={compact ? 44 : 52} />
      <View style={styles.words}>
        <T weight="medium" numberOfLines={1} style={styles.name}>{name}</T>
        <T style={styles.kind}>Connector</T>
      </View>
    </View>
    <Springy accessibilityRole="button" accessibilityLabel={`${label}: ${name}`} accessibilityState={{ disabled: done || Boolean(state) }} onPress={press}
      style={[styles.button, done ? styles.done : styles.go]}>
      {state ? <ActivityIndicator size="small" color={colors.text} /> : done ? <Icon name="check" size={18} color={colors.muted} /> : null}
      <T weight="bold" style={[styles.label, done && styles.labelDone]}>{label}</T>
    </Springy>
  </View>
}

const styles = themed(() => StyleSheet.create({
  card: { backgroundColor: colors.theirs, borderRadius: 26, padding: 16, gap: 14 },
  compact: { maxWidth: 320, width: '100%' },
  top: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  words: { flex: 1, gap: 2 },
  name: { fontSize: 17.5 },
  kind: { color: colors.muted, fontSize: 14.5 },
  button: { minHeight: 46, borderRadius: 23, flexDirection: 'row', gap: 8, alignItems: 'center', justifyContent: 'center' },
  go: { backgroundColor: colors.mine },
  done: { backgroundColor: '#2a2a2d' },
  label: { color: colors.onMine, fontSize: 16 },
  labelDone: { color: colors.text },
}))
