// Draws an answer with native text, so it scrolls and selects like the phone.
import { memo, useMemo, type ReactNode } from 'react'
import { Linking, ScrollView, StyleSheet, Text, View } from 'react-native'
import { BLOCKS, isRtl, parseContent, plainTextOf, textOf, type Node } from '../content'
import { colors, fonts, themed } from '../theme'
import { CodeBox, WritingCard } from './CodeBox'
import { T } from './ui'

const direction = (text: string) => (isRtl(text) ? ({ writingDirection: 'rtl', textAlign: 'right' } as const) : ({ writingDirection: 'ltr', textAlign: 'left' } as const))
const open = (href: string) => { Linking.openURL(href).catch(() => {}) }

function inline(nodes: Node[], key = ''): ReactNode[] {
  return nodes.map((node, index) => {
    const id = `${key}.${index}`
    // Line breaks in the source are only spacing.
    if (node.tag === '#text') return (node.text || '').replace(/\s+/g, ' ')
    if (node.tag === 'br') return '\n'
    const children = inline(node.children, id)
    if (node.tag === 'a') return node.href
      ? <Text key={id} accessibilityRole="link" style={styles.link} onPress={() => open(node.href!)}>{children}</Text>
      : <Text key={id}>{children}</Text>
    const style = node.tag === 'strong' || node.tag === 'b' ? styles.bold
      : node.tag === 'em' || node.tag === 'i' ? styles.italic
        : node.tag === 'code' || node.tag === 'kbd' ? styles.code
          : node.tag === 'u' ? styles.underline
            : node.tag === 's' || node.tag === 'del' ? styles.struck
              : node.tag === 'mark' ? styles.mark
                : node.tag === 'small' || node.tag === 'sup' || node.tag === 'sub' ? styles.small
                  : undefined
    return <Text key={id} style={style}>{children}</Text>
  })
}

// The language a block of code names, as in class="language-js".
const languageOf = (node: Node) => (node.language || node.children.find((child) => child.tag === 'code')?.language || '').toLowerCase()

const rowsOf = (node: Node): Node[] => node.children.flatMap((child) => (child.tag === 'tr' ? [child] : rowsOf(child)))

function Table({ node }: { node: Node }) {
  const rows = rowsOf(node)
  const rtl = isRtl(textOf(node))
  return <ScrollView horizontal style={styles.tableScroll}>
    <View style={styles.table}>
      {rows.map((row, r) => <View key={r} style={[styles.row, rtl && styles.reverse, r > 0 && styles.rowLine]}>
        {row.children.filter((cell) => cell.tag === 'td' || cell.tag === 'th').map((cell, c) => <View key={c} style={styles.cell}>
          <Text selectable style={[styles.cellText, cell.tag === 'th' && styles.bold, direction(textOf(cell))]}>{inline(cell.children)}</Text>
        </View>)}
      </View>)}
    </View>
  </ScrollView>
}

// Loose words and inline tags are gathered into paragraphs between the blocks.
function blocks(nodes: Node[], key = '', quoted = false): ReactNode[] {
  const out: ReactNode[] = []
  let run: Node[] = []
  const flush = () => {
    const text = run.map(textOf).join('')
    if (text.trim()) {
      // Spacing around the paragraph is not part of it.
      const first = run[0]
      const last = run.at(-1)!
      const trimmed = run.map((node) => node.tag !== '#text' ? node : { ...node, text: node === first && node === last ? node.text!.trim() : node === first ? node.text!.trimStart() : node === last ? node.text!.trimEnd() : node.text })
      out.push(<Text key={`${key}t${out.length}`} selectable style={[styles.text, direction(text)]}>{inline(trimmed)}</Text>)
    }
    run = []
  }
  nodes.forEach((node, index) => {
    if (!BLOCKS.has(node.tag)) { run.push(node); return }
    flush()
    const id = `${key}.${index}`
    if (node.tag === 'pre') out.push(<CodeBox key={id} code={textOf(node).replace(/\n$/, '')} language={languageOf(node)} />)
    else if (node.tag === 'table') out.push(<Table key={id} node={node} />)
    else if (node.tag === 'hr') out.push(<View key={id} style={styles.rule} />)
    else if (node.tag === 'ul' || node.tag === 'ol') {
      const rtl = isRtl(textOf(node))
      out.push(<View key={id} style={styles.list}>
        {node.children.filter((item) => item.tag === 'li').map((item, i) => <View key={i} style={[styles.item, rtl && styles.reverse]}>
          <T style={styles.marker}>{node.tag === 'ol' ? `${i + 1}.` : '•'}</T>
          <View style={styles.itemBody}>{blocks(item.children, `${id}.${i}`, quoted)}</View>
        </View>)}
      </View>)
    } else if (/^h[1-6]$/.test(node.tag)) {
      out.push(<Text key={id} selectable accessibilityRole="header" style={[styles.heading, node.tag === 'h1' && styles.headingLarge, node.tag === 'h2' && styles.headingMiddle, direction(textOf(node))]}>{inline(node.children)}</Text>)
    } else if (node.tag === 'blockquote' && !quoted) {
      out.push(<WritingCard key={id} text={plainTextOf(node)}>{blocks(node.children, id, true)}</WritingCard>)
    } else out.push(<View key={id} style={styles.group}>{blocks(node.children, id, quoted)}</View>)
  })
  flush()
  return out
}

export const Answer = memo(function Answer({ content }: { content: string }) {
  const nodes = useMemo(() => parseContent(content), [content])
  return <View style={styles.group}>{blocks(nodes)}</View>
})

const styles = themed(() => StyleSheet.create({
  group: { gap: 14 },
  text: { color: colors.text, fontFamily: fonts.regular, fontSize: 17.5, lineHeight: 28 },
  // Three sizes of headline, each with room above it.
  heading: { color: colors.strong, fontFamily: fonts.heading, fontSize: 19.5, lineHeight: 27, letterSpacing: -0.2, marginTop: 8 },
  headingLarge: { fontSize: 27, lineHeight: 34, letterSpacing: -0.7, marginTop: 14 },
  headingMiddle: { fontSize: 22.5, lineHeight: 30, letterSpacing: -0.4, marginTop: 12 },
  bold: { fontFamily: fonts.bold },
  italic: { fontStyle: 'italic' },
  underline: { textDecorationLine: 'underline' },
  struck: { textDecorationLine: 'line-through' },
  small: { fontSize: 14 },
  mark: { backgroundColor: colors.mark },
  code: { fontFamily: fonts.mono, fontSize: 15.5, backgroundColor: colors.raised },
  link: { color: colors.accent, textDecorationLine: 'underline' },
  list: { gap: 10 },
  item: { flexDirection: 'row', gap: 10 },
  reverse: { flexDirection: 'row-reverse' },
  marker: { fontSize: 17.5, lineHeight: 28, color: colors.muted, minWidth: 18 },
  itemBody: { flex: 1, gap: 6 },
  rule: { height: 1, backgroundColor: colors.line, marginVertical: 6 },
  tableScroll: { flexGrow: 0 },
  table: { borderWidth: 1, borderColor: colors.line, borderRadius: 12, overflow: 'hidden' },
  row: { flexDirection: 'row' },
  rowLine: { borderTopWidth: 1, borderTopColor: colors.line },
  cell: { width: 148, padding: 12 },
  cellText: { color: colors.text, fontFamily: fonts.regular, fontSize: 15.5, lineHeight: 22 },
}))
