// Colours for Bouse. The app is drawn in the dark look; the light one is kept
// so the shared pieces from the VOAI app stay complete. `colors` always holds the one in use,
// and `themed` gives each look its own copy of a component's styles.
export type Scheme = 'dark' | 'light'

const dark = {
  background: '#000000',
  surface: '#1c1c1e',
  raised: '#17171a',
  line: '#26262b',
  lineSoft: '#1b1b1f',
  text: '#f5f5f5',
  muted: '#9a9aa2',
  faint: '#66666e',
  accent: '#4da3ff',
  danger: '#ff8a80',
  /** The strongest ink: white on dark, black on light. `onStrong` goes on top. */
  strong: '#ffffff',
  onStrong: '#000000',
  /** Main buttons. */
  button: '#f5f5f5',
  card: '#1c1c1c',
  cardLine: '#262626',
  cardLineStrong: '#383838',
  chip: '#222225',
  chipActive: '#2a2a2e',
  placeholder: '#8a8a8a',
  iconSoft: '#c0c0c6',
  selection: '#3a5a86',
  menu: '#2a2a2c',
  menuActive: '#3a3a3d',
  menuLine: '#4a4a4a',
  float: 'rgba(48,48,48,0.96)',
  codeBox: '#3a3a3a',
  codeLine: '#4a4a4a',
  codeText: '#f2f2f2',
  writing: '#303030',
  writingLine: '#484848',
  writingTitle: '#b4b4b4',
  drawer: '#050506',
  drawerActive: '#1c1c1e',
  field: '#1b1b1e',
  behind: '#1a1a1d',
  dim: 'rgba(255,255,255,0.07)',
  backdrop: 'rgba(0,0,0,0.65)',
  skeleton: '#1d1d20',
  mark: '#4a3f0c',
  mascot: '#F2F2F4',
  mascotFace: '#0E0E10',
  paper: '#1c1c1f',
  paperLine: '#2c2c31',
  ink: '#8b8b93',
  inkStrong: '#e8e8ee',
  live: '#080808',
  liveText: '#d0d6dd',
  pale: '#8f8f97',
  star: '#ffffff',
  /** Bouse's own colours: the person's bubbles and the bubbles Bouse writes in. */
  mine: '#0a7cff',
  onMine: '#ffffff',
  theirs: '#1f1f21',
  bouse: '#ffb45c',
  bouseDeep: '#ff8a3d',
  bar: '#000000',
}

const light: typeof dark = {
  background: '#f2f2f3',
  surface: '#fafafa',
  raised: '#efeff1',
  line: '#e2e2e6',
  lineSoft: '#ececef',
  text: '#141416',
  muted: '#5f5f68',
  faint: '#85858e',
  accent: '#1765c4',
  danger: '#c62828',
  strong: '#0b0b0c',
  onStrong: '#ffffff',
  button: '#141416',
  card: '#fafafa',
  cardLine: '#e4e4e7',
  cardLineStrong: '#cfcfd5',
  chip: '#e8e8eb',
  chipActive: '#dedee3',
  placeholder: '#77777f',
  iconSoft: '#45454d',
  selection: '#bcd7ff',
  menu: '#ffffff',
  menuActive: '#efeff1',
  menuLine: '#dcdce0',
  float: 'rgba(246,246,247,0.97)',
  codeBox: '#f6f6f7',
  codeLine: '#e2e2e6',
  codeText: '#1f2328',
  writing: '#f4f4f5',
  writingLine: '#e2e2e6',
  writingTitle: '#6b6b73',
  drawer: '#f5f5f6',
  drawerActive: '#e7e7ea',
  field: '#e9e9ec',
  behind: '#dcdce0',
  dim: 'rgba(0,0,0,0.08)',
  backdrop: 'rgba(0,0,0,0.35)',
  skeleton: '#e6e6e9',
  mark: '#ffef9f',
  mascot: '#141416',
  mascotFace: '#F2F2F4',
  paper: '#ffffff',
  paperLine: '#dedee3',
  ink: '#a4a4ac',
  inkStrong: '#303036',
  live: '#ffffff',
  liveText: '#3b4252',
  pale: '#8a8a93',
  star: '#27334f',
  mine: '#0a7cff',
  onMine: '#ffffff',
  theirs: '#e9e9eb',
  bouse: '#ffb45c',
  bouseDeep: '#ff8a3d',
  bar: '#f2f2f3',
}

let scheme: Scheme = 'dark'
export const colors = { ...dark }
export const currentScheme = () => scheme

/** Called before anything is drawn in the new look. */
export function applyScheme(next: Scheme) {
  if (next === scheme) return
  scheme = next
  Object.assign(colors, next === 'light' ? light : dark)
}

/** Styles that follow the look: made once for each, when first needed. */
export function themed<T extends object>(make: () => T): T {
  const made: Partial<Record<Scheme, T>> = {}
  return new Proxy({} as T, { get: (_target, key) => (made[scheme] ||= make())[key as keyof T] })
}

export const fonts = {
  regular: 'Geist_400Regular',
  medium: 'Geist_500Medium',
  bold: 'Geist_600SemiBold',
  heading: 'Geist_700Bold',
  mono: 'monospace',
}
