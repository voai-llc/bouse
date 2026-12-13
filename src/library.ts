// How cloud files are named, filtered and described in the library.
export type Filter = 'all' | 'documents' | 'images'
export const FILTERS: [Filter, string][] = [['all', 'All'], ['documents', 'Documents'], ['images', 'Images']]

// The server puts ten random characters in front of an uploaded file's name.
export const readableName = (name: string) => name.replace(/^[0-9a-f]{10}_(?=.)/, '')

export function matches(file: { filename: string; kind: string }, filter: Filter, query: string) {
  if (filter === 'images' && file.kind !== 'image') return false
  if (filter === 'documents' && file.kind === 'image') return false
  return readableName(file.filename).toLowerCase().includes(query.trim().toLowerCase())
}

export function readableSize(bytes: number | undefined) {
  if (!Number.isFinite(bytes) || bytes! < 0) return ''
  if (bytes! < 1024) return `${bytes} B`
  if (bytes! < 1024 * 1024) return `${Math.round(bytes! / 1024)} KB`
  return `${(bytes! / (1024 * 1024)).toFixed(1)} MB`
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
export function shortDate(value: string | undefined, now = new Date()) {
  const when = new Date(value || '')
  if (Number.isNaN(when.getTime())) return ''
  const day = `${when.getDate()} ${MONTHS[when.getMonth()]}`
  return when.getFullYear() === now.getFullYear() ? day : `${day} ${when.getFullYear()}`
}
