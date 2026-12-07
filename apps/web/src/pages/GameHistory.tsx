import { useEffect, useState } from 'react'
import type { GameOutcome, RoundResults } from '@draw-off/shared'
import { SERVER_URL } from '../lib/socket'
import { rememberHistoryAccess, storedHistoryAccess, validHistoryAccess } from '../lib/historyAccess'
import GameHistoryActions from '../components/GameHistoryActions'
import Button from '../components/ui/Button'
import Card from '../components/ui/Card'

interface SavedGame { id: string; roomCode: string; finishedAt: string; outcome: GameOutcome; rounds: { roundNumber: number }[] }

export default function GameHistory() {
  const [access] = useState(() => {
    const [, gameId, accessToken] = window.location.hash.split('/')
    const incoming = { gameId, accessToken }
    return validHistoryAccess(incoming) ? incoming : storedHistoryAccess().find(value => value.gameId === gameId) ?? null
  })
  const [game, setGame] = useState<SavedGame | null>(null)
  const [round, setRound] = useState<RoundResults | null>(null)
  const [roundNumber, setRoundNumber] = useState(0)
  const [error, setError] = useState('')
  const [retry, setRetry] = useState(0)

  useEffect(() => {
    if (!access) return
    rememberHistoryAccess(access)
    // The fragment carries the private token on first open; remove it from the address bar.
    window.history.replaceState(null, '', `/#history/${access.gameId}`)
    const controller = new AbortController()
    fetch(`${SERVER_URL}/api/history/${access.gameId}`, { headers: { Authorization: `Bearer ${access.accessToken}` },
      cache: 'no-store', signal: controller.signal }).then(async response => {
      if (!response.ok) throw new Error('unavailable')
      const saved = await response.json() as SavedGame
      if (controller.signal.aborted) return
      setGame(saved)
      setRoundNumber(saved.rounds.at(-1)?.roundNumber ?? 0)
    }).catch(() => {
      if (!controller.signal.aborted) setError('Saved game unavailable. It may still be in progress or waiting to be saved, or the private link may be invalid.')
    })
    return () => controller.abort()
  }, [access, retry])

  useEffect(() => {
    if (!access || !roundNumber) return
    const controller = new AbortController()
    fetch(`${SERVER_URL}/api/history/${access.gameId}/rounds/${roundNumber}`, {
      headers: { Authorization: `Bearer ${access.accessToken}` }, cache: 'no-store', signal: controller.signal,
    }).then(async response => {
      if (!response.ok) throw new Error('unavailable')
      const saved = await response.json() as { results: RoundResults }
      if (!controller.signal.aborted) setRound(saved.results)
    }).catch(() => { if (!controller.signal.aborted) setError('This saved round could not be loaded. Please retry.') })
    return () => controller.abort()
  }, [access, roundNumber, retry])

  return <main className="min-h-screen bg-game-bg px-4 py-8 text-game-text"><div className="mx-auto max-w-3xl space-y-5">
    <h1 className="text-3xl font-bold">Saved game history</h1>
    <Button variant="secondary" onClick={() => { window.location.hash = '' }}>Back to game</Button>
    {!access ? <Card><p>Open your private history link, or choose a game saved in this tab.</p>
      {storedHistoryAccess().map(saved => <Button key={saved.gameId} variant="secondary" fullWidth onClick={() => {
        window.location.hash = `history/${saved.gameId}`
      }}>Open saved game {saved.gameId.slice(0, 8)}</Button>)}
    </Card> : <>
      <GameHistoryActions access={access} />
      {error && <p role="alert">{error}</p>}
      <Button variant="secondary" onClick={() => { setError(''); setRetry(value => value + 1) }}>Refresh saved results</Button>
      {!game && !error && <p role="status">Loading saved game…</p>}
      {game && <Card><h2 className="text-xl font-bold">Room {game.roomCode}</h2>
        <p>{new Date(game.finishedAt).toLocaleString()}</p>
        <p>{game.outcome.stage === 'no-winner' ? 'Game ended without a winner.' : 'Final game results'}</p>
        <label className="mt-4 block" htmlFor="history-round">Round</label>
        <select id="history-round" value={roundNumber} className="rounded-lg bg-game-bg p-3" onChange={event => {
          setRound(null); setError(''); setRoundNumber(Number(event.target.value))
        }}>{game.rounds.map(value => <option key={value.roundNumber} value={value.roundNumber}>Round {value.roundNumber}</option>)}</select>
      </Card>}
      {round && <>
        <Card><h2 className="text-xl font-bold">Scores after round {round.roundNumber}</h2>
          <ul>{round.players.map(player => <li key={player.playerId}>
            {player.displayName}: {player.cumulativeTotal} points{game?.outcome.winnerId === player.playerId ? ' — Winner' : ''}
          </li>)}</ul>
        </Card>
        {round.drawings.map(drawing => <Card key={drawing.drawingId}>
          <h3 className="font-bold">{drawing.artistName}: {drawing.prompt}</h3>
          {drawing.image ? <img src={drawing.image} alt={`Drawing by ${drawing.artistName}`} className="mt-3 w-full rounded-lg bg-white" /> : <p>No drawing submitted.</p>}
          <p>Guess: {drawing.answer ?? 'No guess submitted'} ({drawing.outcome})</p>
          <p>Guessing: {drawing.guesserPoints}; drawing: {drawing.artistPoints}; votes: {drawing.voteCount}</p>
        </Card>)}
      </>}
    </>}
  </div></main>
}
