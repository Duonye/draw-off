import type { DrawingResult, PrivateGuessState, PrivateReviewItem, PrivateVoteState, RoundResults, RoundScore } from '@draw-off/shared'
import type { StoredGuessEvaluation } from './answerEvaluation.js'

interface ScoringInput {
  guessingOnly?: boolean
  roomCode: string
  roundNumber: number
  gallery: {
    drawings: ReadonlyArray<{ id: string; ownerId: string; image: string | null }>
    assignments: ReadonlyMap<string, string>
  }
  prompts: ReadonlyMap<string, string>
  playerNames: ReadonlyMap<string, string>
  guesses: ReadonlyMap<string, PrivateGuessState>
  evaluations: ReadonlyMap<string, StoredGuessEvaluation>
  reviews: ReadonlyMap<string, PrivateReviewItem>
  votes: ReadonlyMap<string, PrivateVoteState>
  previousRounds: readonly RoundResults[]
}

export function calculateRoundResults(input: ScoringInput): RoundResults {
  if (input.previousRounds.some((round) => round.roundNumber === input.roundNumber)) throw new Error('Round already scored')
  const totals = new Map<string, number>()
  for (const round of input.previousRounds) {
    for (const player of round.players) totals.set(player.playerId, (totals.get(player.playerId) ?? 0) + player.roundTotal)
  }
  const scores = new Map<string, RoundScore>()
  for (const drawing of input.gallery.drawings) {
    scores.set(drawing.ownerId, {
      playerId: drawing.ownerId, displayName: input.playerNames.get(drawing.ownerId)!,
      guessingPoints: 0, drawingPoints: 0, creativityPoints: 0,
      roundTotal: 0, cumulativeTotal: 0, rank: 0, hasLeft: false,
    })
  }
  const drawings: DrawingResult[] = input.gallery.drawings.map((drawing) => {
    const guesserId = [...input.gallery.assignments].find(([, id]) => id === drawing.id)?.[0] ?? null
    const evaluation = guesserId ? input.evaluations.get(guesserId) : undefined
    if (guesserId && (!evaluation || evaluation.drawingId !== drawing.id || evaluation.ownerId !== drawing.ownerId)) throw new Error('Missing or inconsistent evaluation')
    let outcome: DrawingResult['outcome'] = evaluation?.result === 'needs-review' ? 'incorrect' : evaluation?.result ?? 'unavailable'
    let source: DrawingResult['source'] = outcome === 'correct' ? 'automatic' : 'none'
    let reviewerId: string | null = null
    if (evaluation?.result === 'needs-review') {
      const review = input.reviews.get(guesserId!)
      if (!review?.decision || !review.reviewerId) throw new Error('Unresolved host review')
      outcome = review.decision
      source = 'host'
      reviewerId = review.reviewerId
    }
    const points = outcome === 'correct' ? 2 : outcome === 'partial' ? 1 : 0
    if (points && (!guesserId || !scores.has(guesserId) || drawing.image === null)) throw new Error('Invalid scoring assignment')
    if (guesserId && scores.has(guesserId)) scores.get(guesserId)!.guessingPoints += points
    const artistPoints = input.guessingOnly ? 0 : points
    scores.get(drawing.ownerId)!.drawingPoints += artistPoints
    return {
      drawingId: drawing.id, image: drawing.image, prompt: input.prompts.get(drawing.ownerId)!,
      artistId: drawing.ownerId, artistName: input.playerNames.get(drawing.ownerId)!,
      guesserId, guesserName: guesserId ? input.playerNames.get(guesserId)! : null,
      answer: guesserId ? input.guesses.get(guesserId)?.answer ?? null : null,
      outcome, source, reviewerId,
      reviewerName: reviewerId ? input.playerNames.get(reviewerId)! : null,
      guesserPoints: points, artistPoints, voteCount: 0,
    }
  })
  for (const [voterId, vote] of input.votes) {
    if (vote.status !== 'submitted') continue
    const target = drawings.find((drawing) => drawing.drawingId === vote.drawingId)
    if (!scores.has(voterId) || !target?.image || target.artistId === voterId || drawings.length < 3) throw new Error('Invalid accepted vote')
    target.voteCount++
    scores.get(target.artistId)!.creativityPoints++
  }
  // Retain earlier participants in the cumulative leaderboard when later rosters differ.
  for (const round of input.previousRounds) {
    for (const prior of round.players) {
      if (!scores.has(prior.playerId)) scores.set(prior.playerId, { ...prior, guessingPoints: 0, drawingPoints: 0, creativityPoints: 0, roundTotal: 0 })
    }
  }
  const players = [...scores.values()]
  for (const player of players) {
    player.roundTotal = player.guessingPoints + player.drawingPoints + player.creativityPoints
    player.cumulativeTotal = (totals.get(player.playerId) ?? 0) + player.roundTotal
  }
  players.sort((a, b) => b.cumulativeTotal - a.cumulativeTotal)
  players.forEach((player, index) => { player.rank = index && player.cumulativeTotal === players[index - 1].cumulativeTotal ? players[index - 1].rank : index + 1 })
  return { scoringMode: input.guessingOnly ? 'guessing-only' : 'standard', roomCode: input.roomCode, roundNumber: input.roundNumber, players, drawings }
}
