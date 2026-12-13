// Connectors: the person's apps, through Composio. Any app in Composio's
// catalogue can be connected, not only the ones listed here.
import { useState } from 'react'
import { Linking, RefreshControl, ScrollView, StyleSheet, TextInput, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { CATALOG, slugOf, useApps } from '../apps'
import { ConnectCard } from '../components/ConnectCard'
import { Appear, Springy } from '../components/motion'
import { Icon, T } from '../components/ui'
import { colors, fonts, themed } from '../theme'

export function AppsScreen() {
  const insets = useSafeAreaInsets()
  const apps = useApps()
  const [query, setQuery] = useState('')
  const [refreshing, setRefreshing] = useState(false)
  const [other, setOther] = useState('')
  const [otherProblem, setOtherProblem] = useState('')

  const words = query.trim().toLowerCase()
  const groups = CATALOG.map((group) => ({ ...group, apps: group.apps.filter((app) => !words || app.name.toLowerCase().includes(words) || app.slug.includes(words)) })).filter((group) => group.apps.length)
  const listed = new Set(CATALOG.flatMap((group) => group.apps.map((app) => app.slug)))
  // Apps connected from the chat or by name that are not in the list above.
  const extra = apps.connected.filter((app) => !listed.has(app.id))
  const plan = apps.status && !apps.status.allowed
  const usage = apps.status?.usage?.daily

  const connectOther = () => {
    const slug = slugOf(other)
    if (!slug) return
    setOtherProblem('')
    apps.connect(slug).then(() => setOther('')).catch((failure) => setOtherProblem(failure.message))
  }

  return <ScrollView style={styles.screen} keyboardShouldPersistTaps="handled"
    contentContainerStyle={[styles.content, { paddingTop: insets.top + 18, paddingBottom: 30 }]}
    refreshControl={<RefreshControl refreshing={refreshing} tintColor={colors.muted} onRefresh={async () => { setRefreshing(true); await apps.refresh(); setRefreshing(false) }} />}>
    <Appear style={styles.head}>
      <T weight="bold" style={styles.title}>Apps</T>
      <T style={styles.lead}>Connect your apps and ask Bouse to use them. You sign in on the app's own page, and Bouse can only reach what you connect.</T>
    </Appear>

    {plan ? <View style={styles.notice}>
      <Icon name="bolt" size={20} color={colors.bouse} />
      <View style={styles.noticeText}>
        <T weight="medium">Apps are part of VOAI Plus and above</T>
        <T style={styles.small}>Upgrade your VOAI plan on voai.im to connect apps. Chatting with Bouse works on every plan.</T>
        <T weight="bold" style={styles.link} onPress={() => Linking.openURL('https://www.voai.im').catch(() => {})}>Open voai.im</T>
      </View>
    </View> : null}
    {apps.status && apps.status.allowed && !apps.status.available ? <View style={styles.notice}><Icon name="plug" size={20} color={colors.muted} /><T style={[styles.small, styles.noticeText]}>Connecting apps is not available right now. Try again later.</T></View> : null}
    {apps.error && !plan ? <T style={styles.error}>{apps.error}</T> : null}
    {usage ? <T style={styles.small}>Answers that use apps today: {usage.used} of {usage.limit}.</T> : null}
    <View style={styles.notice}>
      <Icon name="person" size={20} color={colors.muted} />
      <T style={[styles.small, styles.noticeText]}>For now Bouse reads from your apps: mail, events, files, tasks and more. Sending, posting and changing things stay with you in the app itself.</T>
    </View>

    <View style={styles.search}>
      <Icon name="search" size={20} color={colors.muted} />
      <TextInput value={query} onChangeText={setQuery} placeholder="Search apps" placeholderTextColor={colors.placeholder} style={styles.searchInput} cursorColor={colors.mine} accessibilityLabel="Search apps" />
    </View>

    {extra.length && !words ? <View style={styles.group}>
      <T weight="bold" style={styles.groupTitle}>Also connected</T>
      {extra.map((app) => <ConnectCard key={app.id} slug={app.id} name={app.name} />)}
    </View> : null}

    {groups.map((group) => <View key={group.title} style={styles.group}>
      <T weight="bold" style={styles.groupTitle}>{group.title}</T>
      {group.apps.map((app) => <ConnectCard key={app.slug} slug={app.slug} name={app.name} />)}
    </View>)}

    <View style={styles.group}>
      <T weight="bold" style={styles.groupTitle}>Any other app</T>
      <T style={styles.small}>Composio has more than a thousand apps. Type one's name, such as Mailchimp or Zendesk.</T>
      <View style={styles.otherRow}>
        <TextInput value={other} onChangeText={setOther} placeholder="App name" placeholderTextColor={colors.placeholder} autoCapitalize="none" autoCorrect={false}
          onSubmitEditing={connectOther} style={[styles.search, styles.otherInput]} cursorColor={colors.mine} accessibilityLabel="App name" />
        <Springy accessibilityRole="button" accessibilityLabel="Connect this app" disabled={!slugOf(other) || Boolean(apps.pending[slugOf(other)])} onPress={connectOther} style={styles.otherButton}>
          <T weight="bold" style={styles.otherLabel}>{apps.pending[slugOf(other)] ? 'Opening...' : 'Connect'}</T>
        </Springy>
      </View>
      {otherProblem ? <T style={styles.error}>{otherProblem}</T> : null}
    </View>
    {apps.loading ? null : <T style={styles.footer}>Connections are made through Composio, for your VOAI account.</T>}
  </ScrollView>
}

const styles = themed(() => StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { paddingHorizontal: 16, gap: 14 },
  head: { gap: 8, marginBottom: 4 },
  title: { fontSize: 34, fontFamily: fonts.heading, letterSpacing: -0.8 },
  lead: { color: colors.muted, fontSize: 15.5, lineHeight: 22 },
  notice: { flexDirection: 'row', gap: 12, padding: 14, borderRadius: 20, backgroundColor: colors.theirs, alignItems: 'flex-start' },
  noticeText: { flex: 1, gap: 4 },
  small: { color: colors.muted, fontSize: 14, lineHeight: 20 },
  link: { color: colors.mine, fontSize: 14.5 },
  error: { color: colors.danger, fontSize: 14 },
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
