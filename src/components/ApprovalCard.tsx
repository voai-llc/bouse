// Own-key mode: before Bouse sends, posts, deletes or changes anything in the person's apps, it
// waits here for a tap. Only the tap decides; nothing Bouse writes can answer it.
import { useSyncExternalStore } from 'react'
import { ScrollView, StyleSheet, View } from 'react-native'
import { approvals } from '../local/backend'
import { tap } from '../haptics'
import { colors, fonts, themed } from '../theme'
import { Appear } from './motion'
import { Button, T } from './ui'

export function ApprovalCard() {
  const request = useSyncExternalStore(approvals.subscribe, approvals.current)
  if (!request) return null
  return <Appear key={request.id} offset={12} style={styles.card}>
    <T style={styles.kicker}>Bouse wants to</T>
    <T weight="bold" style={styles.title}>{request.title}</T>
    <ScrollView style={styles.detailBox} nestedScrollEnabled><T style={styles.detail}>{request.detail}</T></ScrollView>
    <View style={styles.row}>
      <View style={styles.fill}><Button kind="quiet" label="Don't" onPress={() => approvals.answer(request.id, false)} /></View>
      <View style={styles.fill}><Button label="Allow" onPress={() => { tap('done'); approvals.answer(request.id, true) }} /></View>
    </View>
  </Appear>
}

const styles = themed(() => StyleSheet.create({
  card: { marginHorizontal: 12, marginBottom: 8, padding: 16, gap: 6, borderRadius: 24, backgroundColor: colors.theirs, borderWidth: 1, borderColor: colors.bouse },
  kicker: { color: colors.muted, fontSize: 13 },
  title: { fontSize: 17 },
  detailBox: { maxHeight: 140 },
  detail: { color: colors.muted, fontSize: 13, fontFamily: fonts.mono },
  row: { flexDirection: 'row', gap: 10, marginTop: 6 },
  fill: { flex: 1 },
}))
