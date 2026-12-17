// The "What's new" sheet: a picture across the top that fades into the words below it.
import { Image, Modal, Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import type { News } from '../news'
import { colors, fonts, themed } from '../theme'
import { Fade } from './Fade'
import { FULL_BODY } from './Mascot'
import { Appear } from './motion'
import { Button, T } from './ui'

export function NewsSheet({ news, onClose }: { news: News | null; onClose: () => void }) {
  const insets = useSafeAreaInsets()
  const { width, height } = useWindowDimensions()
  if (!news) return null
  // Three to two, and never more than a third of the screen on a short or wide one.
  const picture = Math.min(width / 1.5, height * 0.36)

  return <Modal visible transparent animationType="fade" onRequestClose={onClose} statusBarTranslucent navigationBarTranslucent>
    <Pressable style={styles.backdrop} onPress={onClose} accessibilityLabel="Close" />
    <Appear offset={80}>
      <View style={styles.sheet}>
        <View style={[styles.picture, { height: picture }]}>
          {news.image
            ? <Image source={{ uri: news.image }} style={StyleSheet.absoluteFill} resizeMode="cover" accessibilityIgnoresInvertColors />
            : <Image source={FULL_BODY} style={{ height: picture * 0.9, width: picture * 0.9 * (668 / 900) }} resizeMode="contain" />}
          <Fade from="bottom" height={picture * 0.5} color={colors.raised} />
        </View>
        <View style={[styles.words, { paddingBottom: insets.bottom + 16 }]}>
          <T weight="bold" style={styles.title} accessibilityRole="header">{news.title}</T>
          <ScrollView style={{ maxHeight: height * 0.28 }}>
            <T style={styles.body}>{news.body}</T>
          </ScrollView>
          <Button label="Got it" onPress={onClose} />
        </View>
      </View>
    </Appear>
  </Modal>
}

const styles = themed(() => StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: colors.backdrop },
  sheet: { backgroundColor: colors.raised, borderTopLeftRadius: 34, borderTopRightRadius: 34, overflow: 'hidden' },
  picture: { alignItems: 'center', justifyContent: 'center', overflow: 'hidden', backgroundColor: colors.bouseDeep },
  words: { paddingHorizontal: 20, paddingTop: 4, gap: 12 },
  title: { fontSize: 25, fontFamily: fonts.heading, letterSpacing: -0.6 },
  body: { color: colors.muted, fontSize: 16, lineHeight: 23 },
}))
