// Holding a message: the chat blurs behind it, the message stays sharp where it was, five
// reactions float above it in a pill, and Copy, Share and Report sit below it.
import { ownMode } from '../own'
import * as Clipboard from 'expo-clipboard'
import { BlurView } from 'expo-blur'
import { useEffect, useRef, useState, type ComponentRef, type RefObject } from 'react'
import { Animated, Easing, Pressable, ScrollView, Share, StyleSheet, useWindowDimensions, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import type { Message } from '../api'
import { plainText } from '../content'
import { tap } from '../haptics'
import { colors, themed } from '../theme'
import { BubbleFace, type Layout } from './Bubble'
import { reducedMotion } from './motion'
import { Icon, T, type IconName } from './ui'

export const REACTIONS = ['❤️', '👍', '😂', '😮', '😢']
const PILL = 56
const GAP = 10
const ROW = 50

export type Held = { message: Message; layout: Layout }

type Props = {
  held: Held | null
  blurTarget: RefObject<ComponentRef<typeof View> | null>
  onClose: () => void
  onReact: (message: Message, reaction: string | null) => void
  onReport: (message: Message) => Promise<void>
}

export function HoldMenu({ held, blurTarget, onClose, onReact, onReport }: Props) {
  const insets = useSafeAreaInsets()
  const { width: screenWidth, height: screenHeight } = useWindowDimensions()
  const shown = useRef(new Animated.Value(0)).current
  const [note, setNote] = useState('')
  useEffect(() => {
    setNote('')
    if (!held) return
    tap('start')
    shown.setValue(0)
    Animated.timing(shown, { toValue: 1, duration: reducedMotion() ? 0 : 200, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start()
  }, [held])
  if (!held) return null

  const { message, layout } = held
  const mine = message.role === 'user'
  const text = mine ? message.content : plainText(message.content)
  // Only a message the server has kept can carry a reaction.
  const canReact = Boolean(message.id) && !message.id.startsWith('local-') && !message.id.includes(':') && !message.id.startsWith('seen-')
  const actions: [IconName, string, () => void][] = [
    ['copy', 'Copy', () => { Clipboard.setStringAsync(text).catch(() => {}); finish('Copied') }],
    ['share', 'Share', () => { onClose(); Share.share({ message: text }).catch(() => {}) }],
    // With an own key there is no one to report to.
    ...(!mine && canReact && !ownMode() ? [['flag', 'Report', () => { onReport(message).then(() => finish('Reported. Thank you.')).catch(() => finish('That could not be reported.')) }] as [IconName, string, () => void]] : []),
  ]
  function finish(words: string) {
    setNote(words)
    setTimeout(onClose, 800)
  }

  // The message stays where it was, unless the pill or the menu would leave the screen.
  const faceHeight = Math.min(layout.height, screenHeight * 0.5)
  const total = (canReact ? PILL + GAP : 0) + faceHeight + GAP + actions.length * ROW
  const highest = insets.top + 12
  const lowest = screenHeight - insets.bottom - 12 - total
  const top = Math.max(highest, Math.min(lowest, layout.y - (canReact ? PILL + GAP : 0)))
  const side = mine ? { right: Math.max(8, screenWidth - layout.x - layout.width) } : { left: Math.max(8, layout.x) }
  const scale = shown.interpolate({ inputRange: [0, 1], outputRange: [0.94, 1] })

  return <View style={styles.cover}>
    <Animated.View style={[styles.cover, { opacity: shown }]}>
      <BlurView blurTarget={blurTarget} blurMethod="dimezisBlurViewSdk31Plus" intensity={70} tint="dark" style={styles.cover} />
      <View style={[styles.cover, styles.dim]} />
    </Animated.View>
    <Pressable accessibilityRole="button" accessibilityLabel="Close" onPress={onClose} style={styles.cover} />
    <Animated.View pointerEvents="box-none" style={[styles.group, side, { top, width: Math.min(layout.width, screenWidth - 16), opacity: shown, transform: [{ scale }] }, mine ? styles.alignEnd : styles.alignStart]}>
      {canReact ? <View style={styles.pill}>
        {REACTIONS.map((emoji) => {
          const on = message.reaction === emoji
          return <Pressable key={emoji} accessibilityRole="button" accessibilityLabel={on ? `Take away ${emoji}` : `React with ${emoji}`}
            onPress={() => { onReact(message, on ? null : emoji); onClose() }} style={({ pressed }) => [styles.emoji, on && styles.emojiOn, pressed && styles.pressed]}>
            <T style={styles.emojiText}>{emoji}</T>
          </Pressable>
        })}
      </View> : null}
      <View style={[styles.face, { maxHeight: faceHeight }]} pointerEvents="none">
        <ScrollView scrollEnabled={false}><BubbleFace message={message} /></ScrollView>
      </View>
      <View style={styles.menu}>
        {note ? <View style={styles.row}><Icon name="check" size={20} /><T weight="medium" style={styles.rowText}>{note}</T></View>
          : actions.map(([icon, label, act], index) => <Pressable key={label} accessibilityRole="button" onPress={act}
            style={({ pressed }) => [styles.row, index > 0 && styles.rule, pressed && styles.pressedRow]}>
            <T weight="medium" style={[styles.rowText, label === 'Report' && styles.danger]}>{label}</T>
            <Icon name={icon} size={20} color={label === 'Report' ? colors.danger : colors.text} />
          </Pressable>)}
      </View>
    </Animated.View>
  </View>
}

const styles = themed(() => StyleSheet.create({
  cover: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 },
  dim: { backgroundColor: 'rgba(0,0,0,0.38)' },
  group: { position: 'absolute', gap: GAP },
  alignEnd: { alignItems: 'flex-end' },
  alignStart: { alignItems: 'flex-start' },
  pill: { flexDirection: 'row', gap: 2, padding: 5, height: PILL, borderRadius: PILL / 2, backgroundColor: 'rgba(38,38,41,0.98)', borderWidth: StyleSheet.hairlineWidth, borderColor: 'rgba(255,255,255,0.1)' },
  emoji: { width: 46, height: 46, borderRadius: 23, alignItems: 'center', justifyContent: 'center' },
  emojiOn: { backgroundColor: 'rgba(255,255,255,0.16)' },
  emojiText: { fontSize: 27, lineHeight: 34 },
  pressed: { transform: [{ scale: 1.2 }] },
  face: { overflow: 'hidden', maxWidth: '100%' },
  menu: { width: 230, borderRadius: 20, overflow: 'hidden', backgroundColor: 'rgba(38,38,41,0.98)', borderWidth: StyleSheet.hairlineWidth, borderColor: 'rgba(255,255,255,0.1)' },
  row: { height: ROW, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, paddingHorizontal: 18 },
  rule: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: 'rgba(255,255,255,0.1)' },
  pressedRow: { backgroundColor: 'rgba(255,255,255,0.08)' },
  rowText: { fontSize: 16.5 },
  danger: { color: colors.danger },
}))
