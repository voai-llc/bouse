// The website's code box and "Writing" card, and the full-screen view of either.
import * as Clipboard from 'expo-clipboard'
import { useMemo, useRef, useState, type ReactNode } from 'react'
import { Modal, ScrollView, StyleSheet, Text, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { shareText } from '../files'
import { describeLanguage, highlight } from '../highlight'
import { colors, fonts, themed } from '../theme'
import { Icon, IconButton, T } from './ui'
import { Springy } from './motion'

export function useCopy() {
  const [copied, setCopied] = useState(false)
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  const copy = (text: string) => {
    Clipboard.setStringAsync(text).then(() => {
      setCopied(true)
      clearTimeout(timer.current)
      timer.current = setTimeout(() => setCopied(false), 1800)
    }).catch(() => {})
  }
  return { copied, copy }
}

export function CodeText({ code, language }: { code: string; language: string }) {
  const pieces = useMemo(() => highlight(code, language), [code, language])
  return <Text selectable style={styles.code}>
    {pieces.map((piece, index) => (piece.color ? <Text key={index} style={{ color: piece.color, fontStyle: piece.italic ? 'italic' : 'normal' }}>{piece.text}</Text> : piece.text))}
  </Text>
}

/** A page over the chat, for reading something large. */
export function FullView({ visible, title, onClose, actions, children }: { visible: boolean; title: string; onClose: () => void; actions?: ReactNode; children: ReactNode }) {
  const insets = useSafeAreaInsets()
  return <Modal visible={visible} animationType="slide" onRequestClose={onClose} statusBarTranslucent navigationBarTranslucent>
    <View style={[styles.full, { paddingTop: insets.top + 6, paddingBottom: insets.bottom }]}>
      <View style={styles.fullBar}>
        <IconButton name="close" label="Close" onPress={onClose} />
        <T weight="bold" numberOfLines={1} style={styles.fullTitle}>{title}</T>
        {actions}
      </View>
      {children}
    </View>
  </Modal>
}

const save = (code: string, extension: string) => { shareText(`code.${extension}`, code).catch(() => {}) }

export function CodeBox({ code, language }: { code: string; language: string }) {
  const { title, extension } = describeLanguage(language)
  const { copied, copy } = useCopy()
  const [open, setOpen] = useState(false)
  const actions = <>
    <IconButton name="download" label="Download code" size={19} onPress={() => save(code, extension)} />
    <IconButton name={copied ? 'check' : 'copy'} label="Copy code" size={19} onPress={() => copy(code)} />
  </>
  return <View style={styles.box}>
    <View style={styles.bar}>
      <Icon name="code" size={18} />
      <T weight="bold" numberOfLines={1} style={styles.title}>{title}</T>
      {actions}
      <Springy accessibilityRole="button" accessibilityLabel="Open code" onPress={() => setOpen(true)} style={styles.open}>
        <Icon name="panel" size={17} />
        <T weight="medium" style={styles.openText}>Open</T>
      </Springy>
    </View>
    {/* Long code is cut off here; Open shows all of it. */}
    <ScrollView horizontal contentContainerStyle={styles.scroll} style={styles.preview}>
      <CodeText code={code.split('\n').slice(0, 18).join('\n')} language={language} />
    </ScrollView>
    <FullView visible={open} title={title} onClose={() => setOpen(false)} actions={actions}>
      <ScrollView contentContainerStyle={styles.fullScroll}>
        <ScrollView horizontal contentContainerStyle={styles.scroll}><CodeText code={code} language={language} /></ScrollView>
      </ScrollView>
    </FullView>
  </View>
}

/** Text the assistant sets apart, ready to use: a prompt, a message, a caption. */
export function WritingCard({ text, children }: { text: string; children: ReactNode }) {
  const { copied, copy } = useCopy()
  const [open, setOpen] = useState(false)
  const button = <IconButton name={copied ? 'check' : 'copy'} label="Copy text" size={19} onPress={() => copy(text)} />
  return <View style={styles.writing}>
    <View style={styles.writingBar}>
      <T style={styles.writingTitle}>Writing</T>
      {button}
      <IconButton name="expand" label="Open larger" size={19} onPress={() => setOpen(true)} />
    </View>
    <View style={styles.writingBody}>{children}</View>
    <FullView visible={open} title="Writing" onClose={() => setOpen(false)} actions={button}>
      <ScrollView contentContainerStyle={styles.large}>{children}</ScrollView>
    </FullView>
  </View>
}

const styles = themed(() => StyleSheet.create({
  box: { borderRadius: 24, borderWidth: 1, borderColor: colors.codeLine, backgroundColor: colors.codeBox, overflow: 'hidden' },
  bar: { flexDirection: 'row', alignItems: 'center', paddingLeft: 18, paddingRight: 12, paddingTop: 10 },
  title: { flex: 1, fontSize: 15.5, marginLeft: 10 },
  open: { flexDirection: 'row', alignItems: 'center', gap: 7, height: 36, paddingLeft: 12, paddingRight: 14, marginLeft: 4, borderRadius: 18, borderWidth: 1, borderColor: colors.cardLineStrong },
  openText: { fontSize: 15 },
  preview: { flexGrow: 0 },
  scroll: { paddingHorizontal: 20, paddingTop: 14, paddingBottom: 20 },
  code: { color: colors.codeText, fontFamily: fonts.mono, fontSize: 14.5, lineHeight: 24, textAlign: 'left', writingDirection: 'ltr' },
  writing: { borderRadius: 28, borderWidth: 1, borderColor: colors.writingLine, backgroundColor: colors.writing },
  writingBar: { flexDirection: 'row', alignItems: 'center', paddingLeft: 20, paddingRight: 10, paddingTop: 8 },
  writingTitle: { flex: 1, color: colors.writingTitle, fontSize: 15 },
  writingBody: { paddingHorizontal: 20, paddingTop: 2, paddingBottom: 18, gap: 10 },
  full: { flex: 1, backgroundColor: colors.background },
  fullBar: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 8, paddingBottom: 8, borderBottomWidth: 1, borderBottomColor: colors.lineSoft },
  fullTitle: { flex: 1, marginHorizontal: 8, fontSize: 19, fontFamily: fonts.heading },
  fullScroll: { paddingBottom: 24 },
  large: { padding: 22, gap: 12 },
}))
