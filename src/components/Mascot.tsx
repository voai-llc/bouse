// Bouse's face: the mascot in a circle, in a mood. It moves while Bouse thinks or works.
import { Image, StyleSheet, View } from 'react-native'
import { reducedMotion } from './motion'

const FACES = {
  happy: require('../../assets/mascot/happy.png'),
  working: require('../../assets/mascot/working.png'),
  thinking: require('../../assets/mascot/thinking.png'),
  sleeping: require('../../assets/mascot/sleeping.png'),
}
/** Silent loops, drawn over the still picture of the same mood. They need `expo.webp.animated` (plugins/withAnimatedWebp). */
const LOOPS: Partial<Record<keyof typeof FACES, number>> = {
  working: require('../../assets/mascot/working-loop.webp'),
  thinking: require('../../assets/mascot/thinking-loop.webp'),
}
export type Mood = keyof typeof FACES

/** Bouse standing, for the welcome screen. */
export const FULL_BODY = require('../../assets/mascot/full.png')

export function Mascot({ size = 56, working = false, mood }: { size?: number; working?: boolean; mood?: Mood }) {
  const face = mood || (working ? 'working' : 'happy')
  const loop = reducedMotion() ? undefined : LOOPS[face]
  return <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants"
    style={{ width: size, height: size, borderRadius: size / 2, overflow: 'hidden', backgroundColor: '#000000' }}>
    <Image source={FACES[face]} style={{ width: size, height: size }} fadeDuration={150} />
    {loop ? <Image key={face} source={loop} style={[StyleSheet.absoluteFill, { width: size, height: size }]} resizeMethod="scale" fadeDuration={150} /> : null}
  </View>
}
