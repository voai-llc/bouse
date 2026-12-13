// Files: what is in the account's VOAI cloud storage, the files Bouse made and
// the ones uploaded. A touch opens or shares one; holding it offers to delete.
import { useCallback, useEffect, useMemo, useState } from 'react'
import { ActivityIndicator, FlatList, Image, Pressable, RefreshControl, StyleSheet, TextInput, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import * as api from '../api'
import type { CloudFile } from '../api'
import { Appear, Springy } from '../components/motion'
import { Button, Icon, IconButton, Sheet, T } from '../components/ui'
import { shareCloudFile } from '../files'
import { FILTERS, matches, readableName, readableSize, shortDate, type Filter } from '../library'
import { colors, fonts, themed } from '../theme'

export function FilesScreen() {
  const insets = useSafeAreaInsets()
  const [files, setFiles] = useState<CloudFile[] | null>(null)
  const [filter, setFilter] = useState<Filter>('all')
  const [query, setQuery] = useState('')
  const [problem, setProblem] = useState('')
  const [opening, setOpening] = useState('')
  const [picked, setPicked] = useState<CloudFile | null>(null)
  const [deleting, setDeleting] = useState(false)
  const [refreshing, setRefreshing] = useState(false)

  const load = useCallback(async () => {
    try {
      setFiles(await api.listFiles())
      setProblem('')
    } catch (failure: any) {
      setProblem(failure.message)
      setFiles((old) => old || [])
    }
  }, [])
  useEffect(() => { load() }, [load])

  const shown = useMemo(() => (files || []).filter((file) => matches(file, filter, query)).sort((a, b) => String(b.modifiedAt).localeCompare(String(a.modifiedAt))), [files, filter, query])

  const open = (file: CloudFile) => {
    if (opening) return
    setOpening(file.filename)
    setProblem('')
    shareCloudFile(file.filename).catch((failure) => setProblem(failure.message)).finally(() => setOpening(''))
  }
  const remove = async () => {
    const file = picked!
    setDeleting(true)
    try {
      await api.deleteFile(file.filename)
      setFiles((list) => list?.filter((item) => item.filename !== file.filename) ?? null)
      setProblem('')
    } catch (failure: any) {
      setProblem(failure.message)
    }
    setDeleting(false)
    setPicked(null)
  }

  return <View style={styles.screen}>
    <View style={[styles.header, { paddingTop: insets.top + 18 }]}>
      <T weight="bold" style={styles.title}>Files</T>
    </View>
    <View style={styles.search}>
      <Icon name="search" size={18} color={colors.muted} />
      <TextInput value={query} onChangeText={setQuery} placeholder="Search your files" placeholderTextColor={colors.muted} style={styles.input} cursorColor={colors.mine} accessibilityLabel="Search your files" />
      {query ? <IconButton name="close" label="Clear file search" size={16} onPress={() => setQuery('')} /> : null}
    </View>
    <View style={styles.filters}>
      {FILTERS.map(([key, label]) => <Springy key={key} accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ selected: filter === key }} onPress={() => setFilter(key)} style={[styles.filter, filter === key && styles.filterOn]}>
        <T weight="medium" style={[styles.filterText, filter === key && styles.filterTextOn]}>{label}</T>
      </Springy>)}
    </View>
    {problem ? <T style={styles.error}>{problem}</T> : null}
    {!files ? <ActivityIndicator color={colors.muted} style={styles.loading} />
      : <FlatList data={shown} keyExtractor={(item) => `${item.folder}/${item.filename}`} contentContainerStyle={[styles.list, { paddingBottom: 24 }]} keyboardShouldPersistTaps="handled"
        refreshControl={<RefreshControl refreshing={refreshing} tintColor={colors.text} colors={[colors.onStrong]} progressBackgroundColor={colors.strong} onRefresh={() => { setRefreshing(true); load().finally(() => setRefreshing(false)) }} />}
        ListEmptyComponent={<T style={styles.empty}>{files.length ? 'No files match.' : 'Files you send Bouse, and files Bouse makes for you, appear here.'}</T>}
        renderItem={({ item, index }) => <Appear animate={index < 12} delay={Math.min(index, 11) * 25} offset={10}>
          <Pressable accessibilityRole="button" accessibilityLabel={readableName(item.filename)} accessibilityHint="Opens or shares. Hold to delete." onPress={() => open(item)} onLongPress={() => setPicked(item)} delayLongPress={350}
            accessibilityActions={[{ name: 'longpress', label: 'Delete' }]} onAccessibilityAction={(event) => { if (event.nativeEvent.actionName === 'longpress') setPicked(item) }}
            style={({ pressed }) => [styles.file, pressed && styles.pressed]}>
            <View style={styles.thumb}>
              {item.kind === 'image' ? <Image source={{ uri: api.fileUrl(item.filename), headers: api.authHeaders() }} style={styles.picture} />
                : <T weight="bold" style={styles.kind}>{(item.filename.split('.').pop() || '').slice(0, 4).toUpperCase()}</T>}
            </View>
            <View style={styles.words}>
              <T weight="medium" numberOfLines={1}>{readableName(item.filename)}</T>
              <T numberOfLines={1} style={styles.note}>{[readableSize(item.size), shortDate(item.modifiedAt), item.folder === 'uploads' ? 'Uploaded' : ''].filter(Boolean).join(' · ')}</T>
            </View>
            {opening === item.filename ? <ActivityIndicator color={colors.text} /> : <Icon name="share" size={18} color={colors.faint} />}
          </Pressable>
        </Appear>} />}
    <Sheet visible={Boolean(picked)} onClose={() => { if (!deleting) setPicked(null) }}>
      {picked ? <>
        <T weight="bold" numberOfLines={2}>{readableName(picked.filename)}</T>
        <T style={styles.note}>Deleting removes it from your cloud storage. This cannot be undone.</T>
        <Button kind="danger" label="Delete file" busy={deleting} onPress={remove} />
        <Button kind="quiet" label="Keep it" onPress={() => setPicked(null)} />
      </> : null}
    </Sheet>
  </View>
}

const styles = themed(() => StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  header: { paddingHorizontal: 16, paddingBottom: 12 },
  title: { fontSize: 34, fontFamily: fonts.heading, letterSpacing: -0.8 },
  search: { flexDirection: 'row', alignItems: 'center', gap: 10, marginHorizontal: 14, paddingLeft: 16, paddingRight: 4, height: 48, borderRadius: 24, backgroundColor: colors.theirs },
  input: { flex: 1, minWidth: 0, color: colors.text, fontFamily: fonts.regular, fontSize: 17, paddingVertical: 0 },
  filters: { flexDirection: 'row', gap: 8, paddingHorizontal: 14, paddingVertical: 12 },
  filter: { height: 36, paddingHorizontal: 16, borderRadius: 18, justifyContent: 'center', backgroundColor: colors.chip },
  filterOn: { backgroundColor: colors.mine },
  filterText: { fontSize: 14.5 },
  filterTextOn: { color: colors.onMine },
  loading: { paddingTop: 40 },
  list: { paddingHorizontal: 8 },
  file: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: 8, paddingVertical: 10, borderRadius: 16 },
  pressed: { backgroundColor: colors.theirs },
  thumb: { width: 50, height: 50, borderRadius: 14, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.cardLine, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  picture: { width: '100%', height: '100%' },
  kind: { fontSize: 12, color: colors.mine },
  words: { flex: 1 },
  note: { color: colors.muted, fontSize: 14 },
  empty: { color: colors.muted, textAlign: 'center', marginTop: 48, paddingHorizontal: 32 },
  error: { color: colors.danger, textAlign: 'center', marginHorizontal: 16, marginBottom: 8, fontSize: 14 },
}))
