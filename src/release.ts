// What counts as a newer Bouse: a GitHub release tagged vX.Y.Z with an .apk in it.
export type Release = { version: string; url: string; size: number }

// Only files from Bouse's own releases are downloaded.
const FROM = 'https://github.com/voai-llc/bouse/releases/download/'

const numbers = (version: string) => /^v?(\d+)\.(\d+)\.(\d+)$/.exec(version)?.slice(1).map(Number)

export function isNewer(found: string, current: string) {
  const a = numbers(found), b = numbers(current)
  if (!a || !b) return false
  const at = a.findIndex((part, index) => part !== b[index])
  return at >= 0 && a[at] > b[at]
}

/** The release to update to, from GitHub's answer for the latest one, or null. */
export function newerRelease(latest: any, current: string): Release | null {
  if (!latest || latest.draft || latest.prerelease || !isNewer(String(latest.tag_name || ''), current)) return null
  const apk = (latest.assets || []).find((asset: any) => /\.apk$/i.test(asset?.name) && String(asset.browser_download_url).startsWith(FROM))
  return apk ? { version: String(latest.tag_name).replace(/^v/, ''), url: apk.browser_download_url, size: apk.size } : null
}
