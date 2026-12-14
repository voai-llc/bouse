// One message as a chat bubble: the person's in blue on the right, Bouse's in
// grey on the left, with files, pictures, sources and connect cards below.
import { memo, useEffect, useRef, useState, type ComponentRef } from 'react'
import { ActivityIndicator, Animated, Easing, Image, Linking, Pressable, StyleSheet, View } from 'react-native'
import { authHeaders, fileUrl, type Attachment, type Message } from '../api'
import { CATALOG, isConnectLink } from '../apps'
import { isRtl, safeLink } from '../content'
import { shareCloudFile, shareLocalFile } from '../files'
import { openPage } from './PageViewer'
import { splitSuggestions } from '../suggestions'
import { colors, themed } from '../theme'
import type { Status } from '../useChat'
import { Answer } from './Answer'
import { ConnectCard } from './ConnectCard'
import { Appear, reducedMotion, Shimmer } from './motion'
import { Icon, IconButton, T } from './ui'

const SITE = 'https://www.voai.im'
const NOTES: Record<string, string> = { stopped: 'Stopped.', error: 'The answer was cut off.', truncated: 'The answer reached the length limit.' }
const open = (url?: string) => { const link = safeLink(url); if (link) Linking.openURL(link).catch(() => {}) }
const ALL_APPS = CATALOG.flatMap((group) => group.apps)

/** The app sign-in links in an answer, with the app each one is for when it can be told. */
export function connectLinks(content: string) {
  const found = new Map<string, { href: string; slug: string; name: string }>()
  const named = /\[([^\]]{1,80})\]\((https:\/\/[^\s)]+)\)/g
  for (const [, text, href] of content.matchAll(named)) {
    if (!isConnectLink(href) || found.has(href)) continue
    const app = ALL_APPS.find((item) => text.toLowerCase().includes(item.name.toLowerCase()))
    found.set(href, { href, slug: app?.slug || '', name: app?.name || text.replace(/^(connect|sign in to|link)\s+/i, '') })
  }
  for (const [href] of content.matchAll(/https:\/\/[^\s)<>"\]]+/g)) {
    if (isConnectLink(href) && !found.has(href)) found.set(href, { href, slug: '', name: 'Connect your app' })
  }
  return [...found.values()].slice(0, 4)
}

function Dots() {
  const value = useRef(new Animated.Value(0)).current
  useEffect(() => {
    if (reducedMotion()) return
    const loop = Animated.loop(Animated.timing(value, { toValue: 1, duration: 1100, easing: Easing.linear, useNativeDriver: true }))
    loop.start()
    return () => loop.stop()
  }, [])
  return <View style={styles.dots}>{[0, 1, 2].map((index) => {
    const start = index / 4
    const opacity = value.interpolate({ inputRange: [0, start, start + 0.2, start + 0.4, 1], outputRange: [0.3, 0.3, 1, 0.3, 0.3] })
    return <Animated.View key={index} style={[styles.dot, { opacity }]} />
  })}</View>
}

function Writing({ status, thought }: { status: Status | null; thought: string }) {
  const label = status?.text || thought
  return <Appear offset={6} style={[styles.theirs, styles.writing]}>
    <Dots />
    {label ? <View style={styles.writingText} accessibilityLiveRegion="polite"><Shimmer key={label} text={label} numberOfLines={2} style={styles.status} /></View> : null}
  </Appear>
}

function FileCard({ name, note, onPress, busy, icon = 'share' }: { name: string; note: string; onPress: () => void; busy?: boolean; icon?: 'share' | 'open' }) {
  return <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => [styles.file, pressed && styles.pressed]}>
    <View style={styles.fileIcon}><Icon name="file" size={20} color={colors.mine} /></View>
    <View style={styles.fileText}>
      <T weight="medium" numberOfLines={1}>{name}</T>
      <T style={styles.faint} numberOfLines={1}>{note}</T>
    </View>
    {busy ? <ActivityIndicator color={colors.text} /> : <Icon name={icon} size={18} color={colors.muted} />}
  </Pressable>
}

function Made({ file, chatId, onProblem }: { file: Attachment; chatId: string | null; onProblem: (message: string) => void }) {
  const [saving, setSaving] = useState(false)
  const [failed, setFailed] = useState(false)
  const share = () => {
    if (saving) return
    setSaving(true)
    shareCloudFile(file.name).catch((failure) => onProblem(failure.message)).finally(() => setSaving(false))
  }
  const onWeb = () => open(`${SITE}/ai${chatId ? `/${chatId}` : ''}`)
  if (file.kind === 'generated') return <Pressable accessibilityRole="imagebutton" accessibilityLabel="Picture. Save or share it" onPress={share}
    style={[styles.picture, { aspectRatio: (file.width || 1) / (file.height || 1) }]}>
    {failed ? <T style={styles.faint}>This picture could not be loaded.</T>
      : <Image source={{ uri: fileUrl(file.name), headers: authHeaders() }} style={StyleSheet.absoluteFill} resizeMode="cover" onError={() => setFailed(true)} />}
    {saving ? <View style={styles.pictureBusy}><ActivityIndicator color="#ffffff" /></View> : null}
  </Pressable>
  if (file.kind === 'created') return <FileCard name={file.name} note="Saved to your files" busy={saving} onPress={share} />
  if (file.kind === 'creating') return <FileCard name={file.name || 'Making your file...'} note="Being made" busy onPress={() => {}} />
  if (file.kind === 'generating') return <View style={[styles.picture, styles.making, { aspectRatio: (file.width || 1) / (file.height || 1) }]}><ActivityIndicator color={colors.muted} /><T style={styles.faint}>Making your picture...</T></View>
  // Made on the phone, in own-key mode.
  if (file.kind === 'local') return <FileCard name={file.name} note="On this phone" onPress={() => shareLocalFile(file.url || file.uri, file.name).catch((failure) => onProblem(failure.message))} />
  if (file.kind === 'page') return <FileCard icon="open" name={file.title || 'Page'} note={file.chart ? 'Chart' : 'Page'} onPress={() => openPage(file.uri, file.title || 'Page')} />
  if (file.kind === 'sandbox' || file.kind === 'chart' || file.kind === 'mail_draft') return <FileCard icon="open" name={file.title || file.subject || (file.kind === 'chart' ? 'Chart' : file.kind === 'mail_draft' ? 'Email draft' : 'Page')} note="Open it on voai.im" onPress={onWeb} />
  return null
}

export type Layout = { x: number; y: number; width: number; height: number }
export type Actions = { onRetry?: () => void; onProblem: (message: string) => void; onSuggest?: (text: string) => void; onHold?: (message: Message, layout: Layout) => void }

/** The emoji on a bubble: the person's, and on their own messages Bouse's too. */
function Reactions({ message, mine }: { message: Message; mine: boolean }) {
  const shown = [mine ? message.assistantReaction : null, message.reaction].filter(Boolean) as string[]
  if (!shown.length) return null
  return <Appear offset={4} style={[styles.badge, mine ? styles.badgeMine : styles.badgeTheirs]}>
    <T style={styles.badgeText} accessibilityLabel={`Reactions: ${shown.join(' ')}`}>{[...new Set(shown)].join(' ')}</T>
  </Appear>
}

/** The bubble itself, which can be held for reactions, copying, sharing and reporting. */
function Holdable({ message, onHold, style, children }: { message: Message; onHold?: Actions['onHold']; style: any; children: React.ReactNode }) {
  const box = useRef<ComponentRef<typeof Pressable>>(null)
  const hold = () => box.current?.measureInWindow((x: number, y: number, width: number, height: number) => onHold?.(message, { x, y, width, height }))
  return <Pressable ref={box} accessibilityHint={onHold ? 'Hold for reactions, copy, share and report' : undefined} delayLongPress={320}
    onLongPress={onHold ? hold : undefined} style={style}>
    {children}
  </Pressable>
}

/** Just the bubble, as it looks in the chat, for the hold menu. */
export function BubbleFace({ message }: { message: Message }) {
  if (message.role === 'user') return <View style={styles.mine}><T style={[styles.mineText, isRtl(message.content) && styles.rtl]}>{message.content}</T></View>
  return <View style={styles.theirs}><Answer content={message.content} /></View>
}

export const Bubble = memo(function Bubble({ message, chatId, status, thought, onRetry, onProblem, onSuggest, onHold }: Actions & { message: Message; chatId: string | null; status: Status | null; thought: string }) {
  if (message.role === 'user') {
    return <View style={styles.mineRow}>
      {message.attachments?.length ? <View style={styles.sent}>
        {message.attachments.map((file, index) => file.kind === 'image' && /^(data:image\/|file:|content:)/.test(file.url || '')
          ? <Image key={index} source={{ uri: file.url }} style={styles.sentPicture} accessibilityLabel={file.name} />
          : <View key={index} style={styles.sentFile}><Icon name="file" size={16} color={colors.onMine} /><T numberOfLines={1} style={styles.sentName}>{file.name}</T></View>)}
      </View> : null}
      {message.content ? <View style={(message.reaction || message.assistantReaction) && styles.withBadge}>
        <Holdable message={message} onHold={onHold} style={[styles.mine, message.status === 'sending' && styles.sending]}>
          <T style={[styles.mineText, isRtl(message.content) && styles.rtl]}>{message.content}</T>
        </Holdable>
        <Reactions message={message} mine />
      </View> : null}
    </View>
  }

  const writing = message.status === 'writing'
  // Suggested replies are buttons, never text; only the latest answer offers them.
  const { text, suggestions } = splitSuggestions(message.content || '', writing)
  const made = (message.attachments || []).filter((file) => file.kind !== 'photos')
  const links = writing ? [] : connectLinks(text)
  const sources = (message.sources || []).filter((source) => safeLink(source.url))
  return <View style={styles.theirsRow}>
    {text.trim() ? <View style={[styles.bubbleBox, message.reaction ? styles.withBadge : null]}>
      <Holdable message={{ ...message, content: text }} onHold={writing ? undefined : onHold} style={styles.theirs}>
        <Answer content={text} />
      </Holdable>
      <Reactions message={message} mine={false} />
    </View> : null}
    {writing && (!text.trim() || status) ? <Writing status={status} thought={thought} /> : null}
    {links.map((link) => <Appear key={link.href}><ConnectCard compact slug={link.slug} name={link.name} href={link.href} /></Appear>)}
    {made.map((file, index) => <Appear key={`${index}-${file.kind}`} style={styles.madeRow}><Made file={file} chatId={chatId} onProblem={onProblem} /></Appear>)}
    {sources.length ? <View style={styles.sources}>
      {sources.slice(0, 6).map((source) => <Pressable key={source.url} accessibilityRole="link" style={styles.source} onPress={() => open(source.url)}>
        <T numberOfLines={1} style={styles.sourceText}>{source.title || source.url}</T>
      </Pressable>)}
    </View> : null}
    {message.status && NOTES[message.status] ? <T style={styles.faint}>{NOTES[message.status]}</T> : null}
    {!writing && onSuggest && suggestions.length ? <View style={styles.suggestions}>
      {suggestions.map((item) => <Pressable key={item} accessibilityRole="button" accessibilityHint="Sends this message" onPress={() => onSuggest(item)}
        style={({ pressed }) => [styles.suggestion, pressed && styles.pressed]}>
        <T style={styles.suggestionText}>{item}</T>
      </Pressable>)}
    </View> : null}
    {!writing && onRetry ? <IconButton name="retry" label="Write it again" size={17} color={colors.muted} onPress={onRetry} style={styles.retry} /> : null}
  </View>
})

const styles = themed(() => StyleSheet.create({
  mineRow: { alignItems: 'flex-end', gap: 6, paddingLeft: 48 },
  mine: { backgroundColor: colors.mine, borderRadius: 26, paddingHorizontal: 18, paddingVertical: 12 },
  mineText: { color: colors.onMine, fontSize: 17, lineHeight: 24 },
  rtl: { writingDirection: 'rtl', textAlign: 'right' },
  sent: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'flex-end', gap: 6 },
  sentPicture: { width: 120, height: 120, borderRadius: 18, backgroundColor: colors.surface },
  sentFile: { flexDirection: 'row', alignItems: 'center', gap: 8, maxWidth: '100%', paddingHorizontal: 14, paddingVertical: 10, borderRadius: 18, backgroundColor: colors.mine },
  sentName: { fontSize: 13.5, color: colors.onMine, flexShrink: 1 },
  theirsRow: { alignItems: 'flex-start', gap: 8, paddingRight: 36 },
  theirs: { backgroundColor: colors.theirs, borderRadius: 26, paddingHorizontal: 18, paddingVertical: 12, maxWidth: '100%' },
  writing: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 48 },
  writingText: { flexShrink: 1 },
  status: { fontSize: 15 },
  dots: { flexDirection: 'row', gap: 5 },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.text },
  madeRow: { width: '100%' },
  file: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, borderRadius: 22, backgroundColor: colors.theirs, maxWidth: 340 },
  fileIcon: { width: 40, height: 40, borderRadius: 12, backgroundColor: '#ffffff', alignItems: 'center', justifyContent: 'center' },
  fileText: { flex: 1 },
  pressed: { opacity: 0.6 },
  picture: { width: '100%', maxWidth: 340, borderRadius: 22, overflow: 'hidden', backgroundColor: colors.theirs, alignItems: 'center', justifyContent: 'center' },
  pictureBusy: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(0,0,0,0.4)', alignItems: 'center', justifyContent: 'center' },
  making: { gap: 10 },
  faint: { color: colors.muted, fontSize: 13.5 },
  sources: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  source: { maxWidth: 260, paddingHorizontal: 12, paddingVertical: 7, borderRadius: 16, backgroundColor: colors.theirs },
  sourceText: { fontSize: 13.5, color: colors.muted },
  retry: { marginLeft: 4, marginTop: -4 },
  bubbleBox: { maxWidth: '100%' },
  withBadge: { marginBottom: 14 },
  sending: { opacity: 0.6 },
  badge: { position: 'absolute', bottom: -16, paddingHorizontal: 7, paddingVertical: 2, borderRadius: 14, backgroundColor: '#2a2a2d', borderWidth: 2, borderColor: colors.background },
  badgeMine: { left: -6 },
  badgeTheirs: { right: -6 },
  badgeText: { fontSize: 15, lineHeight: 20 },
  suggestions: { gap: 8, alignItems: 'flex-start', marginTop: 2 },
  suggestion: { borderRadius: 22, borderWidth: 1, borderColor: '#3a3a3e', paddingHorizontal: 16, paddingVertical: 10, maxWidth: '100%' },
  suggestionText: { fontSize: 15.5, color: colors.text },
}))
