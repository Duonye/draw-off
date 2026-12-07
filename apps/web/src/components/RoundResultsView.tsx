import type { RoomInfo, RoundResults } from '@draw-off/shared'
import LeaveRoomButton from './LeaveRoomButton'
import Card from './ui/Card'
import NextRoundControl from './NextRoundControl'
import GameHistoryActions from './GameHistoryActions'
import type { HistoryAccess } from '../lib/historyAccess'

export default function RoundResultsView({ room, results, playerId, snapshotTime, connectionWarning, error, onLeave, historyAccess }: {
  room: RoomInfo; results: RoundResults | null; playerId: string | null; snapshotTime: number; connectionWarning: string | null; error: string; onLeave: () => void; historyAccess?: HistoryAccess
}) {
  const final = room.status === 'finished'
  const winner = results?.players.find((player) => player.playerId === room.outcome.winnerId)
  const contenders = results?.players.filter((player) => room.outcome.contenderIds.includes(player.playerId)) ?? []
  const suddenDeath = room.outcome.stage === 'sudden-death'
  return <main className="min-h-screen bg-game-bg px-4 py-8 text-game-text">
    <div className="mx-auto max-w-3xl space-y-6">
      <header className="flex items-center justify-between"><h1 className="text-xl font-extrabold">🎨 Draw Off!</h1><span>Room {room.code}</span></header>
      {connectionWarning && <p role="status" className="rounded-xl border border-amber-400/40 p-4 text-amber-400">{connectionWarning} Player membership labels may be outdated until restoration.</p>}
      <h2 className="text-3xl font-bold">{final ? 'Final standings' : 'Round results'}</h2>
      {!results ? <Card><p role="status">Restoring finalized round results…</p></Card> : <>
        <p>{results.roundNumber > (room.round?.totalRounds ?? 5) ? `Sudden-death round ${results.roundNumber - (room.round?.totalRounds ?? 5)}` : `Round ${results.roundNumber} of ${room.round?.totalRounds}`}</p>
        {results.scoringMode === 'guessing-only' && <p className="text-game-secondary">Two-player sudden death: only guessing points are awarded. Drawing rewards and creativity voting are disabled.</p>}
        {final && <Card>
          {winner ? <p role="status" className="text-xl font-bold">Winner: {winner.displayName} · {winner.cumulativeTotal} points</p>
            : <p role="status" className="text-xl font-bold">Game ended without a winner. All tie-breaker contenders have left.</p>}
        </Card>}
        {suddenDeath && <Card><h3 className="text-xl font-bold">Sudden death</h3><p className="mt-2">Contenders: {contenders.map((player) => player.displayName).join(', ')}.</p><p className="mt-2 text-sm text-game-muted">Everyone remaining plays. Only the original tied contenders can win. A unique leader among them wins after the next round; ties continue.</p></Card>}
        <Card>
          <h3 className="mb-3 text-xl font-bold">Cumulative leaderboard</h3>
          <p className="mb-3 text-sm text-game-muted">Guess, Draw and Votes show this round’s points. Total includes all completed rounds. Equal totals share a rank.</p>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead><tr>{['Rank', 'Player', 'Guess', 'Draw', 'Votes', 'Round', 'Total'].map((label) => <th key={label} scope="col" className="p-2">{label}</th>)}</tr></thead>
              <tbody>{results.players.map((player) => <tr key={player.playerId} className="border-t border-slate-600">
                <td className="p-2">{player.rank}</td><th scope="row" className="p-2">{player.displayName}{player.hasLeft ? ' · Left' : suddenDeath && room.outcome.contenderIds.includes(player.playerId) ? ' · Contender' : ''}</th>
                <td className="p-2">{player.guessingPoints}</td><td className="p-2">{player.drawingPoints}</td><td className="p-2">{player.creativityPoints}</td><td className="p-2">{player.roundTotal}</td><td className="p-2 font-bold">{player.cumulativeTotal}</td>
              </tr>)}</tbody>
            </table>
          </div>
        </Card>
        {!final && <NextRoundControl key={snapshotTime} room={room} playerId={playerId} disabled={connectionWarning !== null} />}
        <h3 className="text-2xl font-bold">Drawings and answers</h3>
        {results.drawings.map((drawing, index) => <Card key={drawing.drawingId}>
          <h4 className="text-lg font-bold">Drawing {index + 1} · {drawing.artistName}</h4>
          {drawing.image ? <img src={drawing.image} alt={`Drawing by ${drawing.artistName}`} width={800} height={600} className="mt-3 aspect-[4/3] w-full rounded-lg bg-white object-contain" />
            : <p className="mt-3 rounded-xl bg-game-bg p-4">No drawing received</p>}
          <p className="mt-3"><strong>Original prompt:</strong> {drawing.prompt}</p>
          <p className="mt-2"><strong>{drawing.guesserName ? `Guess by ${drawing.guesserName}:` : 'Guess:'}</strong> {drawing.answer ?? 'No accepted guess'}</p>
          <p className="mt-2"><strong>Outcome:</strong> {drawing.outcome === 'partial' ? 'Partially correct' : drawing.outcome === 'unavailable' ? 'Unavailable drawing or assignment' : drawing.outcome === 'missing' ? 'Missing guess' : drawing.outcome === 'correct' ? 'Correct' : 'Incorrect'}</p>
          {drawing.source !== 'none' && <p className="mt-2 text-sm text-game-muted">{drawing.source === 'host' ? `Host-reviewed by ${drawing.reviewerName}` : 'Automatically accepted'}</p>}
          <p className="mt-2">Guesser: +{drawing.guesserPoints} · Artist: +{drawing.artistPoints} · Creativity votes: {drawing.voteCount} (+{drawing.voteCount})</p>
        </Card>)}
      </>}
      {error && <p role="alert" className="text-game-coral">{error}</p>}
      {historyAccess && <GameHistoryActions access={historyAccess} />}
      <LeaveRoomButton onConfirm={onLeave} />
    </div>
  </main>
}
