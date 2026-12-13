// Bouse's face: the mascot picture in a circle. It breathes while Bouse works.
import { useEffect, useRef } from 'react'
import { Animated, Easing, Image } from 'react-native'
import { reducedMotion } from './motion'

export function Mascot({ size = 56, working = false }: { size?: number; working?: boolean }) {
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
    <Image source={require('../../assets/avatar.png')} style={{ width: size, height: size }} />
  </Animated.View>
}
