import { useRef, useState } from 'react'
import type { PrivateReviewState, ReviewDecision } from '@draw-off/shared'
import { socket } from '../lib/socket'
import Button from './ui/Button'
import Card from './ui/Card'

export default function HostReview({ review, roundNumber, disabled }: {
  review: PrivateReviewState; roundNumber: number; disabled: boolean
}) {
  const [state, setState] = useState(review)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')
  const inFlight = useRef(false)
  const blocked = disabled || pending

  function decide(itemId: string, decision: ReviewDecision) {
    if (blocked || inFlight.current || !socket.connected) return
    inFlight.current = true
    setPending(true)
    setError('')
    socket.timeout(5000).emit('review:submit', { roundNumber, itemId, decision }, (timeout, response) => {
      if (timeout) {
        setError('Decision confirmation was lost. Refresh or reconnect to restore the locked decision.')
        return
      }
      inFlight.current = false
      setPending(false)
      if (response.success && response.review) setState(response.review)
      if (!response.success) setError(response.error)
    })
  }

  function finish() {
    if (blocked || inFlight.current || !socket.connected || state.items.some((item) => !item.decision)) return
    inFlight.current = true
    setPending(true)
    setError('')
    socket.timeout(5000).emit('review:finish', { roundNumber }, (timeout, response) => {
      if (timeout) {
        setError('Completion confirmation was lost. Refresh or reconnect to restore review status.')
        return
      }
      inFlight.current = false
      setPending(false)
      if (!response.success) setError(response.error)
    })
  }

  return <section aria-label="Private host review" className="space-y-4">
    <Card>
      <h2 className="text-xl font-bold">Review ambiguous guesses</h2>
      <p className="mt-2 text-sm text-game-muted">Correct: complete essential meaning, including equivalent wording or harmless spelling errors. Partially correct: a main subject or action is identified, but an essential detail is missing without contradiction. Incorrect: the meaning is missed or contradicted. Broad guesses for simple objects usually do not earn partial credit.</p>
      <p className="mt-2 text-sm text-game-muted">Your decisions lock when accepted. You may review your own guess. Other players cannot see this queue.</p>
      {state.items.length === 0 && <p role="status" className="mt-3">No ambiguous guesses need review. You can finish now.</p>}
    </Card>
    {state.items.map((item) => <Card key={item.id}>
      <p className="font-semibold">Drawing by {item.artistName} · Guess by {item.guesserName}</p>
      <img src={item.image} alt={`Drawing by ${item.artistName}`} width={800} height={600} className="mt-3 aspect-[4/3] w-full rounded-lg bg-white object-contain" />
      <p className="mt-3"><strong>Original prompt:</strong> {item.prompt}</p>
      <p className="mt-2"><strong>Submitted guess:</strong> {item.answer}</p>
      {item.decision ? <p role="status" className="mt-3">Locked decision: {item.decision === 'partial' ? 'Partially correct' : item.decision === 'correct' ? 'Correct' : 'Incorrect'}</p>
        : <div className="mt-4 flex flex-wrap gap-2">
          <Button disabled={blocked} onClick={() => decide(item.id, 'correct')}>Correct</Button>
          <Button disabled={blocked} variant="secondary" onClick={() => decide(item.id, 'partial')}>Partially correct</Button>
          <Button disabled={blocked} variant="secondary" onClick={() => decide(item.id, 'incorrect')}>Incorrect</Button>
        </div>}
    </Card>)}
    {error && <p role="alert" className="text-game-coral">{error}</p>}
    <Button disabled={blocked || state.items.some((item) => !item.decision)} fullWidth onClick={finish}>{pending ? 'Confirming…' : 'Finish review'}</Button>
  </section>
}
