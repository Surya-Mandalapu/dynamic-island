import { useEffect, useState } from 'react'

/**
 * Low-CPU clock hook that updates every 15s (aligned near minute boundaries)
 * so the idle Dynamic Island burns virtually zero CPU cycles.
 */
export function useClock(): Date {
  const [now, setNow] = useState<Date>(() => new Date())

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>

    const schedule = () => {
      const current = new Date()
      setNow(current)
      // Align next tick close to the next 15s mark
      const msUntilNext = 15000 - ((current.getSeconds() % 15) * 1000 + current.getMilliseconds())
      timer = setTimeout(schedule, Math.max(500, msUntilNext))
    }

    schedule()
    return () => clearTimeout(timer)
  }, [])

  return now
}
