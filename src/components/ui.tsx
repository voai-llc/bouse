// Small shared pieces: text, icons, buttons and a bottom sheet.
import type { ReactNode } from 'react'
import { ActivityIndicator, Modal, Pressable, StyleSheet, Text, View, type StyleProp, type TextProps, type ViewStyle } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import Svg, { Path } from 'react-native-svg'
import { colors, fonts, themed } from '../theme'
import { Appear, Springy } from './motion'

export function T({ weight = 'regular', style, ...props }: TextProps & { weight?: 'regular' | 'medium' | 'bold' }) {
  return <Text {...props} style={[{ color: colors.text, fontFamily: fonts[weight], fontSize: 16 }, style]} />
}

const ICONS = {
  menu: 'M3.5 8.5h17M3.5 15.5h11',
  downArrow: 'M12 5v14M6 13l6 6 6-6',
  library: 'M4 5.5h5v13H4zM11 5.5h4v13h-4zM17 6.2l3.4.9-3 12-3.4-.9',
  wave: 'M5 10v4M9 7v10M13 4v16M17 8v8M21 11v2',
  speaker: 'M4 10v4h3l5 4V6L7 10zM16 9a4 4 0 010 6M18.5 6.5a8 8 0 010 11',
  speakerOff: 'M4 10v4h3l5 4V6L7 10zM16 9.5l5 5M21 9.5l-5 5',
  micOff: 'M12 3.5a3 3 0 00-3 3V12a3 3 0 006 0V6.5a3 3 0 00-3-3zM5.5 11.5a6.5 6.5 0 0013 0M12 18v3M4 4l16 16',
  hangup: 'M3 14.5c5-4.5 13-4.5 18 0l-1.8 2.7-3.2-1.4v-2.6c-2.4-.9-4.4-.9-6.8 0v2.6l-3.2 1.4z',
  mic: 'M12 3.5a3 3 0 00-3 3V12a3 3 0 006 0V6.5a3 3 0 00-3-3zM5.5 11.5a6.5 6.5 0 0013 0M12 18v3',
  compose: 'M11 4H7a3 3 0 00-3 3v10a3 3 0 003 3h10a3 3 0 003-3v-4M17.6 3.6a2 2 0 012.8 2.8L12.5 14.3 9 15l.7-3.5z',
  dots: 'M12 5h.01M12 12h.01M12 19h.01',
  code: 'M8 8l-5 4 5 4M16 8l5 4-5 4M14 5l-4 14',
  download: 'M12 4v11M7 10.5l5 5 5-5M5 20h14',
  panel: 'M4 5h16v14H4zM14 5v14',
  expand: 'M14 5h5v5M19 5l-6 6M10 19H5v-5M5 19l6-6',
  trash: 'M4 7h16M9 7V4h6v3M6.5 7l1 13h9l1-13',
  edit: 'M17.6 3.6a2 2 0 012.8 2.8L8 18.8 4 20l1.2-4z',
  plus: 'M12 5v14M5 12h14',
  send: 'M12 19V5M6 11l6-6 6 6',
  stop: 'M8 8h8v8H8z',
  back: 'M15 5l-7 7 7 7',
  chevron: 'M9 5l7 7-7 7',
  usage: 'M5 20v-7M12 20V4M19 20v-10',
  settings: 'M4 8h9M17 8h3M4 16h3M11 16h9M15 5.5v5M9 13.5v5',
  search: 'M11 18a7 7 0 100-14 7 7 0 000 14zM16.5 16.5L20 20',
  copy: 'M9 9h10v11H9zM5 15V4h10',
  check: 'M5 12.5l4.5 4.5L19 7.5',
  up: 'M7 11v9H4v-9zM7 11l4-7c2 0 3 1.5 2.5 3.5L13 10h6a1.8 1.8 0 011.8 2.2l-1.5 6.3A2 2 0 0117.3 20H7',
  down: 'M7 13V4H4v9zM7 13l4 7c2 0 3-1.5 2.5-3.5L13 14h6a1.8 1.8 0 001.8-2.2l-1.5-6.3A2 2 0 0017.3 4H7',
  retry: 'M19 12a7 7 0 11-2.1-5M19 4v4h-4',
  file: 'M6 3h8l4 4v14H6zM14 3v4h4',
  share: 'M12 15V4M7.5 8.5L12 4l4.5 4.5M5 13v7h14v-7',
  open: 'M14 5h5v5M19 5l-8 8M17 14v5H5V7h5',
  more: 'M5 12h.01M12 12h.01M19 12h.01',
  attach: 'M20 11l-8.5 8.5a5 5 0 01-7-7L13 4a3.3 3.3 0 014.7 4.7L9 17.4a1.7 1.7 0 01-2.4-2.4L14 7.6',
  camera: 'M4 8h3l2-3h6l2 3h3v11H4zM12 16.5a3.5 3.5 0 100-7 3.5 3.5 0 000 7z',
  photo: 'M4 5h16v14H4zM4 16l5-5 4 4 2.5-2.5L20 17M15.5 9.5h.01',
  close: 'M6 6l12 12M18 6L6 18',
  // Bouse's tabs and menus.
  bubble: 'M12 4c4.7 0 8.5 3.1 8.5 7s-3.8 7-8.5 7c-1 0-2-.1-2.9-.4L5 19.5l1.1-3.4C4.5 14.8 3.5 13 3.5 11c0-3.9 3.8-7 8.5-7z',
  apps: 'M4.5 4.5h6v6h-6zM13.5 4.5h6v6h-6zM4.5 13.5h6v6h-6zM16.5 13.5a3 3 0 110 6 3 3 0 010-6z',
  folder: 'M3.5 6.5a2 2 0 012-2h4l2 2.5h7a2 2 0 012 2v8.5a2 2 0 01-2 2h-13a2 2 0 01-2-2z',
  plug: 'M9 3.5v4M15 3.5v4M6.5 7.5h11v3a5.5 5.5 0 01-11 0zM12 16v4.5',
  person: 'M12 12a4 4 0 100-8 4 4 0 000 8zM4.5 20.5c1-3.8 4-5.5 7.5-5.5s6.5 1.7 7.5 5.5',
  signout: 'M14 4.5h4.5v15H14M10 8l-4 4 4 4M6 12h10',
  bolt: 'M13 3L5 13.5h6L10 21l8-10.5h-6z',
  flag: 'M5.5 21V4M5.5 4.5h11.5l-2.5 4 2.5 4H5.5',
  // The cursor in a box: Agent.
  agent: 'M21 9.5V7.8C21 6.11984 21 5.27976 20.673 4.63803C20.3854 4.07354 19.9265 3.6146 19.362 3.32698C18.7202 3 17.8802 3 16.2 3H7.8C6.11984 3 5.27976 3 4.63803 3.32698C4.07354 3.6146 3.6146 4.07354 3.32698 4.63803C3 5.27976 3 6.11984 3 7.8V16.2C3 17.8802 3 18.7202 3.32698 19.362C3.6146 19.9265 4.07354 20.3854 4.63803 20.673C5.27976 21 6.11984 21 7.8 21H9.5M17.3862 17.7113L15.6879 20.8653C15.4103 21.3808 15.2715 21.6386 15.1023 21.7059C14.9555 21.7643 14.7896 21.7498 14.6551 21.6668C14.5001 21.5712 14.4081 21.2933 14.2241 20.7375L11.5004 12.5113C11.3392 12.0245 11.2586 11.7812 11.3166 11.6191C11.367 11.478 11.478 11.367 11.6191 11.3166C11.7812 11.2586 12.0245 11.3392 12.5113 11.5004L20.7374 14.2241C21.2933 14.4082 21.5712 14.5002 21.6668 14.6551C21.7498 14.7897 21.7642 14.9555 21.7058 15.1024C21.6386 15.2715 21.3808 15.4103 20.8652 15.6879L17.7113 17.3862C17.6328 17.4285 17.5935 17.4497 17.5591 17.4768C17.5286 17.501 17.501 17.5286 17.4768 17.5591C17.4497 17.5935 17.4285 17.6328 17.3862 17.7113Z',
} as const
export type IconName = keyof typeof ICONS

export function Icon({ name, size = 22, color = colors.text, filled }: { name: IconName; size?: number; color?: string; filled?: boolean }) {
  return <Svg width={size} height={size} viewBox="0 0 24 24">
    <Path d={ICONS[name]} fill={filled || name === 'stop' ? color : 'none'} stroke={color} strokeWidth={name === 'dots' ? 3.2 : name === 'more' ? 2.8 : name === 'menu' ? 2.1 : 1.8} strokeLinecap="round" strokeLinejoin="round" />
  </Svg>
}

export function IconButton({ name, label, onPress, color, size, style, filled, disabled }: { name: IconName; label: string; onPress: () => void; color?: string; size?: number; style?: StyleProp<ViewStyle>; filled?: boolean; disabled?: boolean }) {
  return <Springy accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ disabled }} disabled={disabled} hitSlop={6} onPress={onPress} style={[styles.iconButton, style]}>
    <Icon name={name} color={color} size={size} filled={filled} />
  </Springy>
}

export function Button({ label, onPress, busy, disabled, kind = 'primary', icon }: { label: string; onPress: () => void; busy?: boolean; disabled?: boolean; kind?: 'primary' | 'quiet' | 'danger'; icon?: ReactNode }) {
  const ink = kind === 'primary' ? colors.onStrong : kind === 'danger' ? colors.danger : colors.text
  return <Springy accessibilityRole="button" accessibilityState={{ busy, disabled: disabled || busy }} disabled={disabled || busy} onPress={onPress}
    style={[styles.button, kind === 'primary' ? styles.primary : styles.quiet]}>
    {busy ? <ActivityIndicator color={ink} /> : <>
      {icon}
      <T weight="bold" style={{ color: ink }}>{label}</T>
    </>}
  </Springy>
}

export function Sheet({ visible, onClose, children }: { visible: boolean; onClose: () => void; children: ReactNode }) {
  const insets = useSafeAreaInsets()
  return <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose} statusBarTranslucent navigationBarTranslucent>
    <Pressable style={styles.backdrop} onPress={onClose} accessibilityLabel="Close" />
    <Appear offset={60}>
      <View style={[styles.sheet, { paddingBottom: insets.bottom + 16 }]}><View style={styles.handle} />{children}</View>
    </Appear>
  </Modal>
}

const styles = themed(() => StyleSheet.create({
  iconButton: { width: 42, height: 42, borderRadius: 21, alignItems: 'center', justifyContent: 'center' },
  button: { minHeight: 52, borderRadius: 26, flexDirection: 'row', gap: 10, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 22 },
  primary: { backgroundColor: colors.button },
  quiet: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.line },
  backdrop: { flex: 1, backgroundColor: colors.backdrop },
  sheet: { backgroundColor: colors.raised, borderTopLeftRadius: 30, borderTopRightRadius: 30, paddingHorizontal: 16, paddingTop: 10, gap: 12 },
  handle: { alignSelf: 'center', width: 40, height: 5, borderRadius: 3, backgroundColor: colors.line, marginBottom: 2 },
}))
