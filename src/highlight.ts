// Colours for code, with the same highlighter and palette as the website.
import hljs from 'highlight.js/lib/common'
import { parseDocument } from 'htmlparser2'
import { currentScheme } from './theme'

export type Piece = { text: string; color?: string; italic?: boolean }

// language: [display name, file extension]
const LANGUAGES: Record<string, [string, string]> = {
  js: ['JavaScript', 'js'], javascript: ['JavaScript', 'js'], jsx: ['JSX', 'jsx'], ts: ['TypeScript', 'ts'], typescript: ['TypeScript', 'ts'], tsx: ['TSX', 'tsx'],
  py: ['Python', 'py'], python: ['Python', 'py'], sh: ['Shell', 'sh'], bash: ['Bash', 'sh'], shell: ['Shell', 'sh'], powershell: ['PowerShell', 'ps1'], ps1: ['PowerShell', 'ps1'],
  html: ['HTML', 'html'], xml: ['XML', 'xml'], css: ['CSS', 'css'], json: ['JSON', 'json'], yaml: ['YAML', 'yaml'], yml: ['YAML', 'yml'], sql: ['SQL', 'sql'],
  md: ['Markdown', 'md'], markdown: ['Markdown', 'md'], java: ['Java', 'java'], kotlin: ['Kotlin', 'kt'], swift: ['Swift', 'swift'], c: ['C', 'c'], cpp: ['C++', 'cpp'],
  csharp: ['C#', 'cs'], go: ['Go', 'go'], rust: ['Rust', 'rs'], php: ['PHP', 'php'], ruby: ['Ruby', 'rb'], diff: ['Diff', 'diff'], dotenv: ['.env', 'env'],
}

export function describeLanguage(language: string) {
  const [title, extension] = LANGUAGES[language] || [language || 'Code', 'txt']
  return { title, extension }
}

// Syntax colours for the grey surface of each look: dark, then light.
const COLOURS: [RegExp, string, string][] = [
  [/hljs-(comment|quote)/, '#adadad', '#6e7781'],
  [/hljs-(keyword|selector-tag|doctag)/, '#dcb3f5', '#7a3fd1'],
  [/hljs-(string|regexp|addition)/, '#8fe39a', '#0a6b35'],
  [/hljs-(number|literal|symbol|bullet)/, '#ffbd8a', '#a34f00'],
  [/class_/, '#ffdf94', '#8a3b00'],
  [/hljs-(built_in|title|section|selector-id)/, '#9cd2ff', '#0550ae'],
  [/hljs-type/, '#ffdf94', '#8a3b00'],
  [/hljs-(attr|attribute|property|selector-class)/, '#97e8da', '#0b6b60'],
  [/hljs-(name|tag|variable|template-variable|deletion)/, '#ffaaa3', '#b4232c'],
  [/hljs-(meta|punctuation)/, '#d0d6dd', '#57606a'],
]

const LONGEST = 20_000 // longer code is shown plain, so scrolling stays smooth

/** The code in coloured pieces. Anything unrecognised comes back plain. */
export function highlight(code: string, language: string): Piece[] {
  if (!language || code.length > LONGEST || !hljs.getLanguage(language)) return [{ text: code }]
  try {
    const pieces: Piece[] = []
    const walk = (node: any, style: Omit<Piece, 'text'>) => {
      if (node.type === 'text') { pieces.push({ ...style, text: node.data }); return }
      const names = node.attribs?.class || ''
      const colour = COLOURS.find(([pattern]) => pattern.test(names))?.[currentScheme() === 'dark' ? 1 : 2]
      const next = colour ? { color: colour, italic: /hljs-(comment|quote)/.test(names) } : style
      node.children?.forEach((child: any) => walk(child, next))
    }
    parseDocument(hljs.highlight(code, { language, ignoreIllegals: true }).value).children.forEach((child) => walk(child, {}))
    return pieces
  } catch {
    return [{ text: code }]
  }
}
