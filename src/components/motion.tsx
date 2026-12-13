// The app's movement: things fading up into place, the light that wipes across
// the thinking words, and panels that follow a finger. With reduced motion,
// things simply appear.
import { useEffect, useRef, type ReactNode } from 'react'
import { AccessibilityInfo, Animated, Easing, Pressable, StyleSheet, Text, type StyleProp, type TextStyle, type ViewStyle } from 'react-native'
import { isRtl } from '../content'
import { colors, currentScheme, fonts, themed } from '../theme'
import { useClock } from './useClock'

let reduced = false
AccessibilityInfo.isReduceMotionEnabled().then((value) => { reduced = value }).catch(() => {})
AccessibilityInfo.addEventListener('reduceMotionChanged', (value) => { reduced = value })

const EASE = Easing.bezier(0.2, 0.75, 0.25, 1)
export const reducedMotion = () => reduced

/** Fades up into place when it first appears. `animate={false}` skips it. */
export function Appear({ children, delay = 0, offset = 14, animate = true, style }: { children: ReactNode; delay?: number; offset?: number; animate?: boolean; style?: StyleProp<ViewStyle> }) {
  const value = useRef(new Animated.Value(animate && !reduced ? 0 : 1)).current
  useEffect(() => {
    const motion = Animated.timing(value, { toValue: 1, duration: 360, delay, easing: EASE, useNativeDriver: true })
    motion.start()
    return () => motion.stop()
  }, [])
  return <Animated.View style={[style, { opacity: value, transform: [{ translateY: value.interpolate({ inputRange: [0, 1], outputRange: [offset, 0] }) }] }]}>{children}</Animated.View>
}

/**
 * A menu that grows out of the button it belongs to: it starts small at that corner and
 * widens and lengthens to its full size. `from` is the corner it grows from.
 */
export function Grow({ children, from, style }: { children: ReactNode; from: 'top right' | 'bottom left'; style?: StyleProp<ViewStyle> }) {
  const value = useRef(new Animated.Value(reduced ? 1 : 0)).current
  useEffect(() => {
    if (reduced) return
    const motion = Animated.spring(value, { toValue: 1, damping: 17, stiffness: 190, mass: 0.9, useNativeDriver: true })
    motion.start()
    return () => motion.stop()
  }, [])
  const grow = value.interpolate({ inputRange: [0, 1], outputRange: [0.15, 1] })
  return <Animated.View style={[style, { transformOrigin: from, opacity: value.interpolate({ inputRange: [0, 0.4, 1], outputRange: [0, 1, 1] }), transform: [{ scaleX: grow }, { scaleY: grow }] }]}>{children}</Animated.View>
}

/** Gives a little under the finger. */
export function Springy({ children, style, onPress, disabled, ...props }: Omit<React.ComponentProps<typeof Pressable>, 'style' | 'children'> & { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const scale = useRef(new Animated.Value(1)).current
  const to = (value: number) => { if (!reduced) Animated.spring(scale, { toValue: value, speed: 40, bounciness: value === 1 ? 8 : 0, useNativeDriver: true }).start() }
  return <Pressable {...props} disabled={disabled} onPress={onPress} onPressIn={() => to(0.93)} onPressOut={() => to(1)}>
    {({ pressed }) => <Animated.View style={[style, { transform: [{ scale }] }, pressed && { opacity: 0.8 }, disabled && { opacity: 0.55 }]}>{children}</Animated.View>}
  </Pressable>
}

// A soft highlight sweeps across the words, as on the website. Letters are lit
// one by one; Arabic is lit word by word so its letters stay joined.
export function Shimmer({ text, style, numberOfLines }: { text: string; style?: StyleProp<TextStyle>; numberOfLines?: number }) {
  const { now, still } = useClock(30)
  const rtl = isRtl(text)
  const parts = rtl ? text.split(/(\s+)/) : Array.from(text)
  const band = Math.max(5, parts.length * 0.28)
  const centre = ((now % 1700) / 1700) * (parts.length + band * 2) - band
  return <Text numberOfLines={numberOfLines} accessibilityLabel={text} style={[styles.shimmer, rtl && styles.rtl, style]}>
    {still ? text : parts.map((part, index) => {
      const near = Math.max(0, 1 - Math.abs(index - centre) / band)
      // From grey to the strongest ink of the look.
      const [from, to] = currentScheme() === 'dark' ? [119, 255] : [150, 12]
      const level = Math.round(from + (to - from) * near * near * (3 - 2 * near))
      return <Text key={index} style={{ color: `rgb(${level},${level},${level})` }}>{part}</Text>
    })}
  </Text>
}

const styles = themed(() => StyleSheet.create({
  shimmer: { color: colors.muted, fontFamily: fonts.medium, fontSize: 16.5 },
  rtl: { writingDirection: 'rtl', textAlign: 'right' },
}))
