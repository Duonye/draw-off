import { useRef, useState } from 'react'
import type { RoomInfo } from '@draw-off/shared'
import { socket } from '../lib/socket'
import Button from './ui/Button'

export default function NextRoundControl({ room, playerId, disabled }: { room: RoomInfo; playerId: string | null; disabled: boolean }) {
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')
  const inFlight = useRef(false)
  const isHost = room.players.some((player) => player.id === playerId && player.isHost)
  const connected = room.players.filter((player) => player.isConnected).length
  const waiting = connected < 2 ? 'At least two connected players are needed for the next round.'
    : connected !== room.players.length ? 'Waiting for remaining players to reconnect.' : null
  function advance() {
    if (inFlight.current || disabled || waiting || !isHost || !socket.connected || !room.round) return
    inFlight.current = true
    setPending(true)
    setError('')
    socket.timeout(5000).emit('round:next', { roundNumber: room.round.number }, (timeout, response) => {
      if (timeout) {
        setError('Round confirmation was lost. Refresh or reconnect to restore the current round.')
        return
      }
      if (!response.success) {
        inFlight.current = false
        setPending(false)
        setError(response.error)
      }
    })
  }
  return <div className="space-y-3">
    {waiting && <p role="status">{waiting}</p>}
    {isHost ? <Button fullWidth disabled={disabled || pending || !!waiting} onClick={advance}>{pending ? 'Starting next round…' : room.outcome.stage === 'sudden-death' ? `Start sudden-death round ${(room.round?.number ?? 5) - (room.round?.totalRounds ?? 5) + 1}` : `Start round ${(room.round?.number ?? 0) + 1}`}</Button>
      : <p role="status">Waiting for the host to start the next round.</p>}
    {error && <p role="alert" className="text-game-coral">{error}</p>}
  </div>
}
