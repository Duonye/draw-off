import { useRef, useState } from 'react'
import type { PrivateRoundState, PrivateVoteState, RoundGallery } from '@draw-off/shared'
import { socket } from '../lib/socket'
import Button from './ui/Button'
import Card from './ui/Card'

export default function VoteForm({ round, gallery, disabled, closed }: {
  round: PrivateRoundState; gallery: RoundGallery; disabled: boolean; closed: boolean
}) {
  const [selected, setSelected] = useState('')
  const [accepted, setAccepted] = useState<PrivateVoteState | null>(null)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')
  const inFlight = useRef(false)
  const vote = accepted?.status === 'submitted' ? accepted : round.vote
  const submitted = vote?.status === 'submitted'
  const blocked = disabled || closed || pending || submitted || vote?.status !== 'pending'
  const drawingNumber = gallery.drawings.findIndex((drawing) => drawing.id === vote?.drawingId) + 1

  function submit(event: React.FormEvent) {
    event.preventDefault()
    if (blocked || inFlight.current || !socket.connected || !round.eligibleVotingDrawingIds.includes(selected)) return
    inFlight.current = true
    setPending(true)
    setError('')
    socket.timeout(5000).emit('vote:submit', { roundNumber: round.roundNumber, drawingId: selected }, (timeout, response) => {
      if (timeout) {
        setError('Vote confirmation was lost. Refresh or reconnect to restore your accepted vote before trying again.')
        return
      }
      inFlight.current = false
      setPending(false)
      if (response.vote) setAccepted(response.vote)
      if (!response.success) setError(response.error)
    })
  }

  return <Card>
    <h2 className="mb-3 text-xl font-bold">Creativity vote</h2>
    <p className="mb-3 text-sm text-game-muted">Choose your favourite for creativity, humour or originality. You cannot vote for yourself or missing artwork.</p>
    {submitted ? <p role="status">Vote submitted and locked: Drawing {drawingNumber}.</p>
      : vote?.status === 'skipped' ? <p role="status">Creativity voting is skipped with fewer than three players in this round.</p>
        : vote?.status === 'unavailable' ? <p role="status">No other available drawing can receive your vote.</p>
          : closed ? <p role="status">Voting complete. No vote was received before the deadline.</p>
            : <form onSubmit={submit} className="space-y-3">
              <label className="block font-semibold" htmlFor="creativity-vote">Your favourite drawing</label>
              <select id="creativity-vote" value={selected} onChange={(event) => setSelected(event.target.value)} disabled={blocked} className="w-full rounded-xl border border-slate-600 bg-game-surface p-3 text-game-text">
                <option value="">Choose a drawing</option>
                {gallery.drawings.map((drawing, index) => round.eligibleVotingDrawingIds.includes(drawing.id)
                  ? <option key={drawing.id} value={drawing.id}>Drawing {index + 1}</option> : null)}
              </select>
              <Button type="submit" disabled={blocked || !selected}>{pending ? 'Confirming vote…' : 'Submit vote'}</Button>
            </form>}
    {error && <p role="alert" className="mt-3 text-game-coral">{error}</p>}
  </Card>
}
