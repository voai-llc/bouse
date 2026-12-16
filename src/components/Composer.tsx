// The message box: + for photos, files and apps, the words, and the mic or send.
import { useEffect, useRef, useState } from 'react'
import { Image, Keyboard, Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native'
import { CATALOG, COMPOSIO_NAME, mentionOf, useApps } from '../apps'
import { checkFiles, isImage, MAX_FILES, type PickedFile } from '../attachments'
import { isRtl } from '../content'
import { pickFiles, type Source } from '../pickers'
import { getDraft, setDraft } from '../storage'
import { colors, fonts, themed } from '../theme'
import type { useChat } from '../useChat'
import { useDictation } from '../useDictation'
import { ownMode } from '../own'
import { AppLogo } from './AppLogo'
import { Appear, Springy } from './motion'
import { Icon, Sheet, T, type IconName } from './ui'

const CHOICES: [Source, IconName, string, string][] = [['camera', 'camera', 'Camera', '#2fb457'], ['photos', 'photo', 'Photos', '#0a7cff'], ['files', 'file', 'Files', '#f08a1c']]
const KNOWN = CATALOG.flatMap((group) => group.apps)

export function Composer({ chat, onProblem, onApps }: { chat: ReturnType<typeof useChat>; onProblem: (message: string) => void; onApps: () => void }) {
  const apps = useApps()
  const [text, setText] = useState(() => getDraft(chat.chatId))
  const [files, setFiles] = useState<PickedFile[]>([])
  const [menu, setMenu] = useState(false)
  const shownFor = useRef(chat.chatId)
  const latest = useRef(text)
  latest.current = text
  const dictation = useDictation(onProblem)

  // Each chat keeps its own unsent words.
  useEffect(() => {
    if (shownFor.current === chat.chatId) return
    shownFor.current = chat.chatId
    setText(getDraft(chat.chatId))
    setFiles([])
    dictation.cancel()
  }, [chat.chatId])
  // A message the server refused comes back to the box.
  useEffect(() => {
    if (!chat.returned) return
    setText(chat.returned.text)
    setFiles(chat.returned.files)
    chat.takeReturned()
  }, [chat.returned])

  const change = (value: string) => { setText(value); setDraft(chat.chatId, value) }

  const choose = async (source: Source) => {
    setMenu(false)
    try {
      const picked = await pickFiles(source, MAX_FILES - files.length)
      if (!picked.length) return
      const next = [...files, ...picked]
      const problem = checkFiles(next)
      if (problem) return onProblem(problem)
      onProblem('')
      setFiles(next)
    } catch (failure: any) {
      onProblem(failure.message || 'That could not be attached.')
    }
  }

  const send = () => {
    // While Bouse works, words join what it is doing; files wait for the answer to end.
    if (chat.busy && !files.length) {
      if (chat.interject(text)) change('')
      return
    }
    if (chat.ask(text, { files })) {
      change('')
      setFiles([])
      Keyboard.dismiss()
    }
  }

  const speak = () => {
    onProblem('')
    Keyboard.dismiss()
    const chatId = chat.chatId
    dictation.start(latest.current, 'auto', (spoken) => {
      if (shownFor.current === chatId) change(spoken.slice(0, 8000))
      else setDraft(chatId, spoken)
    })
  }

  const useApp = (name: string) => {
    setMenu(false)
    const mention = mentionOf(name)
    change(text.includes(mention) ? text : `${text.trim() ? `${text.trimEnd()} ` : ''}${mention} `)
  }

  // The apps connected in Composio, in the catalogue's order, then any others by their name.
  const connected = [
    ...KNOWN.filter((app) => apps.isConnected(app.slug)),
    ...Object.keys(apps.connections).filter((slug) => apps.isConnected(slug) && !KNOWN.some((app) => app.slug === slug)).map((slug) => ({ slug, name: slug.charAt(0).toUpperCase() + slug.slice(1) })),
  ]
  const usable = connected.length ? connected : apps.composio ? [{ slug: 'composio', name: COMPOSIO_NAME }] : []

  const ready = Boolean(text.trim() || files.length)
  return <View style={styles.wrap}>
    {files.length ? <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.files} keyboardShouldPersistTaps="handled">
      {files.map((file, index) => <Appear key={`${file.uri}-${index}`} offset={6} style={styles.attached}>
        {isImage(file) ? <Image source={{ uri: file.uri }} style={styles.thumb} /> : <View style={styles.thumbFile}><Icon name="file" size={18} color={colors.mine} /><T numberOfLines={1} style={styles.thumbName}>{file.name}</T></View>}
        <Pressable accessibilityRole="button" accessibilityLabel={`Remove ${file.name}`} hitSlop={8} onPress={() => setFiles(files.filter((_, at) => at !== index))} style={styles.remove}>
          <Icon name="close" size={13} color="#ffffff" />
        </Pressable>
      </Appear>)}
    </ScrollView> : null}
    <View style={[styles.pill, dictation.listening && styles.listening]}>
      {dictation.listening ? <>
        <Springy accessibilityRole="button" accessibilityLabel="Stop listening and throw it away" onPress={dictation.cancel} style={styles.round}><Icon name="close" size={22} /></Springy>
        <View style={styles.heard}>
          <T numberOfLines={2} style={styles.heardText}>{`${dictation.words.settled} ${dictation.words.interim}`.trim() || 'Listening...'}</T>
          <View style={[styles.level, { width: `${Math.round(20 + dictation.level * 80)}%` }]} />
        </View>
        <Springy accessibilityRole="button" accessibilityLabel="Done speaking" onPress={dictation.stop} style={[styles.round, styles.send]}><Icon name="check" size={22} color={colors.onMine} /></Springy>
      </> : <>
        <Springy accessibilityRole="button" accessibilityLabel="Add photos, files or an app" onPress={() => { Keyboard.dismiss(); setMenu(true); apps.refreshConnections() }} style={styles.round}>
          <Icon name="plus" size={26} />
        </Springy>
        <TextInput value={text} onChangeText={change} placeholder="Message" placeholderTextColor={colors.placeholder} multiline maxLength={8000}
          cursorColor={colors.mine} selectionColor={colors.selection} accessibilityLabel="Message"
          style={[styles.input, isRtl(text) && styles.rtl]} />
        {chat.busy && (!text.trim() || files.length)
          ? <Springy accessibilityRole="button" accessibilityLabel="Stop" onPress={chat.stop} style={[styles.round, styles.stop]}><Icon name="stop" size={16} color={colors.onStrong} /></Springy>
          : ready
            ? <Springy accessibilityRole="button" accessibilityLabel={chat.busy ? 'Send while Bouse works' : 'Send'} onPress={send} style={[styles.round, styles.send]}><Icon name="send" size={22} color={colors.onMine} /></Springy>
            // Voice typing runs on the VOAI server, so it is not there with an own key.
            : ownMode() ? <View style={[styles.round, styles.send, styles.idle]}><Icon name="send" size={22} color={colors.onMine} /></View>
              : <Springy accessibilityRole="button" accessibilityLabel="Speak a message" onPress={speak} style={styles.round}><Icon name="mic" size={24} /></Springy>}
      </>}
    </View>
    <Sheet visible={menu} onClose={() => setMenu(false)}>
      <T weight="bold" style={styles.sheetTitle}>Add to your message</T>
      <View style={styles.choices}>
        {CHOICES.map(([source, icon, label, tint]) => <Springy key={source} accessibilityRole="button" accessibilityLabel={label} onPress={() => choose(source)} style={styles.choice}>
          <View style={[styles.choiceIcon, { backgroundColor: tint }]}><Icon name={icon} size={26} color="#ffffff" /></View>
          <T weight="medium" style={styles.choiceLabel}>{label}</T>
        </Springy>)}
      </View>
      <View style={styles.group}>
        {usable.length ? <>
          <T style={styles.groupTitle}>Use an app</T>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
            {usable.map((app) => <Springy key={app.slug} accessibilityRole="button" accessibilityLabel={`Use ${app.name}`} onPress={() => useApp(app.name)} style={styles.chip}>
              <AppLogo slug={app.slug} name={app.name} size={28} />
              <T weight="medium" style={styles.chipName}>{app.name}</T>
            </Springy>)}
          </ScrollView>
          <View style={styles.divider} />
        </> : null}
        <Springy accessibilityRole="button" onPress={() => { setMenu(false); onApps() }} style={styles.row}>
          <View style={styles.rowIcon}><Icon name="plug" size={20} /></View>
          <View style={styles.rowWords}>
            <T weight="medium">{usable.length ? 'Connect more apps' : 'Connect your apps'}</T>
            <T style={styles.rowNote}>Gmail, Calendar, Drive and more</T>
          </View>
          <Icon name="chevron" size={18} color={colors.faint} />
        </Springy>
      </View>
    </Sheet>
  </View>
}

const styles = themed(() => StyleSheet.create({
  idle: { opacity: 0.35 },
  wrap: { gap: 8 },
  pill: { flexDirection: 'row', alignItems: 'flex-end', minHeight: 60, borderRadius: 30, backgroundColor: colors.theirs, paddingHorizontal: 6, paddingVertical: 6 },
  listening: { alignItems: 'center' },
  round: { width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center' },
  send: { backgroundColor: colors.mine },
  stop: { backgroundColor: colors.button },
  input: { flex: 1, color: colors.text, fontFamily: fonts.regular, fontSize: 17.5, lineHeight: 23, maxHeight: 150, paddingHorizontal: 6, paddingTop: 12, paddingBottom: 12 },
  rtl: { writingDirection: 'rtl', textAlign: 'right' },
  heard: { flex: 1, gap: 8, paddingHorizontal: 6 },
  heardText: { color: colors.text, fontSize: 16 },
  level: { height: 3, borderRadius: 2, backgroundColor: colors.mine },
  files: { gap: 8, paddingHorizontal: 4, paddingTop: 6 },
  attached: { position: 'relative' },
  thumb: { width: 64, height: 64, borderRadius: 16 },
  thumbFile: { width: 140, height: 64, borderRadius: 16, backgroundColor: colors.theirs, padding: 10, gap: 4, justifyContent: 'center' },
  thumbName: { fontSize: 12.5 },
  remove: { position: 'absolute', top: -6, right: -6, width: 22, height: 22, borderRadius: 11, backgroundColor: '#48484a', alignItems: 'center', justifyContent: 'center' },
  sheetTitle: { fontSize: 18, paddingHorizontal: 4 },
  choices: { flexDirection: 'row', gap: 10 },
  choice: { flex: 1, alignItems: 'center', gap: 10, paddingVertical: 18, borderRadius: 24, backgroundColor: colors.theirs },
  choiceIcon: { width: 54, height: 54, borderRadius: 27, alignItems: 'center', justifyContent: 'center' },
  choiceLabel: { fontSize: 15 },
  group: { borderRadius: 24, backgroundColor: colors.theirs, overflow: 'hidden' },
  groupTitle: { color: colors.muted, fontSize: 13.5, paddingHorizontal: 16, paddingTop: 14 },
  chips: { gap: 8, paddingHorizontal: 14, paddingVertical: 12 },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingLeft: 7, paddingRight: 14, height: 42, borderRadius: 21, borderWidth: 1, borderColor: colors.line },
  chipName: { fontSize: 14.5 },
  divider: { height: StyleSheet.hairlineWidth, backgroundColor: colors.line, marginHorizontal: 16 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 14, padding: 14 },
  rowIcon: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: colors.line },
  rowWords: { flex: 1, gap: 2 },
  rowNote: { color: colors.muted, fontSize: 13.5 },
}))
