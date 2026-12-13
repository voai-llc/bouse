// Bouse itself: a small, round, warm character. It breathes while it works.
import { useEffect, useRef } from 'react'
import { Animated, Easing, View } from 'react-native'
import Svg, { Circle, Defs, Ellipse, Path, RadialGradient, Stop } from 'react-native-svg'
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
  const scale = breath.interpolate({ inputRange: [0, 1], outputRange: [1, 1.06] })
  return <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={{ width: size, height: size }}>
    <Animated.View style={{ transform: [{ scale }] }}>
      <Svg width={size} height={size} viewBox="0 0 100 100">
        <Defs>
          <RadialGradient id="body" cx="38%" cy="30%" r="75%">
            <Stop offset="0" stopColor="#ffe0b0" />
            <Stop offset="0.55" stopColor="#ffb45c" />
            <Stop offset="1" stopColor="#ff7f3a" />
          </RadialGradient>
        </Defs>
        {/* A soft drop: round below, with a little curl of hair on top. */}
        <Path d="M50 12c21 0 38 17 38 40 0 21-17 36-38 36S12 73 12 52c0-23 17-40 38-40z" fill="url(#body)" />
        <Path d="M48 15Q47 3 57 6" fill="none" stroke="#ff8a3d" strokeWidth={4} strokeLinecap="round" />
        <Ellipse cx="36" cy="52" rx="5" ry="6.5" fill="#2a1a10" />
        <Ellipse cx="64" cy="52" rx="5" ry="6.5" fill="#2a1a10" />
        <Circle cx="37.6" cy="49.6" r="1.8" fill="#ffffff" />
        <Circle cx="65.6" cy="49.6" r="1.8" fill="#ffffff" />
        <Ellipse cx="27" cy="63" rx="6" ry="3.6" fill="#ff7a6b" opacity={0.45} />
        <Ellipse cx="73" cy="63" rx="6" ry="3.6" fill="#ff7a6b" opacity={0.45} />
        <Path d="M44 63q6 6 12 0" fill="none" stroke="#2a1a10" strokeWidth={3} strokeLinecap="round" />
      </Svg>
    </Animated.View>
  </View>
}
