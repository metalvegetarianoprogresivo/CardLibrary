import { useEffect, useState } from 'react'

const REFRESH_MS = 60_000

/** The current time, refreshed each minute so relative labels such as price ages stay current. */
export function useNow(): number {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), REFRESH_MS)
    return () => window.clearInterval(id)
  }, [])
  return now
}
