// An app's logo, from Composio's logo service, on a white tile. If it cannot be
// drawn, the app's first letter stands in.
import { useState } from 'react'
import { StyleSheet, View } from 'react-native'
import { SvgUri } from 'react-native-svg'
import { themed } from '../theme'
import { T } from './ui'

export const logoAddress = (slug: string) => `https://logos.composio.dev/api/${encodeURIComponent(slug.toLowerCase())}`

export function AppLogo({ slug, name, size = 52 }: { slug: string; name: string; size?: number }) {
  const [failed, setFailed] = useState(false)
  const inner = Math.round(size * 0.62)
  return <View style={[styles.tile, { width: size, height: size, borderRadius: size * 0.24 }]}>
    {failed || !/^[a-z0-9_-]{1,40}$/i.test(slug)
      ? <T weight="bold" style={[styles.letter, { fontSize: size * 0.42 }]}>{(name || slug).slice(0, 1).toUpperCase()}</T>
      : <SvgUri uri={logoAddress(slug)} width={inner} height={inner} onError={() => setFailed(true)} />}
  </View>
}

const styles = themed(() => StyleSheet.create({
  tile: { backgroundColor: '#ffffff', alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  letter: { color: '#1c1c1e' },
}))
