// The words of one spell of voice typing. The phone's recogniser sends what it
// is still hearing (which changes) and what it has settled on; it may also end
// and start again while the person pauses.
export type Dictation = {
  /** What was in the box before. */
  base: string
  /** Settled in earlier sessions. */
  earlier: string
  /** Settled in this session. */
  session: string
  /** Still being heard. */
  interim: string
}

export const startDictation = (base: string): Dictation => ({ base, earlier: '', session: '', interim: '' })

// Chinese and Japanese are written without spaces between words.
const SPACELESS = /[぀-ヿ㐀-鿿豈-﫿！-ﾟ　-〿]/

export function join(before: string, after: string) {
  const next = after.trim()
  if (!before) return next
  if (!next) return before
  if (/\s$/.test(before)) return before + next
  if (/^[,.!?;:،؟؛。、！？]/.test(next) || (SPACELESS.test(before.slice(-1)) && SPACELESS.test(next[0]))) return before + next
  return `${before} ${next}`
}

export function hear(state: Dictation, transcript: string, final: boolean): Dictation {
  const words = transcript.trim()
  if (!final) return { ...state, interim: words }
  if (!words) return { ...state, interim: '' }
  // Some phones send everything settled so far each time, not only what is new.
  const whole = state.session && words.length > state.session.length && words.toLowerCase().startsWith(state.session.toLowerCase())
  return { ...state, session: whole ? words : join(state.session, words), interim: '' }
}

/** A session ended: what it heard is kept for the next. */
export const rest = (state: Dictation): Dictation => ({ ...state, earlier: join(join(state.earlier, state.session), state.interim), session: '', interim: '' })

export const settled = (state: Dictation) => join(join(state.base, state.earlier), state.session)
export const everything = (state: Dictation) => join(settled(state), state.interim)
