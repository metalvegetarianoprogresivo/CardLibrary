import { MAX_IMAGE_BYTES, MAX_PROVIDER_IMAGE_SIDE } from '../../shared/identify'
import { AppError } from '../../shared/result'

export interface PreparedImage {
  bytes: Uint8Array
  mediaType: 'image/jpeg'
  width: number
  height: number
}

/** Produces the downsized copy sent to a provider. The original bytes are never modified. */
export interface ImagePreparer {
  prepare(original: Uint8Array): PreparedImage
}

/** Checks the JPEG signature (FF D8 FF) and the size limit shared by identify and save. */
export function assertJpeg(bytes: Uint8Array): void {
  if (bytes.byteLength === 0) {
    throw new AppError('validation', 'La imagen está vacía.')
  }
  if (bytes.byteLength > MAX_IMAGE_BYTES) {
    throw new AppError('validation', 'La imagen es demasiado grande (máximo 20 MB).')
  }
  if (bytes.byteLength < 3 || bytes[0] !== 0xff || bytes[1] !== 0xd8 || bytes[2] !== 0xff) {
    throw new AppError('validation', 'La imagen debe estar en formato JPEG.')
  }
}

/** Scales so the longest side is at most `maxSide`, keeping the aspect ratio and never enlarging. */
export function fitWithin(
  width: number,
  height: number,
  maxSide: number = MAX_PROVIDER_IMAGE_SIDE
): { width: number; height: number } {
  const longest = Math.max(width, height)
  if (longest <= maxSide) return { width, height }
  const scale = maxSide / longest
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale))
  }
}
