// Rules for own-key mode tools that need no phone APIs, so they can be tested.

/** Only public https pages: never the phone's own network, so a page cannot steer Bouse into it. */
export function publicUrl(value: unknown) {
  let url: URL
  try { url = new URL(String(value || '').trim()) } catch { throw new Error('That is not a web address.') }
  if (url.protocol !== 'https:') throw new Error('Only https pages can be read.')
  if (url.username || url.password) throw new Error('Addresses with a sign-in in them are not read.')
  const host = url.hostname.toLowerCase().replace(/^\[|\]$/g, '')
  const privateHost = host === 'localhost' || host.endsWith('.localhost') || host.endsWith('.local') || host.endsWith('.internal') || host.endsWith('.lan') || host.endsWith('.home') || !host.includes('.') && !host.includes(':')
  const v4 = host.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/)
  const privateV4 = v4 && (() => {
    const [a, b] = [Number(v4[1]), Number(v4[2])]
    return a === 10 || a === 127 || a === 0 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127) || a >= 224
  })()
  const privateV6 = host.includes(':') && (host === '::1' || host === '::' || /^f[cd]/.test(host) || /^fe[89ab]/.test(host) || host.startsWith('::ffff:'))
  if (privateHost || privateV4 || privateV6) throw new Error('Pages on private networks are not read.')
  return url.toString()
}

/** A page's readable words: no scripts, styles or tags. */
export function pageText(html: string) {
  const title = (html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] || '').replace(/\s+/g, ' ').trim()
  const text = html
    .replace(/<(script|style|noscript|svg|template|iframe)[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/<\/(p|div|h[1-6]|li|tr|section|article|header|footer|blockquote|pre)>|<br\s*\/?>/gi, '\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'")
    .replace(/[ \t]+/g, ' ').replace(/\n\s*\n+/g, '\n\n').trim()
  return { title: decode(title), text }
}
const decode = (text: string) => text.replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'")

// ---- Composio: which calls need the person's tap ----
const READS = /(^|_)(GET|GETS|LIST|LISTS|FETCH|SEARCH|FIND|READ|RETRIEVE|QUERY|LOOKUP|DESCRIBE|VIEW|COUNT|CHECK|EXPORT)(_|$)/
const CHANGES = /(^|_)(SEND|CREATE|DELETE|UPDATE|POST|REMOVE|ADD|MOVE|REPLY|FORWARD|PATCH|PUT|INSERT|MODIFY|TRASH|ARCHIVE|SHARE|INVITE|PAY|PAYMENT|TRANSFER|UPLOAD|SET|EXECUTE|RUN|WRITE|EDIT|CANCEL|APPROVE|ACCEPT|DECLINE|MARK|STAR|LABEL|ASSIGN|CLOSE|MERGE|PUBLISH|SCHEDULE|BOOK|ORDER|BUY|SUBSCRIBE|UNSUBSCRIBE|FOLLOW|LIKE|COMMENT|REACT|PIN|BLOCK|MUTE|RENAME|COPY|IMPORT|SYNC|START|STOP|ENABLE|DISABLE|REVOKE|GRANT|REGISTER|SIGN|SUBMIT|TRIGGER|DEPLOY)(_|$)/
/** Tools Bouse is never given: running code on Composio's machines. */
export const BLOCKED_TOOL = /workbench|bash|sandbox/i
/** Composio's own tools that only look things up. */
const LOOKUPS = new Set(['COMPOSIO_SEARCH_TOOLS', 'COMPOSIO_GET_TOOL_SCHEMAS', 'COMPOSIO_SEARCH_SKILLS', 'COMPOSIO_WAIT_FOR_CONNECTIONS'])

export const onlyReads = (slug: string) => {
  const name = String(slug || '').toUpperCase()
  return READS.test(name) && !CHANGES.test(name)
}

const short = (value: unknown) => {
  const text = typeof value === 'string' ? value : JSON.stringify(value)
  return text.length > 160 ? `${text.slice(0, 160)}…` : text
}
const nameOf = (slug: string) => slug.toLowerCase().split('_').filter(Boolean).map((word, index) => (index ? word : word[0].toUpperCase() + word.slice(1))).join(' ')

/** What to ask before a Composio call, or null when it only reads. */
export function composioApproval(tool: string, args: any): { title: string; detail: string } | null {
  if (LOOKUPS.has(tool)) return null
  if (tool === 'COMPOSIO_MANAGE_CONNECTIONS') {
    const list = Array.isArray(args?.toolkits) ? args.toolkits : []
    const changes = list.filter((item: any) => !['list', 'add', 'connect', 'initiate'].includes(String(item?.action || 'list').toLowerCase()))
    return changes.length ? { title: 'Change app connections', detail: changes.map((item: any) => `${item.action} ${item.name}`).join(', ') } : null
  }
  if (tool === 'COMPOSIO_MULTI_EXECUTE_TOOL') {
    const calls = Array.isArray(args?.tools) ? args.tools : []
    const slugs = calls.map((item: any) => String(item?.tool_slug || item?.slug || item?.name || ''))
    if (slugs.length && slugs.every(onlyReads)) return null
    return {
      title: slugs.length === 1 ? nameOf(slugs[0] || 'App action') : `${slugs.length || 'Several'} app actions`,
      detail: calls.map((item: any) => `${item?.tool_slug || item?.slug || '?'}: ${short(item?.arguments ?? item?.args ?? {})}`).join('\n') || short(args),
    }
  }
  if (tool === 'COMPOSIO_PROXY_EXECUTE') {
    const method = String(args?.method || 'GET').toUpperCase()
    return method === 'GET' ? null : { title: `${method} request`, detail: short(args?.endpoint || args) }
  }
  return onlyReads(tool) ? null : { title: nameOf(tool), detail: short(args) }
}
