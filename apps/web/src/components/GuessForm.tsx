import { useRef, useState } from 'react'
import type { PrivateGuessState, PrivateRoundState } from '@draw-off/shared'
import { GAME_CONFIG } from '@draw-off/shared'
import { socket } from '../lib/socket'
import Button from './ui/Button'
import Input from './ui/Input'
import Card from './ui/Card'

export default function GuessForm({ round, disabled, closed }: {
  round: PrivateRoundState; disabled: boolean; closed: boolean
}) {
  const [answer, setAnswer] = useState('')
  const [accepted, setAccepted] = useState<PrivateGuessState | null>(null)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')
  const inFlight = useRef(false)
  const guess = accepted?.status === 'submitted' ? accepted : round.guess
  const locked = guess?.status === 'submitted'
  const unavailable = !round.assignedDrawingId || guess?.status === 'unavailable'
  const blocked = disabled || closed || locked || unavailable || pending

  function submit(event: React.FormEvent) {
    event.preventDefault()
    if (blocked || inFlight.current || !socket.connected) return
    const trimmed = answer.trim()
    if (!trimmed || Array.from(trimmed).length > GAME_CONFIG.MAX_GUESS_LENGTH) {
      setError('Enter a guess between 1 and 200 characters.')
      return
    }
    inFlight.current = true
    setPending(true)
    setError('')
    socket.timeout(5000).emit('guess:submit', { roundNumber: round.roundNumber, answer: trimmed }, (timeout, response) => {
      if (timeout) {
        // Keep the form locked until a fresh server snapshot resolves acceptance.
        setError('Submission confirmation was lost. Refresh or reconnect to restore your accepted guess before trying again.')
        return
      }
      inFlight.current = false
      setPending(false)
      if (response.guess) setAccepted(response.guess)
      if (!response.success) setError(response.error)
    })
  }

  return <Card>
    <h2 className="mb-3 text-xl font-bold">Your private guess</h2>
    {locked ? <p role="status">Guess submitted and locked: <span className="font-semibold">{guess.answer}</span></p>
      : unavailable ? <p role="status">No guess can be submitted because your assigned drawing is unavailable.</p>
        : closed ? <p role="status">Guessing complete. No guess was received before the deadline.</p>
          : <form onSubmit={submit} className="space-y-3">
            <Input label="What does your assigned drawing show?" value={answer} onChange={(event) => setAnswer(event.target.value)} maxLength={400} disabled={blocked} fullWidth error={error} />
            <p className="text-sm text-game-muted">Up to 200 characters. Submit once to lock your answer. Other players cannot see it.</p>
            <Button type="submit" disabled={blocked}>{pending ? 'Confirming guess…' : 'Submit guess'}</Button>
          </form>}
    {error && (locked || unavailable || closed) && <p role="alert">{error}</p>}
  </Card>
}
