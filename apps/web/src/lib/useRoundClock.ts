import { useEffect, useState } from 'react'
import type { PrivateRoundState } from '@draw-off/shared'
import { remainingDrawingSeconds } from './drawingClock'

export function useRoundClock(round: PrivateRoundState | null): number | null {
  const [clock, setClock] = useState<{ snapshot: PrivateRoundState; seconds: number } | null>(null)
  useEffect(() => {
    if (!round || round.phase === 'review' || round.phase === 'review-ended' || round.phase === 'results') return
    const receivedAt = performance.now()
    const tick = () => setClock({
      snapshot: round,
      seconds: remainingDrawingSeconds(round.phase === 'voting' ? round.votingDeadline! : round.phase === 'guessing' ? round.guessingDeadline! : round.deadline, round.serverTime, performance.now() - receivedAt),
    })
    const firstTick = setTimeout(tick, 0)
    const interval = setInterval(tick, 200)
    document.addEventListener('visibilitychange', tick)
    window.addEventListener('focus', tick)
    return () => {
      clearTimeout(firstTick)
      clearInterval(interval)
      document.removeEventListener('visibilitychange', tick)
      window.removeEventListener('focus', tick)
    }
  }, [round])
  if (round?.phase === 'drawing-ended' || round?.phase === 'guessing-ended' || round?.phase === 'voting-ended' || round?.phase === 'review' || round?.phase === 'review-ended' || round?.phase === 'results') return 0
  return round && clock?.snapshot === round ? clock.seconds : null
}
