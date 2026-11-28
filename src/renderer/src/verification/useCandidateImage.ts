import { useEffect, useState } from 'react'
import { unwrap } from '../api'

interface LoadedImage {
  forUrl: string
  src: string
}

/** The candidate's official image as a blob URL, or null while loading or when it cannot be shown. */
export function useCandidateImage(url: string | null): string | null {
  const [loaded, setLoaded] = useState<LoadedImage | null>(null)

  useEffect(() => {
    if (!url) return
    let cancelled = false
    let created: string | null = null
    window.api.catalog
      .previewImage({ requestId: crypto.randomUUID(), url })
      .then((result) => {
        const image = unwrap(result)
        if (cancelled) return
        created = URL.createObjectURL(new Blob([image.bytes], { type: image.contentType }))
        setLoaded({ forUrl: url, src: created })
      })
      .catch(() => undefined)
    return () => {
      cancelled = true
      if (created) URL.revokeObjectURL(created)
    }
  }, [url])

  return url !== null && loaded?.forUrl === url ? loaded.src : null
}
