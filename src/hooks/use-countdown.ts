import { useCallback, useEffect, useState } from 'react'

/**
 * Hitung mundur detik (mis. dari header `Retry-After` pada 429). `secondsLeft > 0` = aksi
 * ditahan; tampilkan angkanya agar user tahu kapan boleh mencoba lagi.
 */
export function useCountdown() {
  const [until, setUntil] = useState<number | null>(null)
  const [now, setNow] = useState(() => Date.now())

  useEffect(() => {
    if (until === null) return
    const id = setInterval(() => {
      const t = Date.now()
      setNow(t)
      if (t >= until) setUntil(null)
    }, 250)
    return () => {
      clearInterval(id)
    }
  }, [until])

  const start = useCallback((seconds: number) => {
    const t = Date.now()
    setNow(t)
    setUntil(t + seconds * 1000)
  }, [])

  const secondsLeft = until === null ? 0 : Math.max(0, Math.ceil((until - now) / 1000))
  return { secondsLeft, start }
}
