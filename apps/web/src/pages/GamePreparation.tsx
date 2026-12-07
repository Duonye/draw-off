import type { RoomInfo, PrivateRoundState, RoundGallery } from '@draw-off/shared'
import { GAME_CONFIG } from '@draw-off/shared'
import LeaveRoomButton from '../components/LeaveRoomButton'
import GameHistoryActions from '../components/GameHistoryActions'
import Card from '../components/ui/Card'
import DrawingCanvas from '../components/DrawingCanvas'
import { drawingDraftKey } from '../lib/drawingDraft'
import { useRoundClock } from '../lib/useRoundClock'
import DrawingGallery from '../components/DrawingGallery'
import GuessForm from '../components/GuessForm'
import VoteForm from '../components/VoteForm'
import HostReview from '../components/HostReview'
import RoundResultsView from '../components/RoundResultsView'

interface GamePreparationProps {
  room: RoomInfo
  privateRound: PrivateRoundState | null
  gallery: RoundGallery | null
  connectionWarning: string | null
  error: string
  onLeave: () => void
}

export default function GamePreparation({ room, privateRound, gallery, connectionWarning, error, onLeave }: GamePreparationProps) {
  const secondsRemaining = useRoundClock(privateRound)
  const ended = !!room.round && room.round.phase !== 'drawing'
  const guessing = room.round?.phase === 'guessing'
  const guessingComplete = ended && !guessing
  const voting = room.round?.phase === 'voting'
  const votingComplete = room.round?.phase === 'voting-ended'
  const reviewing = room.round?.phase === 'review'
  const reviewComplete = room.round?.phase === 'review-ended'
  const isHost = !!privateRound && room.players.some((player) => player.id === privateRound.playerId && player.isHost)
  const draftKey = privateRound
    ? drawingDraftKey(room.code, privateRound.playerId, privateRound.roundNumber)
    : null
  if (room.round?.phase === 'results') {
    return <RoundResultsView room={room} results={privateRound?.results ?? null} playerId={privateRound?.playerId ?? null} snapshotTime={privateRound?.serverTime ?? 0} connectionWarning={connectionWarning} error={error} onLeave={onLeave} historyAccess={privateRound?.historyAccess} />
  }
  return (
    <main className="min-h-screen bg-game-bg px-4 py-8 text-game-text">
      <div className="mx-auto max-w-xl space-y-6">
        <header className="flex items-center justify-between">
          <h1 className="text-xl font-extrabold">🎨 Draw Off!</h1>
          <span className="text-sm text-game-secondary">Room {room.code}</span>
        </header>
        {connectionWarning && (
          <div role="status" className="rounded-xl border border-amber-400/40 bg-amber-500/10 p-4 text-sm text-amber-400">
            <p>{connectionWarning}</p>
            <p className="mt-1">Player statuses may be outdated until your room session is restored.</p>
          </div>
        )}
        <Card>
          <h2 className="text-2xl font-bold">{reviewComplete ? 'Review complete' : reviewing ? 'Host review' : votingComplete ? 'Voting complete' : voting ? 'Vote for creativity' : guessingComplete ? 'Guessing complete' : guessing ? 'Guess the drawing' : ended ? 'Drawing complete' : 'Drawing round'}</h2>
          {room.round && (
            <p className="mt-3 text-game-secondary">{room.round.number > room.round.totalRounds ? `Sudden-death round ${room.round.number - room.round.totalRounds}` : `Round ${room.round.number} of ${room.round.totalRounds}`}</p>
          )}
          {room.round && room.round.number > room.round.totalRounds && <p className="mt-2 text-sm text-game-secondary">Only the original tied contenders can win. Two-player sudden-death rounds award guessing points only.</p>}
          {!reviewing && !reviewComplete && <p role="timer" aria-label={voting || votingComplete ? 'Voting time remaining' : ended ? 'Guessing time remaining' : 'Drawing time remaining'} className="mt-3 text-2xl font-bold text-game-accent">
            {votingComplete || (guessingComplete && !voting) ? 'Time is up' : secondsRemaining === null ? 'Syncing countdown…' : `${secondsRemaining}s remaining`}
          </p>}
          <div className="mt-4 rounded-xl bg-game-bg p-4">
            <h3 className="font-semibold">Your secret drawing prompt</h3>
            {privateRound ? (
              <>
                <p className="mt-2 text-xl font-bold">{privateRound.prompt}</p>
                <p className="mt-2 text-sm text-game-muted">Keep it secret. Other players receive their own prompts.</p>
              </>
            ) : (
              <p role="status" className="mt-2 text-game-muted">
                {connectionWarning ? 'Reconnect to restore your prompt.' : 'Waiting for your private prompt…'}
              </p>
            )}
          </div>
          <p className="mt-3">
            {ended
              ? reviewing || reviewComplete ? 'Submissions are locked. Only the host can access review details.' : voting ? `Answers are locked. You have ${GAME_CONFIG.VOTING_TIME_SECONDS} seconds to vote for creativity. Other players’ prompts remain secret.` : guessingComplete ? 'Answers and votes are locked. Original prompts remain secret.' : `Find your assigned drawing below and submit your private guess within ${GAME_CONFIG.GUESSING_TIME_SECONDS} seconds.`
              : secondsRemaining === 0
                ? 'Time is up. Waiting for server confirmation…'
                : `You have ${GAME_CONFIG.DRAWING_TIME_SECONDS} seconds. Submit early to lock your drawing, or the server will finalize its latest saved checkpoint when time expires.`}
          </p>
          <p className="mt-2 text-sm text-game-muted">Disconnection does not pause the countdown. Submissions must reach the server before the deadline.</p>
          <p className="mt-2 text-sm text-game-muted">New players cannot join this game. Existing players can reconnect during their grace period.</p>
          <ul className="mt-5 space-y-2">
            {room.players.map((player) => (
              <li key={player.id}>
                {player.displayName}{player.isHost ? ' · Host' : ''} · {player.isConnected ? 'Connected' : 'Reconnecting…'}
              </li>
            ))}
          </ul>
        </Card>
        {ended ? (
          gallery ? <DrawingGallery gallery={gallery} assignedDrawingId={privateRound?.assignedDrawingId ?? null} />
            : <Card><p role="status">Preparing the finalized drawing gallery…</p></Card>
        ) : <Card>
          {privateRound && draftKey ? (
            <DrawingCanvas
              key={draftKey}
              draftKey={draftKey}
              privateRound={privateRound}
              disabled={connectionWarning !== null || secondsRemaining === null}
              drawingClosed={ended || secondsRemaining === 0}
            />
          ) : <p role="status">Waiting for your private drawing state…</p>}
        </Card>}
        {reviewing && (isHost && privateRound?.review
          ? <HostReview key={`review:${draftKey}:${privateRound.serverTime}`} review={privateRound.review} roundNumber={privateRound.roundNumber} disabled={connectionWarning !== null} />
          : <Card><p role="status">{isHost ? 'Restoring your private review queue…' : 'Waiting for the host to review ambiguous guesses.'}</p></Card>)}
        {reviewComplete && <Card><p role="status">Review is complete. Other players’ prompts and answers remain private.</p></Card>}
        {(voting || votingComplete) && privateRound && gallery && <VoteForm key={`vote:${draftKey}:${privateRound.serverTime}`} round={privateRound} gallery={gallery} disabled={connectionWarning !== null || secondsRemaining === null || secondsRemaining === 0 || privateRound.phase !== 'voting'} closed={votingComplete} />}
        {ended && privateRound && <GuessForm key={`${draftKey}:${privateRound.serverTime}`} round={privateRound} disabled={connectionWarning !== null || secondsRemaining === null || secondsRemaining === 0 || privateRound.phase !== 'guessing'} closed={guessingComplete} />}
        {error && <p role="alert" className="text-sm text-game-coral">{error}</p>}
        {privateRound?.historyAccess && <GameHistoryActions access={privateRound.historyAccess} />}
        <LeaveRoomButton onConfirm={onLeave} />
      </div>
    </main>
  )
}
