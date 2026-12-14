// The own-key agent loop against a pretend provider. Run with: npx tsx --test tests/agent.test.ts
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { runAgent, type Tool } from '../src/local/agent'

const sse = (chunks: any[]) => new Response(chunks.map((chunk) => `data: ${JSON.stringify(chunk)}\n\n`).join('') + 'data: [DONE]\n\n', { headers: { 'content-type': 'text/event-stream' } })
const words = (...parts: string[]) => sse(parts.map((text) => ({ choices: [{ delta: { content: text } }] })))
const callTool = (name: string, args: string) => sse([
  { choices: [{ delta: { tool_calls: [{ index: 0, id: 'c1', function: { name, arguments: args.slice(0, 5) } }] } }] },
  { choices: [{ delta: { tool_calls: [{ index: 0, function: { arguments: args.slice(5) } }] }, finish_reason: 'tool_calls' }] },
])
function provider(replies: (() => Response)[]) {
  const sent: any[] = []
  return { sent, fetch: async (_url: string, init: any) => { sent.push(JSON.parse(init.body)); const next = replies.shift(); assert.ok(next, 'unexpected call'); return next() } }
}
const base = { provider: { baseUrl: 'https://example.test/v1', apiKey: 'k', model: 'm' }, signal: new AbortController().signal }
const echo: Tool = { def: { name: 'echo', description: 'Echo', parameters: { type: 'object' } }, run: async (args) => ({ result: { said: args.text }, file: { kind: 'created', name: 'a.txt' } }) }

test('streams words, runs a tool whose call arrives in pieces, and goes round again', async () => {
  const fake = provider([() => callTool('echo', '{"text":"hello"}'), () => words('All ', 'done.')])
  const events: any[] = []
  const done = await runAgent({ ...base, fetch: fake.fetch, messages: [{ role: 'user', content: 'Hi' }], tools: [echo], onEvent: (e) => events.push(e), approve: async () => true })
  assert.equal(done.content, 'All done.')
  assert.equal(done.files.length, 1)
  const toolMessage = fake.sent[1].messages.at(-1)
  assert.equal(toolMessage.role, 'tool')
  assert.deepEqual(JSON.parse(toolMessage.content), { said: 'hello' })
  assert.deepEqual(events.filter((e) => e.type === 'delta').map((e) => e.text), ['All ', 'done.'])
})

test('an action needs a tap: refused, the tool does not run', async () => {
  let ran = false
  const risky: Tool = { ...echo, run: async () => { ran = true; return { result: 'sent' } }, approval: () => ({ title: 'Send email', detail: 'to Sam' }) }
  const fake = provider([() => callTool('echo', '{"text":"x"}'), () => words('Okay, not sent.')])
  const asked: any[] = []
  await runAgent({ ...base, fetch: fake.fetch, messages: [{ role: 'user', content: 'Send it' }], tools: [risky], onEvent: () => {}, approve: async (request) => { asked.push(request); return false } })
  assert.equal(ran, false)
  assert.deepEqual(asked, [{ title: 'Send email', detail: 'to Sam' }])
  assert.match(fake.sent[1].messages.at(-1).content, /did not allow/)
})

test('a provider that refuses tools is asked again without them', async () => {
  const fake = provider([() => new Response(JSON.stringify({ error: { message: 'tools are not supported' } }), { status: 400 }), () => words('Plain answer')])
  const done = await runAgent({ ...base, fetch: fake.fetch, messages: [{ role: 'user', content: 'Hi' }], tools: [echo], onEvent: () => {}, approve: async () => true })
  assert.equal(done.content, 'Plain answer')
  assert.ok(fake.sent[0].tools)
  assert.equal(fake.sent[1].tools, undefined)
})

test('words sent meanwhile join at the next step, even after a final answer', async () => {
  const items: string[] = []
  const inbox = { take: () => items.splice(0), waiting: () => items.length > 0 }
  const fake = provider([() => { items.push('Actually stop'); return words('Working.') }, () => words('Stopped.')])
  const done = await runAgent({ ...base, fetch: fake.fetch, messages: [{ role: 'user', content: 'Go' }], tools: [], onEvent: () => {}, approve: async () => true, inbox })
  assert.equal(done.content, 'Working.<next>Stopped.')
  assert.deepEqual(done.turns, [{ at: 8, text: 'Actually stop' }])
  assert.deepEqual(fake.sent[1].messages.slice(-2).map((m: any) => [m.role, m.content]), [['assistant', 'Working.'], ['user', 'Actually stop']])
})

test('the step cap stops a loop: the last round may not call tools', async () => {
  const fake = provider([() => callTool('echo', '{"text":"1"}'), () => callTool('echo', '{"text":"2"}'), () => words('Stopping here.')])
  const done = await runAgent({ ...base, fetch: fake.fetch, messages: [{ role: 'user', content: 'Loop' }], tools: [echo], onEvent: () => {}, approve: async () => true, maxSteps: 2 })
  assert.equal(fake.sent[2].tool_choice, 'none')
  assert.equal(done.content, 'Stopping here.')
})

test('a bad key gives a clear message', async () => {
  const fake = provider([() => new Response('{"error":{"message":"invalid"}}', { status: 401 })])
  await assert.rejects(() => runAgent({ ...base, fetch: fake.fetch, messages: [{ role: 'user', content: 'Hi' }], tools: [], onEvent: () => {}, approve: async () => true }), /did not accept the key/)
})

import { composioApproval, publicUrl, pageText } from '../src/local/safety'

test('reads go ahead; sends, deletes and unknown actions ask first', () => {
  assert.equal(composioApproval('COMPOSIO_MULTI_EXECUTE_TOOL', { tools: [{ tool_slug: 'GMAIL_FETCH_EMAILS', arguments: {} }, { tool_slug: 'GOOGLECALENDAR_LIST_EVENTS' }] }), null)
  assert.ok(composioApproval('COMPOSIO_MULTI_EXECUTE_TOOL', { tools: [{ tool_slug: 'GMAIL_SEND_EMAIL', arguments: { to: 'sam@example.com' } }] }))
  assert.ok(composioApproval('COMPOSIO_MULTI_EXECUTE_TOOL', { tools: [{ tool_slug: 'GMAIL_FETCH_EMAILS' }, { tool_slug: 'GMAIL_DELETE_MESSAGE' }] }))
  assert.ok(composioApproval('COMPOSIO_MULTI_EXECUTE_TOOL', { tools: [{ tool_slug: 'SLACK_GET_AND_POST' }] }))
  assert.ok(composioApproval('COMPOSIO_MULTI_EXECUTE_TOOL', {}))
  assert.equal(composioApproval('COMPOSIO_SEARCH_TOOLS', { queries: [] }), null)
  assert.ok(composioApproval('COMPOSIO_PROXY_EXECUTE', { method: 'POST', endpoint: '/x' }))
  assert.equal(composioApproval('COMPOSIO_MANAGE_CONNECTIONS', { toolkits: [{ name: 'gmail', action: 'list' }] }), null)
  assert.ok(composioApproval('COMPOSIO_MANAGE_CONNECTIONS', { toolkits: [{ name: 'gmail', action: 'remove' }] }))
  assert.ok(composioApproval('SOMETHING_NEW', {}))
})

test('only public https pages are read', () => {
  assert.equal(publicUrl('https://example.com/a'), 'https://example.com/a')
  for (const bad of ['http://example.com', 'https://localhost', 'https://192.168.1.1', 'https://10.0.0.2/x', 'https://172.20.1.1', 'https://127.0.0.1', 'https://[::1]/', 'https://router', 'https://nas.local', 'https://u:p@example.com', 'file:///etc/hosts']) {
    assert.throws(() => publicUrl(bad), undefined, bad)
  }
  assert.deepEqual(pageText('<title>Hi &amp; bye</title><script>x()</script><p>One</p><p>Two</p>'), { title: 'Hi & bye', text: 'Hi & bye One\n Two' })
})

import { splitAnswer } from '../src/local/shape'

test('an answer is saved as several messages, with words sent meanwhile and Bouse\'s emoji', () => {
  assert.deepEqual(splitAnswer('<react: 🎉> Congrats!<next>Here is the plan.'), [{ role: 'reaction', reaction: '🎉' }, { role: 'assistant', content: 'Congrats!' }, { role: 'assistant', content: 'Here is the plan.' }])
  assert.deepEqual(splitAnswer('Working.Okay, stopped.', [{ at: 8, text: 'stop' }]), [{ role: 'assistant', content: 'Working.' }, { role: 'user', content: 'stop' }, { role: 'assistant', content: 'Okay, stopped.' }])
  assert.equal(splitAnswer('a<next>b<next>c<next>d').length, 3)
  assert.deepEqual(splitAnswer('<react: 🦄> Hi'), [{ role: 'assistant', content: 'Hi' }])
})

test('words after a tool step start a new message', async () => {
  const both = () => sse([{ choices: [{ delta: { content: 'Looking.', tool_calls: [{ index: 0, id: 'c1', function: { name: 'echo', arguments: '{"text":"x"}' } }] }, finish_reason: 'tool_calls' }] }])
  const fake = provider([both, () => words('Found it.')])
  const done = await runAgent({ ...base, fetch: fake.fetch, messages: [{ role: 'user', content: 'Go' }], tools: [echo], onEvent: () => {}, approve: async () => true })
  assert.equal(done.content, 'Looking.<next>Found it.')
})
