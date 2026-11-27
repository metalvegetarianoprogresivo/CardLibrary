import { createOrMergeCard } from '../db/cards'
import type { Db } from '../db/database'
import type { ImageStore } from '../db/images'
import type { ScanSaveRequest, ScanSaveResult } from '../../shared/identify'
import { assertJpeg } from './image-prep'

/**
 * Saves a reviewed card with its full-resolution capture. Main picks the file name, writes the
 * file first so the row never points at nothing, and removes it again if it is not kept or if
 * anything fails afterwards.
 */
export function saveScannedCard(
  deps: { db: Db; images: ImageStore },
  request: { card: Omit<ScanSaveRequest['card'], 'image_path'>; image: Uint8Array }
): ScanSaveResult {
  const { db, images } = deps
  assertJpeg(request.image)

  const imagePath = images.save(Buffer.from(request.image), 'jpg')
  try {
    const { card, merged, imageKept } = createOrMergeCard(db, {
      ...request.card,
      image_path: imagePath
    })
    if (!imageKept) images.delete(imagePath)
    return { card, merged }
  } catch (error) {
    try {
      images.delete(imagePath)
    } catch {
      // The original failure is the one worth reporting.
    }
    throw error
  }
}
