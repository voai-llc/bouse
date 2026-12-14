// Apps: the person's own Composio account, and the apps they reach through it.
// Composio has more than a thousand apps, not only the ones listed here.
import { ownMode } from '../own'
import { useEffect, useState } from 'react'
import { ActivityIndicator, Linking, RefreshControl, ScrollView, StyleSheet, Switch, TextInput, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { appName, CATALOG, useApps } from '../apps'
import { AppLogo } from '../components/AppLogo'
import { ConnectCard } from '../components/ConnectCard'
import { Appear, Springy } from '../components/motion'
import { Icon, T } from '../components/ui'
import { colors, fonts, themed } from '../theme'

function ComposioCard() {
  const apps = useApps()
  const [problem, setProblem] = useState('')
  const linked = apps.composio
  const busy = Boolean(apps.pending)
  return <View style={styles.account}>
    <View style={styles.accountTop}>
      <AppLogo slug="composio" name="Composio" size={52} />
      <View style={styles.fill}>
        <T weight="bold" style={styles.accountName}>Your Composio account</T>
        <T style={styles.small}>{linked ? 'Linked. Bouse can reach the apps you sign in to there.' : 'Sign in to Composio once. Then connect any app.'}</T>
      </View>
    </View>
    {linked ? <>
      {ownMode() ? <T style={styles.small}>Bouse asks before it sends, posts, deletes or changes anything: tap Allow in the chat.</T> : <View style={styles.toggle}>
        <View style={styles.fill}>
          <T weight="medium">Let Bouse act in your apps</T>
          <T style={styles.small}>Send, post, create and change things. Off: Bouse only reads.</T>
        </View>
        <Switch value={linked.allowChanges} onValueChange={(value) => apps.setChanges(value)} trackColor={{ true: colors.mine, false: '#3a3a3c' }} thumbColor="#ffffff" />
      </View>}
      <Springy accessibilityRole="button" onPress={() => apps.unlinkComposio()} style={styles.unlink}>
        <T weight="medium" style={styles.unlinkText}>Unlink Composio</T>
      </Springy>
    </> : <Springy accessibilityRole="button" accessibilityLabel="Sign in to Composio" disabled={busy}
      onPress={() => { setProblem(''); apps.linkComposio().catch((failure) => setProblem(failure.message)) }} style={styles.link}>
      {busy ? <ActivityIndicator size="small" color={colors.onMine} /> : null}
      <T weight="bold" style={styles.linkText}>{apps.pending === 'checking' ? 'Waiting for Composio...' : apps.pending ? 'Opening...' : 'Sign in to Composio'}</T>
    </Springy>}
    {apps.pending === 'checking' ? <T style={styles.small}>Finish signing in in the browser, then come back here.</T> : null}
    {problem ? <T style={styles.error}>{problem}</T> : null}
  </View>
}

export function AppsScreen() {
  const insets = useSafeAreaInsets()
  const apps = useApps()
  const [query, setQuery] = useState('')
  const [refreshing, setRefreshing] = useState(false)
  const [other, setOther] = useState('')
  const [otherProblem, setOtherProblem] = useState('')

  // Statuses are read again each time the tab opens.
  useEffect(() => { apps.refreshConnections() }, [])

  const words = query.trim().toLowerCase()
  const active = Object.keys(apps.connections).filter((slug) => apps.connections[slug] === 'active')
  const groups = CATALOG.map((group) => ({ ...group, apps: group.apps.filter((app) => !words || app.name.toLowerCase().includes(words) || app.slug.includes(words)) })).filter((group) => group.apps.length)
  const plan = apps.status && !apps.status.allowed

  const connectOther = () => {
    const name = other.trim()
    if (!name) return
    setOtherProblem('')
    apps.connect(name).then(() => setOther('')).catch((failure) => setOtherProblem(failure.message))
  }

  return <ScrollView style={styles.screen} keyboardShouldPersistTaps="handled"
    contentContainerStyle={[styles.content, { paddingTop: insets.top + 18, paddingBottom: 30 }]}
    refreshControl={<RefreshControl refreshing={refreshing} tintColor={colors.muted} onRefresh={async () => { setRefreshing(true); await apps.refresh(); setRefreshing(false) }} />}>
    <Appear style={styles.head}>
      <T weight="bold" style={styles.title}>Apps</T>
      <T style={styles.lead}>Bouse works in your apps through your own Composio account. Sign in to Composio, then tap Connect on any app and sign in to it.</T>
    </Appear>

    {plan ? <View style={styles.notice}>
      <Icon name="bolt" size={20} color={colors.bouse} />
      <View style={styles.fill}>
        <T weight="medium">Apps are part of VOAI Plus and above</T>
        <T style={styles.small}>Upgrade your VOAI plan on voai.im to connect apps. Chatting with Bouse works on every plan.</T>
        <T weight="bold" style={styles.linkInline} onPress={() => Linking.openURL('https://www.voai.im').catch(() => {})}>Open voai.im</T>
      </View>
    </View> : null}
    {apps.error && !plan ? <T style={styles.error}>{apps.error}</T> : null}

    {!plan ? <ComposioCard /> : null}

    <View style={styles.search}>
      <Icon name="search" size={20} color={colors.muted} />
      <TextInput value={query} onChangeText={setQuery} placeholder="Search apps" placeholderTextColor={colors.placeholder} style={styles.searchInput} cursorColor={colors.mine} accessibilityLabel="Search apps" />
    </View>

    {active.length && !words ? <View style={styles.group}>
      <T weight="bold" style={styles.groupTitle}>Connected</T>
      {active.map((slug) => <ConnectCard key={slug} slug={slug} name={appName(slug)} />)}
    </View> : null}

    {groups.filter((group) => words || group.apps.some((app) => !active.includes(app.slug))).map((group) => <View key={group.title} style={styles.group}>
      <T weight="bold" style={styles.groupTitle}>{group.title}</T>
      {group.apps.filter((app) => words || !active.includes(app.slug)).map((app) => <ConnectCard key={app.slug} slug={app.slug} name={app.name} />)}
    </View>)}

    <View style={styles.group}>
      <T weight="bold" style={styles.groupTitle}>Any other app</T>
      <T style={styles.small}>Type an app's name, such as Mailchimp or Zendesk.</T>
      <View style={styles.otherRow}>
        <TextInput value={other} onChangeText={setOther} placeholder="App name" placeholderTextColor={colors.placeholder} autoCorrect={false}
          onSubmitEditing={connectOther} style={[styles.search, styles.otherInput]} cursorColor={colors.mine} accessibilityLabel="App name" />
        <Springy accessibilityRole="button" accessibilityLabel="Connect this app" disabled={!other.trim() || Boolean(apps.pending)} onPress={connectOther} style={styles.otherButton}>
          <T weight="bold" style={styles.otherLabel}>Connect</T>
        </Springy>
      </View>
      {otherProblem ? <T style={styles.error}>{otherProblem}</T> : null}
    </View>
    <T style={styles.footer}>Your Composio sign-in is kept by the VOAI server for your account only.</T>
  </ScrollView>
}

const styles = themed(() => StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { paddingHorizontal: 16, gap: 14 },
  fill: { flex: 1, gap: 4 },
  head: { gap: 8, marginBottom: 4 },
  title: { fontSize: 34, fontFamily: fonts.heading, letterSpacing: -0.8 },
  lead: { color: colors.muted, fontSize: 15.5, lineHeight: 22 },
  notice: { flexDirection: 'row', gap: 12, padding: 14, borderRadius: 20, backgroundColor: colors.theirs, alignItems: 'flex-start' },
  small: { color: colors.muted, fontSize: 14, lineHeight: 20 },
  linkInline: { color: colors.mine, fontSize: 14.5 },
  error: { color: colors.danger, fontSize: 14 },
  account: { backgroundColor: colors.theirs, borderRadius: 26, padding: 16, gap: 14, borderWidth: 1, borderColor: '#2f2f33' },
  accountTop: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  accountName: { fontSize: 17.5 },
  toggle: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  link: { minHeight: 48, borderRadius: 24, flexDirection: 'row', gap: 8, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.mine },
  linkText: { color: colors.onMine, fontSize: 16 },
  unlink: { alignSelf: 'flex-start', paddingVertical: 6 },
  unlinkText: { color: colors.danger, fontSize: 14.5 },
  search: { flexDirection: 'row', alignItems: 'center', gap: 10, height: 50, borderRadius: 25, backgroundColor: colors.theirs, paddingHorizontal: 16 },
  searchInput: { flex: 1, color: colors.text, fontFamily: fonts.regular, fontSize: 16 },
  group: { gap: 10, marginTop: 6 },
  groupTitle: { fontSize: 18 },
  otherRow: { flexDirection: 'row', gap: 10, alignItems: 'center' },
  otherInput: { flex: 1, color: colors.text, fontFamily: fonts.regular, fontSize: 16 },
  otherButton: { height: 50, paddingHorizontal: 20, borderRadius: 25, backgroundColor: colors.mine, alignItems: 'center', justifyContent: 'center' },
  otherLabel: { color: colors.onMine },
  footer: { color: colors.faint, fontSize: 12.5, textAlign: 'center', marginTop: 8 },
}))
