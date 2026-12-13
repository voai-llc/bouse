// Small taps while an answer is written. They use Android's touch feedback, so
// they need no permission and stay quiet if the phone has it switched off.
import * as Haptics from 'expo-haptics'
import { AppState, Platform } from 'react-native'

export type Tap = 'start' | 'writing' | 'done'

const KINDS: Record<Tap, Haptics.AndroidHaptics> = {
  start: Haptics.AndroidHaptics.Keyboard_Tap,
  writing: Haptics.AndroidHaptics.Clock_Tick,
  done: Haptics.AndroidHaptics.Confirm,
}
// Close enough to feel the writing, far enough apart not to buzz.
const BETWEEN = 110

let enabled = true
let last = 0
export const setVibration = (value: boolean) => { enabled = value }

export function tap(kind: Tap) {
  if (!enabled || Platform.OS !== 'android' || AppState.currentState !== 'active') return
  const now = Date.now()
  if (kind === 'writing' && now - last < BETWEEN) return
  last = now
  // An older phone may not know a kind; the ordinary tap stands in.
  Haptics.performAndroidHapticsAsync(KINDS[kind]).catch(() => Haptics.performAndroidHapticsAsync(Haptics.AndroidHaptics.Keyboard_Tap).catch(() => {}))
}
