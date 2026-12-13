// An answer as a tree to draw. Answers are HTML fragments (older ones may be
// Markdown). Only known tags are drawn, and nothing in them can run.
import { parseDocument } from 'htmlparser2'
import MarkdownIt from 'markdown-it'

export type Node = { tag: string; text?: string; href?: string; language?: string; children: Node[] }

const markdown = new MarkdownIt({ html: true, breaks: true, linkify: false })

const DROPPED = new Set(['script', 'style', 'iframe', 'noscript', 'template', 'object', 'embed', 'svg', 'math', 'form', 'input', 'button', 'select', 'textarea'])
export const BLOCKS = new Set(['p', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'ul', 'ol', 'li', 'pre', 'blockquote', 'table', 'thead', 'tbody', 'tfoot', 'tr', 'td', 'th', 'hr', 'div', 'section', 'article', 'figure', 'figcaption', 'details', 'summary', 'dl', 'dt', 'dd', 'header', 'footer', 'aside', 'main', 'nav', 'caption'])

export const safeLink = (href: unknown) => (typeof href === 'string' && /^(https?:\/\/|mailto:)/i.test(href.trim()) ? href.trim() : undefined)

function convert(dom: any): Node[] {
  if (dom.type === 'text') return [{ tag: '#text', text: dom.data, children: [] }]
  if (!dom.name || DROPPED.has(dom.name)) return []
  const children: Node[] = (dom.children || []).flatMap(convert)
  // A picture from elsewhere is not loaded; its description links to it.
  if (dom.name === 'img') {
    const href = safeLink(dom.attribs?.src)
    return href ? [{ tag: 'a', href, children: [{ tag: '#text', text: dom.attribs?.alt || 'Picture', children: [] }] }] : []
  }
  const node: Node = { tag: dom.name, children }
  if (dom.name === 'a') node.href = safeLink(dom.attribs?.href)
  const language = /(?:^|\s)language-([\w+#-]+)/.exec(dom.attribs?.class || '')?.[1]
  if (language) node.language = language
  return [node]
}

export function parseContent(content: string): Node[] {
  const source = /^\s*</.test(content) ? content : markdown.render(content)
  return (parseDocument(source).children as any[]).flatMap(convert)
}

/** All the words inside, as they are written. */
export const textOf = (node: Node): string => (node.tag === '#text' ? node.text || '' : node.tag === 'br' ? '\n' : node.children.map(textOf).join(''))

const readable = (node: Node): string => {
  if (node.tag === '#text') return /^\s*\n\s*$/.test(node.text || '') ? '' : node.text || ''
  if (node.tag === 'br') return '\n'
  if (node.tag === 'pre') return `${textOf(node)}\n\n`
  const inner = node.children.map(readable).join('')
  if (node.tag === 'li') return `- ${inner.trim()}\n`
  if (node.tag === 'td' || node.tag === 'th') return `${inner.trim()}\t`
  if (node.tag === 'tr') return `${inner.trimEnd()}\n`
  return BLOCKS.has(node.tag) ? `${inner.trim()}\n\n` : inner
}
const tidy = (text: string) => text.replace(/\n{3,}/g, '\n\n').trim()

/** One part of an answer as it reads, for copying. */
export const plainTextOf = (node: Node) => tidy(node.children.map(readable).join(''))

/** The same, for a whole answer. */
export const plainText = (content: string) => tidy(parseContent(content).map(readable).join(''))

// Right-to-left when the first letter is Arabic or Hebrew.
export function isRtl(text: string) {
  const first = text.match(/[A-Za-zÀ-ɏͰ-ӿ]|[֐-ࣿיִ-﷿ﹰ-﻿]/)
  return Boolean(first) && /[֐-ࣿיִ-﷿ﹰ-﻿]/.test(first![0])
}
