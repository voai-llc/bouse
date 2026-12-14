// Files and pictures in the account's cloud storage, saved to the phone only to
// be opened or shared.
import { Directory, File, Paths } from 'expo-file-system'
import * as Sharing from 'expo-sharing'
import { authHeaders, fileUrl } from './api'
import { madeFile } from './local/tools'
import { ownMode } from './own'

export async function shareCloudFile(name: string) {
  // With an own key, files are already on the phone.
  if (ownMode()) return shareLocalFile(madeFile(name).uri, name)
  const folder = new Directory(Paths.cache, 'bouse-files')
  folder.create({ idempotent: true, intermediates: true })
  const target = new File(folder, name.replace(/[\\/:*?"<>|]+/g, '_'))
  let saved: File
  try {
    saved = await File.downloadFileAsync(fileUrl(name), target, { headers: authHeaders(), idempotent: true })
  } catch {
    throw new Error(`${name} could not be downloaded.`)
  }
  await Sharing.shareAsync(saved.uri, { dialogTitle: name })
}

/** Writes text, such as a block of code, to a file and offers it to other apps. */
export async function shareText(name: string, text: string) {
  const folder = new Directory(Paths.cache, 'bouse-files')
  folder.create({ idempotent: true, intermediates: true })
  const target = new File(folder, name.replace(/[\\/:*?"<>|]+/g, '_'))
  target.create({ overwrite: true })
  target.write(text)
  await Sharing.shareAsync(target.uri, { dialogTitle: name })
}

/** Signing out removes what was downloaded. */
export function clearDownloads() {
  try {
    const folder = new Directory(Paths.cache, 'bouse-files')
    if (folder.exists) folder.delete()
  } catch { /* the phone clears its cache in time */ }
}

/** A file already on the phone, offered to other apps. */
export async function shareLocalFile(uri: string, name: string) {
  if (!new File(uri).exists) throw new Error(`${name} is no longer on this phone.`)
  await Sharing.shareAsync(uri, { dialogTitle: name })
}
