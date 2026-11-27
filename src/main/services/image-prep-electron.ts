import { nativeImage } from 'electron'
import { PROVIDER_JPEG_QUALITY } from '../../shared/identify'
import { AppError } from '../../shared/result'
import { fitWithin } from './image-prep'
import type { ImagePreparer } from './image-prep'

/** Production preparer. Electron's image API is not available under Node, so tests use a fake. */
export function createNativeImagePreparer(): ImagePreparer {
  return {
    prepare(original) {
      const image = nativeImage.createFromBuffer(Buffer.from(original))
      if (image.isEmpty()) {
        throw new AppError('validation', 'No se pudo leer la imagen.')
      }
      const { width, height } = image.getSize()
      const target = fitWithin(width, height)
      const resized =
        target.width === width && target.height === height
          ? image
          : image.resize({ width: target.width, height: target.height, quality: 'best' })
      return {
        bytes: resized.toJPEG(PROVIDER_JPEG_QUALITY),
        mediaType: 'image/jpeg',
        width: target.width,
        height: target.height
      }
    }
  }
}
