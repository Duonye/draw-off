import assert from 'node:assert/strict'
import { test } from 'node:test'
import { calculateRoundResults } from './scoring.js'

function fixture(): Parameters<typeof calculateRoundResults>[0] {
  return {
    roomCode: 'ABCDEF', roundNumber: 1,
    gallery: {
      drawings: ['A', 'B', 'C'].map((ownerId) => ({ id: `drawing-${ownerId}`, ownerId, image: `art-${ownerId}` })),
      assignments: new Map([['A', 'drawing-B'], ['B', 'drawing-C'], ['C', 'drawing-A']]),
    },
    prompts: new Map([['A', 'Prompt A'], ['B', 'Prompt B'], ['C', 'Prompt C']]),
    playerNames: new Map([['A', 'Alice'], ['B', 'Bob'], ['C', 'Carol']]),
    guesses: new Map(['A', 'B', 'C'].map((id) => [id, { answer: `answer-${id}`, status: 'submitted' }])),
    evaluations: new Map([
      ['A', { drawingId: 'drawing-B', ownerId: 'B', result: 'correct' }],
      ['B', { drawingId: 'drawing-C', ownerId: 'C', result: 'needs-review' }],
      ['C', { drawingId: 'drawing-A', ownerId: 'A', result: 'needs-review' }],
    ]),
    reviews: new Map([
      ['B', { id: 'B', image: 'art-C', prompt: 'Prompt C', answer: 'answer-B', artistName: 'Carol', guesserName: 'Bob', decision: 'partial', reviewerId: 'A' }],
      ['C', { id: 'C', image: 'art-A', prompt: 'Prompt A', answer: 'answer-C', artistName: 'Alice', guesserName: 'Carol', decision: 'incorrect', reviewerId: 'A' }],
    ]),
    votes: new Map([
      ['A', { drawingId: 'drawing-B', status: 'submitted' }],
      ['B', { drawingId: 'drawing-A', status: 'submitted' }],
      ['C', { drawingId: 'drawing-B', status: 'submitted' }],
    ]),
    previousRounds: [],
  }
}

test('automatic/reviewed awards and multiple creativity votes produce an attributable breakdown', () => {
  const results = calculateRoundResults(fixture())
  assert.deepEqual(results.players.map((player) => [player.playerId, player.guessingPoints, player.drawingPoints, player.creativityPoints, player.roundTotal, player.cumulativeTotal, player.rank]), [
    ['B', 1, 2, 2, 5, 5, 1], ['A', 2, 0, 1, 3, 3, 2], ['C', 0, 1, 0, 1, 1, 3],
  ])
  assert.equal(results.drawings[1].source, 'automatic')
  assert.equal(results.drawings[1].voteCount, 2)
  assert.equal(results.drawings[2].source, 'host')
  assert.equal(results.drawings[2].reviewerName, 'Alice')
  assert.equal(results.drawings[2].reviewerId, 'A')
  assert.equal(results.drawings[2].guesserId, 'B')
  assert.equal(results.drawings[2].outcome, 'partial')
  assert.equal(results.drawings[0].outcome, 'incorrect')
  assert.equal(Object.hasOwn(results, 'votes'), false)
})

test('reviewed correct answers receive the same full rewards as automatic correct answers', () => {
  const input = fixture()
  const review = input.reviews.get('B')!
  input.reviews = new Map([['B', { ...review, decision: 'correct' }], ['C', input.reviews.get('C')!]])
  const result = calculateRoundResults(input)
  assert.equal(result.drawings[2].guesserPoints, 2)
  assert.equal(result.drawings[2].artistPoints, 2)
})

test('a missing own drawing does not cancel independently earned guessing points', () => {
  const input = fixture()
  input.gallery = { ...input.gallery, drawings: input.gallery.drawings.map((drawing) => drawing.ownerId === 'A' ? { ...drawing, image: null } : drawing) }
  input.evaluations = new Map([...input.evaluations].map(([id, evaluation]) => [id, id === 'C' ? { ...evaluation, result: 'unavailable' } : evaluation]))
  input.votes = new Map([...input.votes].filter(([id]) => id !== 'B'))
  const result = calculateRoundResults(input)
  assert.equal(result.players.find((player) => player.playerId === 'A')?.guessingPoints, 2)
  assert.equal(result.drawings[0].outcome, 'unavailable')
  assert.equal(result.drawings[0].artistPoints, 0)
})

test('two-player skipped voting and missing guesses yield no bonus and shared ranks', () => {
  const input = fixture()
  input.gallery = { drawings: input.gallery.drawings.slice(0, 2), assignments: new Map([['A', 'drawing-B'], ['B', 'drawing-A']]) }
  input.evaluations = new Map([['A', { drawingId: 'drawing-B', ownerId: 'B', result: 'correct' }], ['B', { drawingId: 'drawing-A', ownerId: 'A', result: 'missing' }]])
  input.guesses = new Map([['A', { answer: 'answer-A', status: 'submitted' }], ['B', { answer: null, status: 'missing' }]])
  input.votes = new Map([['A', { drawingId: null, status: 'skipped' }], ['B', { drawingId: null, status: 'skipped' }]])
  input.reviews = new Map()
  const result = calculateRoundResults(input)
  assert.deepEqual(result.players.map((player) => [player.roundTotal, player.rank, player.creativityPoints]), [[2, 1, 0], [2, 1, 0]])
  assert.equal(result.drawings[0].source, 'none')
})

test('cumulative totals sum each prior round once, never prior cumulative totals', () => {
  const input = fixture()
  const first = calculateRoundResults(input)
  const second = calculateRoundResults({ ...input, roundNumber: 2, previousRounds: [first] })
  const third = calculateRoundResults({ ...input, roundNumber: 3, previousRounds: [first, second] })
  assert.deepEqual(third.players.map((player) => player.cumulativeTotal), [15, 9, 3])
  assert.throws(() => calculateRoundResults({ ...input, previousRounds: [first] }), /already scored/)
  assert.equal(first.players[0].cumulativeTotal, 5)
})

test('tied totals share rank without an extra voting award or an implied tie-breaker', () => {
  const input = fixture()
  input.reviews = new Map([...input.reviews].map(([id, review]) => [id, { ...review, decision: 'correct' }]))
  input.votes = new Map([['A', { drawingId: 'drawing-B', status: 'submitted' }], ['C', { drawingId: 'drawing-A', status: 'submitted' }]])
  const result = calculateRoundResults(input)
  assert.deepEqual(result.players.map((player) => [player.cumulativeTotal, player.rank]), [[5, 1], [5, 1], [4, 3]])
  assert.equal(result.players.reduce((sum, player) => sum + player.creativityPoints, 0), 2)
})

test('incomplete reviews, inconsistent targets and invalid accepted votes cannot silently score', () => {
  const input = fixture()
  assert.throws(() => calculateRoundResults({ ...input, reviews: new Map() }), /Unresolved/)
  assert.throws(() => calculateRoundResults({ ...input, evaluations: new Map() }), /evaluation/)
  for (const drawingId of ['drawing-A', 'unknown']) {
    assert.throws(() => calculateRoundResults({ ...input, votes: new Map([['A', { drawingId, status: 'submitted' }]]) }), /Invalid accepted vote/)
  }
})
