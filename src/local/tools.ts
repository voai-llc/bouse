// The tools Bouse has in own-key mode, run on the phone.
import { Directory, File, Paths } from 'expo-file-system'
import * as Print from 'expo-print'
import * as XLSX from 'xlsx'
import type { Tool } from './agent'
import { callTool, composioLinked, listTools } from './mcp'
import { BLOCKED_TOOL, composioApproval, pageText, publicUrl } from './safety'
import { forget, remember } from './store'

const PAGE_CHARS = 15_000
const MADE = 'bouse-made'

export function madeFolder() {
  const folder = new Directory(Paths.document, MADE)
  folder.create({ idempotent: true, intermediates: true })
  return folder
}
const safeName = (name: string, extension: string) => {
  const base = String(name || 'file').replace(/\.[a-z0-9]{1,5}$/i, '').replace(/[\\/:*?"<>|\n\r]+/g, ' ').trim().slice(0, 60) || 'file'
  return `${base}.${extension}`
}
const unique = (folder: Directory, name: string) => {
  let candidate = name
  for (let n = 2; new File(folder, candidate).exists; n += 1) candidate = name.replace(/(\.[^.]+)$/, ` (${n})$1`)
  return new File(folder, candidate)
}
function saveText(name: string, text: string) {
  const file = unique(madeFolder(), name)
  file.create({ overwrite: true })
  file.write(text)
  return file
}

const readPage: Tool = {
  def: { name: 'read_page', description: 'Read the words of a public web page (https only).', parameters: { type: 'object', properties: { url: { type: 'string' } }, required: ['url'] } },
  status: (args) => ({ type: 'searching', query: String(args.url || '').replace(/^https:\/\//, '').slice(0, 60) }),
  run: async (args, signal) => {
    let url = publicUrl(args.url)
    let response: Response | null = null
    // Redirects are followed by hand, so each address is checked.
    for (let hop = 0; hop < 5; hop += 1) {
      response = await fetch(url, { signal, redirect: 'manual', headers: { Accept: 'text/html,text/plain,application/json;q=0.9,*/*;q=0.5' } })
      const next = response.status >= 300 && response.status < 400 ? response.headers.get('location') : null
      if (!next) break
      url = publicUrl(new URL(next, url).toString())
    }
    // The phone may follow redirects itself: where it ended up is checked too.
    if (response?.url) url = publicUrl(response.url)
    if (!response || !response.ok) throw new Error(`The page answered ${response?.status || 'nothing'}.`)
    const type = response.headers.get('content-type') || ''
    if (!/text|json|xml/.test(type)) throw new Error('That address is not a page of text.')
    const body = (await response.text()).slice(0, 2_000_000)
    const { title, text } = /html/.test(type) ? pageText(body) : { title: '', text: body }
    return { result: { url, title, text: text.slice(0, PAGE_CHARS), cut: text.length > PAGE_CHARS }, source: { title: title || new URL(url).hostname, url } }
  },
}

const rememberTool: Tool = {
  def: { name: 'remember', description: 'Save a short, lasting fact about the user (their name, a preference, a plan). Only what they would want remembered.', parameters: { type: 'object', properties: { fact: { type: 'string' } }, required: ['fact'] } },
  run: async (args) => { await remember(String(args.fact || '')); return { result: 'Saved.' } },
}
const forgetTool: Tool = {
  def: { name: 'forget', description: 'Forget a saved fact by its id.', parameters: { type: 'object', properties: { id: { type: 'string' } }, required: ['id'] } },
  run: async (args) => ({ result: (await forget(String(args.id || ''))) ? 'Forgotten.' : 'No fact has that id.' }),
}

const PAGE_CSP = "<meta http-equiv=\"Content-Security-Policy\" content=\"default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data:; font-src data:\">"
// The parser moves a leading meta tag into the head, so a whole document gets it too.
const pageOf = (title: string, body: string) => /<html[\s>]/i.test(body)
  ? `${PAGE_CSP}${body.replace(/^\s*<!doctype[^>]*>/i, '')}`
  : `<!DOCTYPE html><html><head><meta charset="utf-8">${PAGE_CSP}<meta name="viewport" content="width=device-width, initial-scale=1"><title>${title.replace(/</g, '&lt;')}</title><style>body{font-family:system-ui,sans-serif;margin:16px;color:#e9e9ef;background:#111114}</style></head><body>${body}</body></html>`

const makePage: Tool = {
  def: {
    name: 'make_page',
    description: 'Make an interactive page the user opens in the app: a small app, game, calculator, quiz or visual. One self-contained HTML document; inline CSS and JavaScript only, no network, no outside files.',
    parameters: { type: 'object', properties: { title: { type: 'string' }, html: { type: 'string' } }, required: ['title', 'html'] },
  },
  status: () => ({ type: 'charting' }),
  run: async (args) => {
    const title = String(args.title || 'Page').slice(0, 80)
    const file = saveText(safeName(title, 'html'), pageOf(title, String(args.html || '')).slice(0, 400_000))
    return { result: 'The page is shown to the user as a card they can open.', file: { kind: 'page', name: file.name, title, uri: file.uri } }
  },
}

// A chart is a page with an SVG drawn from the data here.
function chartHtml(spec: any) {
  const labels: string[] = (spec.labels || []).map(String).slice(0, 60)
  const series: { name: string; values: number[] }[] = (spec.series || []).slice(0, 6).map((item: any) => ({ name: String(item.name || ''), values: (item.values || []).map(Number).slice(0, labels.length) }))
  const kind = ['bar', 'line', 'pie'].includes(spec.type) ? spec.type : 'bar'
  const colors = ['#7aa2ff', '#ff9f6e', '#6ed6a8', '#e27ad9', '#f2d16b', '#8fd3ff']
  const W = 640, H = 380, L = 56, B = 64, T = 24, R = 16
  const esc = (text: string) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;')
  let svg = ''
  if (kind === 'pie') {
    const values = series[0]?.values || []
    const total = values.reduce((sum, value) => sum + Math.max(0, value), 0) || 1
    let angle = -Math.PI / 2
    values.forEach((value, index) => {
      const part = Math.max(0, value) / total * Math.PI * 2
      const [x1, y1, x2, y2] = [320 + 140 * Math.cos(angle), 180 + 140 * Math.sin(angle), 320 + 140 * Math.cos(angle + part), 180 + 140 * Math.sin(angle + part)]
      svg += `<path d="M320 180 L${x1} ${y1} A140 140 0 ${part > Math.PI ? 1 : 0} 1 ${x2} ${y2} Z" fill="${colors[index % colors.length]}"><title>${esc(labels[index] || '')}: ${value}</title></path>`
      angle += part
    })
    svg += labels.map((label, index) => `<text x="${10}" y="${20 + index * 18}" fill="${colors[index % colors.length]}" font-size="13">■ ${esc(label)} (${values[index] ?? ''})</text>`).join('')
  } else {
    const all = series.flatMap((item) => item.values).filter(Number.isFinite)
    const max = Math.max(0, ...all), min = Math.min(0, ...all)
    const span = max - min || 1
    const y = (value: number) => T + (H - T - B) * (1 - (value - min) / span)
    const step = (W - L - R) / Math.max(1, labels.length)
    for (let line = 0; line <= 4; line += 1) {
      const value = min + span * line / 4
      svg += `<line x1="${L}" x2="${W - R}" y1="${y(value)}" y2="${y(value)}" stroke="#333"/><text x="${L - 6}" y="${y(value) + 4}" text-anchor="end" fill="#999" font-size="11">${+value.toPrecision(3)}</text>`
    }
    labels.forEach((label, index) => { svg += `<text x="${L + step * (index + 0.5)}" y="${H - B + 16}" text-anchor="end" transform="rotate(-35 ${L + step * (index + 0.5)} ${H - B + 16})" fill="#bbb" font-size="11">${esc(label.slice(0, 18))}</text>` })
    series.forEach((item, s) => {
      const color = colors[s % colors.length]
      if (kind === 'bar') {
        const width = step * 0.8 / series.length
        item.values.forEach((value, index) => { const top = Math.min(y(value), y(0)); svg += `<rect x="${L + step * index + step * 0.1 + width * s}" y="${top}" width="${width}" height="${Math.abs(y(value) - y(0))}" fill="${color}" rx="2"><title>${esc(labels[index] || '')}: ${value}</title></rect>` })
      } else {
        svg += `<polyline fill="none" stroke="${color}" stroke-width="2.5" points="${item.values.map((value, index) => `${L + step * (index + 0.5)},${y(value)}`).join(' ')}"/>`
      }
    })
    svg += series.map((item, s) => `<text x="${L + s * 140}" y="14" fill="${colors[s % colors.length]}" font-size="13">■ ${esc(item.name)}</text>`).join('')
  }
  return `<h2 style="font-size:18px">${esc(String(spec.title || 'Chart'))}</h2><svg viewBox="0 0 ${W} ${H}" width="100%" style="max-width:${W}px">${svg}</svg>`
}

const makeChart: Tool = {
  def: {
    name: 'make_chart',
    description: 'Draw a bar, line or pie chart from numbers.',
    parameters: { type: 'object', properties: {
      title: { type: 'string' }, type: { type: 'string', enum: ['bar', 'line', 'pie'] },
      labels: { type: 'array', items: { type: 'string' } },
      series: { type: 'array', items: { type: 'object', properties: { name: { type: 'string' }, values: { type: 'array', items: { type: 'number' } } }, required: ['values'] } },
    }, required: ['title', 'type', 'labels', 'series'] },
  },
  status: () => ({ type: 'charting' }),
  run: async (args) => {
    const title = String(args.title || 'Chart').slice(0, 80)
    const file = saveText(safeName(title, 'html'), pageOf(title, chartHtml(args)))
    return { result: 'The chart is shown to the user as a card they can open.', file: { kind: 'page', chart: true, name: file.name, title, uri: file.uri } }
  },
}

const FORMATS = ['pdf', 'xlsx', 'csv', 'txt', 'md', 'html', 'json', 'ics']
const makeFile: Tool = {
  def: {
    name: 'make_file',
    description: 'Make a file the user can save or share. pdf: give `content` as an HTML document (styled with inline CSS) for a polished document. xlsx: give `sheets` (each a name and rows, the first row headings). csv: give `rows`. txt, md, html, json, ics: give `content` as the file\'s text.',
    parameters: { type: 'object', properties: {
      name: { type: 'string', description: 'File name without extension' },
      format: { type: 'string', enum: FORMATS },
      content: { type: 'string' },
      rows: { type: 'array', items: { type: 'array', items: {} } },
      sheets: { type: 'array', items: { type: 'object', properties: { name: { type: 'string' }, rows: { type: 'array', items: { type: 'array', items: {} } } } } },
    }, required: ['name', 'format'] },
  },
  status: (args) => ({ type: 'creating', filename: safeName(args.name, FORMATS.includes(args.format) ? args.format : 'txt') }),
  run: async (args) => {
    const format = FORMATS.includes(args.format) ? args.format : 'txt'
    const name = safeName(args.name, format)
    let file: File
    if (format === 'pdf') {
      const made = await Print.printToFileAsync({ html: String(args.content || '').slice(0, 1_000_000) })
      file = unique(madeFolder(), name)
      await new File(made.uri).move(file)
    } else if (format === 'xlsx') {
      const book = XLSX.utils.book_new()
      const sheets = Array.isArray(args.sheets) && args.sheets.length ? args.sheets : [{ name: 'Sheet1', rows: args.rows || [] }]
      sheets.slice(0, 10).forEach((sheet: any, index: number) => XLSX.utils.book_append_sheet(book, XLSX.utils.aoa_to_sheet((sheet.rows || []).slice(0, 5000)), String(sheet.name || `Sheet${index + 1}`).replace(/[\\/?*[\]:]/g, ' ').slice(0, 31) || `Sheet${index + 1}`))
      file = unique(madeFolder(), name)
      file.create({ overwrite: true })
      file.write(XLSX.write(book, { type: 'base64', bookType: 'xlsx' }), { encoding: 'base64' })
    } else if (format === 'csv') {
      const cell = (value: unknown) => { const text = value == null ? '' : String(value); return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text }
      const text = Array.isArray(args.rows) ? args.rows.map((row: unknown[]) => (Array.isArray(row) ? row : [row]).map(cell).join(',')).join('\n') : String(args.content || '')
      file = saveText(name, text)
    } else file = saveText(name, String(args.content || ''))
    return { result: `Made ${file.name}. The user sees it as a card to open or share.`, file: { kind: 'local', name: file.name, uri: file.uri } }
  },
}

/** The person's Composio tools, if Composio is linked. Code-running tools are never offered. */
async function composioTools(signal: AbortSignal): Promise<Tool[]> {
  if (!(await composioLinked())) return []
  let list: Awaited<ReturnType<typeof listTools>>
  try { list = await listTools(signal) } catch { return [] }
  return list.filter((tool) => !BLOCKED_TOOL.test(tool.name)).slice(0, 40).map((tool) => ({
    def: { name: tool.name, description: String(tool.description || '').slice(0, 1500), parameters: (tool.inputSchema as any) || { type: 'object' } },
    status: () => ({ type: 'app' }),
    approval: (args) => composioApproval(tool.name, args),
    run: async (args, signal) => {
      const { text, isError } = await callTool(tool.name, args, signal)
      return { result: isError ? { error: text || 'The app action failed.' } : text }
    },
  }))
}

/** What Bouse made on this phone, newest first, for the Files tab. */
export function madeFiles() {
  return madeFolder().list().filter((item): item is File => item instanceof File).map((file) => ({
    filename: file.name, size: file.size || 0, folder: 'made', modifiedAt: file.modificationTime ? new Date(file.modificationTime).toISOString() : undefined,
    kind: /\.(png|jpe?g|webp|gif)$/i.test(file.name) ? 'image' : 'document',
  }))
}
export const madeFile = (name: string) => new File(madeFolder(), name.replace(/[\\/]+/g, ''))

export async function ownTools(signal: AbortSignal) {
  return [readPage, rememberTool, forgetTool, makeChart, makePage, makeFile, ...(await composioTools(signal))]
}
