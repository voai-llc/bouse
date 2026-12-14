// Bouse's face: the mascot picture in a circle, in a mood. It breathes while Bouse works.
import { useEffect, useRef } from 'react'
import { Animated, Easing, Image } from 'react-native'
import { reducedMotion } from './motion'

const FACES = {
  happy: require('../../assets/mascot/happy.png'),
  working: require('../../assets/mascot/working.png'),
  thinking: require('../../assets/mascot/thinking.png'),
  sleeping: require('../../assets/mascot/sleeping.png'),
}
export type Mood = keyof typeof FACES

/** Bouse standing, for the welcome screen. */
export const FULL_BODY = require('../../assets/mascot/full.png')

export function Mascot({ size = 56, working = false, mood }: { size?: number; working?: boolean; mood?: Mood }) {
  const breath = useRef(new Animated.Value(0)).current
  useEffect(() => {
    if (!working || reducedMotion()) { breath.setValue(0); return }
    const loop = Animated.loop(Animated.sequence([
      Animated.timing(breath, { toValue: 1, duration: 650, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
      Animated.timing(breath, { toValue: 0, duration: 650, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
    ]))
    loop.start()
    return () => loop.stop()
  }, [working])
  const scale = breath.interpolate({ inputRange: [0, 1], outputRange: [1, 1.05] })
  return <Animated.View accessibilityElementsHidden importantForAccessibility="no-hide-descendants"
    style={{ width: size, height: size, borderRadius: size / 2, overflow: 'hidden', backgroundColor: '#000000', transform: [{ scale }] }}>
    <Image source={FACES[mood || (working ? 'working' : 'happy')]} style={{ width: size, height: size }} fadeDuration={150} />
  </Animated.View>
}
