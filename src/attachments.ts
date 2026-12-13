// What may be attached to a message. The same limits as the website and the
// server (backend AI_CHAT.md); the server checks them again.
const MB = 1024 * 1024
export const MAX_FILES = 5
export const IMAGE_EDGE = 1600
const IMAGE_BYTES = 20 * MB // before shrinking
const FILE_BYTES = 10 * MB
const TOTAL_BYTES = 15 * MB
const IMAGE_TYPES = /\.(png|jpe?g|gif|webp|heic|heif)$/i
const FILE_TYPES = /\.(pdf|docx|xlsx|pptx|txt|md|markdown|csv|tsv|json|xml|html?|svg|jsx?|mjs|cjs|tsx?|py|css|scss|ya?ml|sql|sh|ps1|bat|log|toml|ini|java|kt|swift|c|cpp|h|hpp|cs|go|rs|rb|php|lua|r|dart|vue|svelte)$/i

export type PickedFile = { uri: string; name: string; size: number; width?: number; height?: number }

export const isImage = (file: { name: string }) => IMAGE_TYPES.test(file.name)

/** A message explaining why these files cannot be sent, or '' if they can. */
export function checkFiles(files: PickedFile[]) {
  if (files.length > MAX_FILES) return `Attach up to ${MAX_FILES} files per message.`
  let total = 0
  for (const file of files) {
    if (!isImage(file) && !FILE_TYPES.test(file.name)) return `${file.name} is not a supported type. Use images, PDF, Word, Excel, PowerPoint or text and code files.`
    // A size of -1 means the phone did not say; the server still checks.
    if (file.size === 0) return `${file.name} is empty.`
    const limit = isImage(file) ? IMAGE_BYTES : FILE_BYTES
    if (file.size > limit) return `${file.name} is larger than ${limit / MB} MB.`
    // Pictures are shrunk before sending, so only documents count here.
    if (!isImage(file)) total += Math.max(0, file.size)
  }
  return total > TOTAL_BYTES ? `Documents may total up to ${TOTAL_BYTES / MB} MB per message.` : ''
}
