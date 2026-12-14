// The message box: + for photos, files and apps, the words, and the mic or send.
import { useEffect, useRef, useState } from 'react'
import { Image, Keyboard, Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native'
import { COMPOSIO_NAME, mentionOf, useApps } from '../apps'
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

const CHOICES: [Source, IconName, string][] = [['photos', 'photo', 'Photos'], ['camera', 'camera', 'Camera'], ['files', 'file', 'Files']]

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
        <Springy accessibilityRole="button" accessibilityLabel="Add photos, files or an app" onPress={() => { Keyboard.dismiss(); setMenu(true) }} style={styles.round}>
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
      <View style={styles.choices}>
        {CHOICES.map(([source, icon, label]) => <Springy key={source} accessibilityRole="button" accessibilityLabel={label} onPress={() => choose(source)} style={styles.choice}>
          <View style={styles.choiceIcon}><Icon name={icon} size={24} /></View>
          <T style={styles.choiceLabel}>{label}</T>
        </Springy>)}
      </View>
      <T weight="bold" style={styles.sheetTitle}>Use an app</T>
      {apps.composio ? <Springy accessibilityRole="button" accessibilityLabel="Use your Composio apps" onPress={() => useApp(COMPOSIO_NAME)} style={styles.app}>
        <AppLogo slug="composio" name={COMPOSIO_NAME} size={46} />
        <T numberOfLines={1} style={styles.appName}>{COMPOSIO_NAME}</T>
      </Springy> : <T style={styles.none}>Sign in to Composio in Apps to use your apps.</T>}
      <Springy accessibilityRole="button" onPress={() => { setMenu(false); onApps() }} style={styles.more}>
        <Icon name="plug" size={20} />
        <T weight="medium">Connect more apps</T>
      </Springy>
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
  choices: { flexDirection: 'row', gap: 10 },
  choice: { flex: 1, alignItems: 'center', gap: 8, paddingVertical: 14, borderRadius: 20, backgroundColor: colors.theirs },
  choiceIcon: { width: 44, height: 44, borderRadius: 22, backgroundColor: '#2c2c2e', alignItems: 'center', justifyContent: 'center' },
  choiceLabel: { fontSize: 14.5 },
  sheetTitle: { marginTop: 8, fontSize: 15, color: colors.muted },
  app: { width: 72, alignItems: 'center', gap: 6 },
  appName: { fontSize: 12.5, color: colors.muted },
  none: { color: colors.muted, fontSize: 14.5 },
  more: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 14, borderRadius: 20, backgroundColor: colors.theirs },
}))
