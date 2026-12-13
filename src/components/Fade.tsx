// A soft shadow that fades the page into the bars above and below it, instead of a hard edge.
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native'
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg'
import { useId } from 'react'

export function Fade({ from = 'top', height, color = '#000000', strength = 1, style }: { from?: 'top' | 'bottom'; height: number; color?: string; strength?: number; style?: StyleProp<ViewStyle> }) {
  const id = `fade${useId().replace(/[^a-zA-Z0-9]/g, '')}`
  // Solid at the edge, easing out so the fade has no visible line.
  const stops = [[0, 1], [0.35, 0.82], [0.65, 0.4], [1, 0]] as const
  return <View pointerEvents="none" style={[styles.fade, from === 'top' ? styles.top : styles.bottom, { height }, style]}>
    <Svg width="100%" height="100%">
      <Defs>
        <LinearGradient id={id} x1="0" y1={from === 'top' ? '0' : '1'} x2="0" y2={from === 'top' ? '1' : '0'}>
          {stops.map(([offset, opacity]) => <Stop key={offset} offset={offset} stopColor={color} stopOpacity={opacity * strength} />)}
        </LinearGradient>
      </Defs>
      <Rect x="0" y="0" width="100%" height="100%" fill={`url(#${id})`} />
    </Svg>
  </View>
}

const styles = StyleSheet.create({
  fade: { position: 'absolute', left: 0, right: 0 },
  top: { top: 0 },
  bottom: { bottom: 0 },
})
