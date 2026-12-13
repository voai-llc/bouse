// Choosing photos and files on the phone, and turning them into the upload.
import * as DocumentPicker from 'expo-document-picker'
import { File } from 'expo-file-system'
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator'
import * as ImagePicker from 'expo-image-picker'
import { IMAGE_EDGE, isImage, type PickedFile } from './attachments'

export type Source = 'photos' | 'camera' | 'files'

const fromImage = (asset: ImagePicker.ImagePickerAsset, index: number): PickedFile => ({
  uri: asset.uri,
  name: asset.fileName || `photo-${Date.now()}-${index + 1}.jpg`,
  size: asset.fileSize ?? -1,
  width: asset.width,
  height: asset.height,
})

export async function pickFiles(source: Source, room: number): Promise<PickedFile[]> {
  if (source === 'files') {
    const result = await DocumentPicker.getDocumentAsync({ multiple: true, copyToCacheDirectory: true, type: '*/*' })
    return result.canceled ? [] : result.assets.map((asset) => ({ uri: asset.uri, name: asset.name, size: asset.size ?? -1 }))
  }
  if (source === 'camera') {
    const permission = await ImagePicker.requestCameraPermissionsAsync()
    if (!permission.granted) throw new Error('Allow the camera in your phone settings to take a photo.')
    const result = await ImagePicker.launchCameraAsync({ mediaTypes: ['images'], quality: 0.9 })
    return result.canceled ? [] : result.assets.map(fromImage)
  }
  // The phone's own photo chooser, which needs no permission.
  const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsMultipleSelection: room > 1, selectionLimit: room, quality: 0.9 })
  return result.canceled ? [] : result.assets.map(fromImage)
}

// Large pictures are scaled down and saved as JPEG: faster to send and to read.
async function shrink(file: PickedFile) {
  let picture = await ImageManipulator.manipulate(file.uri).renderAsync()
  if (Math.max(picture.width, picture.height) > IMAGE_EDGE) {
    const size = picture.width >= picture.height ? { width: IMAGE_EDGE } : { height: IMAGE_EDGE }
    picture = await ImageManipulator.manipulate(file.uri).resize(size).renderAsync()
  }
  const saved = await picture.saveAsync({ format: SaveFormat.JPEG, compress: 0.85, base64: true })
  return { name: file.name.replace(/\.\w+$/, '') + '.jpg', data: saved.base64! }
}

/** Resolves with `[{ name, data }]`, where data is base64. */
export async function prepareFiles(files: PickedFile[]) {
  const ready: { name: string; data: string }[] = []
  // One at a time, so large pictures do not fill the phone's memory together.
  for (const file of files) {
    try {
      ready.push(isImage(file) ? await shrink(file) : { name: file.name, data: await new File(file.uri).base64() })
    } catch {
      throw Object.assign(new Error(`${file.name} could not be opened.`), { code: 'ATTACHMENT' })
    }
  }
  return ready
}
