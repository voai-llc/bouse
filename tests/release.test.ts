// Which release Bouse offers as an update. Run with: npx tsx --test tests/release.test.ts
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { isNewer, newerRelease } from '../src/release'

const apk = (url = 'https://github.com/voai-llc/bouse/releases/download/v1.6.0/Bouse-1.6.0.apk') => ({ name: 'Bouse-1.6.0.apk', size: 5, browser_download_url: url })
const latest = (more = {}) => ({ tag_name: 'v1.6.0', assets: [apk()], ...more })

test('versions are compared as numbers', () => {
  assert.deepEqual([isNewer('v1.10.0', '1.9.9'), isNewer('1.5.1', '1.5.1'), isNewer('1.5.0', '1.5.1'), isNewer('2.0.0', '1.99.0'), isNewer('next', '1.0.0'), isNewer('', '1.0.0')], [true, false, false, true, false, false])
})

test('only a newer, published release with an APK from Bouse itself is offered', () => {
  assert.deepEqual(newerRelease(latest(), '1.5.1'), { version: '1.6.0', url: apk().browser_download_url, size: 5 })
  for (const bad of [null, latest({ draft: true }), latest({ prerelease: true }), latest({ assets: [] }), latest({ assets: [apk('https://evil.example/Bouse-1.6.0.apk')] }), { message: 'API rate limit exceeded' }]) {
    assert.equal(newerRelease(bad, '1.5.1'), null)
  }
  assert.equal(newerRelease(latest(), '1.6.0'), null)
})
