import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { deflateSync } from 'node:zlib'
import { GAME_CONFIG } from '@draw-off/shared'
import { assignGuessingTargets } from './guessingAssignments.js'
import { test, type TestContext } from 'node:test'
import type { RoomResponse, RoomSuccessResponse } from '@draw-off/shared'
import {
  createRoom,
  getPublicRoom,
  getFinishedGameArchive,
  getPrivateRoundState,
  getRoundGallery,
  getRoundEvaluations,
  getRoundResults,
  isSocketInRoom,
  joinRoom,
  leaveRoom,
  reconnectRoom,
  registerSocketMembership,
  RECONNECT_GRACE_PERIOD_MS,
  startDisconnectGracePeriod,
  startRoom,
  nextRound,
  validateGameStart,
  updateDrawing,
  submitGuess,
  submitVote,
  submitReview,
  finishReview,
} from './rooms.js'

test('private guesses validate, lock, survive reconnect and never enter public snapshots', (t) => {
  t.mock.timers.enable({ apis: ['Date', 'setTimeout'], now: 1000 })
  const { host, hostSocket, addGuest } = setupRoom(t)
  const { guest, socket } = addGuest()
  startRoom(hostSocket)
  assert.equal(submitGuess(hostSocket, { roundNumber: 1, answer: 'early' }).success, false)
  updateDrawing(hostSocket, { roundNumber: 1, revision: 1, image: DRAWING }, true)
  updateDrawing(socket, { roundNumber: 1, revision: 1, image: OTHER_DRAWING }, true)
  t.mock.timers.tick(DRAWING_MS)
  assert.equal(getPrivateRoundState(socket)?.guessingDeadline, 1000 + DRAWING_MS + GUESSING_MS)
  for (const answer of ['', '   ', 'x'.repeat(201)]) {
    assert.equal(submitGuess(socket, { roundNumber: 1, answer }).success, false)
  }
  assert.equal(submitGuess(socket, { roundNumber: 2, answer: 'wrong round' }).success, false)
  assert.equal(submitGuess('unknown', { roundNumber: 1, answer: 'unauthorized' }).success, false)
  const request = { roundNumber: 1, answer: '  PRIVATE_ANSWER  ', playerId: host.playerId, assignedDrawingId: 'forged' }
  assert.equal(submitGuess(socket, request).success, true)
  assert.equal(submitGuess(socket, request).success, true)
  assert.equal(submitGuess(socket, { roundNumber: 1, answer: 'changed' }).success, false)
  assert.deepEqual(getPrivateRoundState(socket)?.guess, { answer: 'PRIVATE_ANSWER', status: 'submitted' })
  assert.equal(getPrivateRoundState(hostSocket)?.guess?.answer, null)
  assert.equal(JSON.stringify(getPublicRoom(host.room.code)).includes('PRIVATE_ANSWER'), false)
  assert.equal(JSON.stringify(getRoundGallery(hostSocket)).includes('PRIVATE_ANSWER'), false)
  const restored = randomUUID()
  assert.equal(reconnectRoom(restored, host.room.code, guest.playerId, guest.sessionToken).success, true)
  assert.equal(getPrivateRoundState(restored)?.guess?.answer, 'PRIVATE_ANSWER')
  assert.equal(submitGuess(socket, request).success, false)
  t.mock.timers.tick(GUESSING_MS - 1)
  assert.equal(getPublicRoom(host.room.code)?.round?.phase, 'guessing')
  t.mock.timers.tick(1)
  assert.equal(getPublicRoom(host.room.code)?.round?.phase, 'review')
  assert.deepEqual(getPrivateRoundState(hostSocket)?.guess, { answer: null, status: 'missing' })
  assert.equal(getPrivateRoundState(restored)?.guess?.answer, 'PRIVATE_ANSWER')
  assert.equal(submitGuess(restored, request).success, true)
  assert.equal(submitGuess(hostSocket, { roundNumber: 1, answer: 'late' }).success, false)
})

test('guess deadline is enforced when its callback is delayed and unavailable artwork cannot be guessed', (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: 1000 })
  const { hostSocket, addGuest } = setupRoom(t)
  const { socket } = addGuest()
  startRoom(hostSocket)
  updateDrawing(hostSocket, { roundNumber: 1, revision: 1, image: DRAWING }, true)
  t.mock.timers.tick(DRAWING_MS + 5000)
  assert.equal(getPrivateRoundState(socket)?.guessingDeadline, 6000 + DRAWING_MS + GUESSING_MS)
  assert.equal(getPrivateRoundState(hostSocket)?.guess?.status, 'unavailable')
  assert.equal(submitGuess(hostSocket, { roundNumber: 1, answer: 'no artwork' }).success, false)
  t.mock.timers.tick(GUESSING_MS)
  const result = submitGuess(socket, { roundNumber: 1, answer: 'late' })
  assert.equal(result.success, false)
  if (!result.success) assert.equal(result.code, 'expired')
  assert.equal(getPrivateRoundState(socket)?.guess?.status, 'missing')
})

test('one remaining player gets no guessing window', (t) => {
  t.mock.timers.enable({ apis: ['Date', 'setTimeout'], now: 1000 })
  const { hostSocket, addGuest } = setupRoom(t)
  const { socket } = addGuest()
  startRoom(hostSocket)
  leaveRoom(socket)
  t.mock.timers.tick(DRAWING_MS)
  assert.equal(getPrivateRoundState(hostSocket)?.phase, 'review')
  assert.equal(getPrivateRoundState(hostSocket)?.guessingDeadline, null)
})

test('all early guesses and a disconnect keep the original deadline; returned guesses are copies', (t) => {
  t.mock.timers.enable({ apis: ['Date', 'setTimeout'], now: 1000 })
  const { host, hostSocket, addGuest } = setupRoom(t)
  const { socket } = addGuest()
  const onPhaseChanged = t.mock.fn()
  startRoom(hostSocket, onPhaseChanged)
  updateDrawing(hostSocket, { roundNumber: 1, revision: 1, image: DRAWING }, true)
  updateDrawing(socket, { roundNumber: 1, revision: 1, image: OTHER_DRAWING }, true)
  t.mock.timers.tick(DRAWING_MS)
  const answer = '🎨'.repeat(200)
  const result = submitGuess(hostSocket, { roundNumber: 1, answer })
  assert.equal(result.success, true)
  if (result.success) result.guess.answer = 'mutated'
  assert.equal(getPrivateRoundState(hostSocket)?.guess?.answer, answer)
  assert.equal(submitGuess(socket, { roundNumber: 1, answer: '🎨'.repeat(201) }).success, false)
  assert.equal(submitGuess(socket, { roundNumber: 1, answer: 'accepted' }).success, true)
  startDisconnectGracePeriod(socket, () => {})
  t.mock.timers.tick(GUESSING_MS - 1)
  assert.equal(getPublicRoom(host.room.code)?.round?.phase, 'guessing')
  assert.equal(getPublicRoom(host.room.code)?.round?.guessingDeadline, 1000 + DRAWING_MS + GUESSING_MS)
  t.mock.timers.tick(1)
  assert.equal(getPublicRoom(host.room.code)?.round?.phase, 'review')
  assert.equal(onPhaseChanged.mock.callCount(), 2)
  t.mock.timers.tick(1)
  assert.equal(onPhaseChanged.mock.callCount(), 2)
})

const DRAWING_MS = GAME_CONFIG.DRAWING_TIME_SECONDS * 1000
const GUESSING_MS = GAME_CONFIG.GUESSING_TIME_SECONDS * 1000
const VOTING_MS = GAME_CONFIG.VOTING_TIME_SECONDS * 1000

function playAutomaticRound(t: TestContext, hostSocket: string, sockets: string[], voteTargets: number[] = [], finish = true) {
  const number = getPrivateRoundState(hostSocket)!.roundNumber
  const prompts = sockets.map((id) => getPrivateRoundState(id)!.prompt)
  for (const id of sockets) assert.equal(updateDrawing(id, { roundNumber: number, revision: 1, image: DRAWING }, true).success, true)
  t.mock.timers.tick(DRAWING_MS)
  const offset = 1 + ((number - 1) % (sockets.length - 1))
  sockets.forEach((id, index) => assert.equal(submitGuess(id, { roundNumber: number, answer: prompts[(index + offset) % sockets.length] }).success, true))
  t.mock.timers.tick(GUESSING_MS)
  if (sockets.length >= 3) {
    const drawings = getRoundGallery(hostSocket)!.drawings
    voteTargets.forEach((target, index) => {
      if (target >= 0) assert.equal(submitVote(sockets[index], { roundNumber: number, drawingId: drawings[target].id }).success, true)
    })
    t.mock.timers.tick(VOTING_MS)
  }
  if (finish) assert.equal(finishReview(hostSocket, { roundNumber: number }).success, true)
}

function suddenDeathFixture(t: TestContext, playerCount = 3) {
  t.mock.timers.enable({ apis: ['Date', 'setTimeout'], now: 1000 })
  const fixture = setupRoom(t)
  const first = fixture.addGuest('First guest')
  const second = playerCount === 3 ? fixture.addGuest('Second guest') : null
  const sockets = [fixture.hostSocket, first.socket, ...(second ? [second.socket] : [])]
  startRoom(fixture.hostSocket)
  for (let number = 1; number <= 5; number++) {
    playAutomaticRound(t, fixture.hostSocket, sockets, second ? [1, 0, -1] : [])
    if (number < 5) assert.equal(nextRound(fixture.hostSocket, { roundNumber: number }).success, true)
  }
  assert.equal(getPublicRoom(fixture.host.room.code)?.outcome.stage, 'sudden-death')
  return { ...fixture, first, second, sockets }
}

test('finished archives freeze revealed rounds without credentials and survive later membership changes', (t) => {
  const { host, hostSocket, first } = suddenDeathFixture(t, 2)
  assert.equal(getFinishedGameArchive(host.room.code), null)
  leaveRoom(first.socket)
  const archive = getFinishedGameArchive(host.room.code)!
  assert.equal(archive.rounds.length, 5)
  assert.equal(archive.outcome.winnerId, host.playerId)
  assert.equal(JSON.stringify(archive).includes(host.sessionToken), false)
  assert.equal(JSON.stringify(archive).includes(first.guest.sessionToken), false)
  assert.equal('gameId' in getPublicRoom(host.room.code)!, false)
  const saved = structuredClone(archive)
  archive.outcome.winnerId = 'changed'
  archive.rounds.length = 0
  t.mock.timers.tick(10_000)
  assert.deepEqual(getFinishedGameArchive(host.room.code), saved)
  assert.equal(isSocketInRoom(hostSocket), true)
})

test('sudden death repeats while original contenders tie and excludes a higher-scoring non-contender', (t) => {
  const { host, hostSocket, first, second, sockets } = suddenDeathFixture(t)
  assert.deepEqual(getPublicRoom(host.room.code)?.outcome.contenderIds, [host.playerId, first.guest.playerId])
  for (let number = 6; number <= 8; number++) {
    assert.equal(nextRound(hostSocket, { roundNumber: number - 1 }).success, true)
    assert.equal(nextRound(hostSocket, { roundNumber: number - 1 }).success, true)
    playAutomaticRound(t, hostSocket, sockets, [2, 2, -1])
    assert.equal(getPublicRoom(host.room.code)?.outcome.stage, 'sudden-death')
  }
  assert.equal(getRoundResults(hostSocket)?.players[0].playerId, second!.guest.playerId)
  assert.equal(nextRound(hostSocket, { roundNumber: 8 }).success, true)
  playAutomaticRound(t, hostSocket, sockets, [2, 2, 0])
  const room = getPublicRoom(host.room.code)!
  assert.equal(room.status, 'finished')
  assert.equal(room.outcome.winnerId, host.playerId)
  assert.notEqual(getRoundResults(hostSocket)?.players[0].playerId, room.outcome.winnerId)
  assert.equal(nextRound(hostSocket, { roundNumber: 9 }).success, false)
})

test('two-player sudden death skips voting and uses guessing points to break the symmetric scoring deadlock', (t) => {
  const { host, hostSocket, first, sockets } = suddenDeathFixture(t, 2)
  assert.equal(nextRound(hostSocket, { roundNumber: 5 }).success, true)
  playAutomaticRound(t, hostSocket, sockets)
  assert.equal(getRoundResults(hostSocket)?.scoringMode, 'guessing-only')
  assert.ok(getRoundResults(hostSocket)?.players.every((player) => player.drawingPoints === 0 && player.creativityPoints === 0 && player.cumulativeTotal === 22))
  assert.equal(getPublicRoom(host.room.code)?.outcome.stage, 'sudden-death')
  assert.equal(nextRound(hostSocket, { roundNumber: 6 }).success, true)
  const prompt = getPrivateRoundState(first.socket)!.prompt
  for (const id of sockets) updateDrawing(id, { roundNumber: 7, revision: 1, image: DRAWING }, true)
  t.mock.timers.tick(DRAWING_MS)
  submitGuess(hostSocket, { roundNumber: 7, answer: prompt })
  submitGuess(first.socket, { roundNumber: 7, answer: 'Unrelated answer' })
  t.mock.timers.tick(GUESSING_MS)
  assert.equal(getPrivateRoundState(hostSocket)?.vote?.status, 'skipped')
  submitReview(hostSocket, { roundNumber: 7, itemId: first.guest.playerId, decision: 'incorrect' })
  assert.equal(finishReview(hostSocket, { roundNumber: 7 }).success, true)
  assert.equal(getPublicRoom(host.room.code)?.outcome.winnerId, host.playerId)
  const restored = randomUUID()
  reconnectRoom(restored, host.room.code, first.guest.playerId, first.guest.sessionToken)
  assert.equal(getPrivateRoundState(restored)?.results?.players[0].cumulativeTotal, 24)
  assert.equal(finishReview(hostSocket, { roundNumber: 7 }).success, true)
  assert.equal(getRoundResults(hostSocket)?.players[0].cumulativeTotal, 24)
})

test('contender departure ends an active tie-breaker without scoring unfinished artwork', (t) => {
  const { host, hostSocket, first } = suddenDeathFixture(t)
  assert.equal(nextRound(hostSocket, { roundNumber: 5 }).success, true)
  leaveRoom(first.socket)
  const room = getPublicRoom(host.room.code)!
  assert.equal(room.status, 'finished')
  assert.equal(room.outcome.winnerId, host.playerId)
  assert.equal(room.round?.phase, 'results')
  assert.equal(getRoundResults(hostSocket)?.roundNumber, 5)
  assert.equal(getRoundResults(hostSocket)?.players.find((player) => player.playerId === host.playerId)?.cumulativeTotal, 25)
  t.mock.timers.tick(DRAWING_MS + GUESSING_MS + VOTING_MS)
  assert.equal(getRoundResults(hostSocket)?.roundNumber, 5)
  assert.equal(submitGuess(first.socket, { roundNumber: 6, answer: 'late' }).success, false)
})

test('temporary disconnect preserves contender eligibility until grace expiry and transfers the host', (t) => {
  const { host, hostSocket, first } = suddenDeathFixture(t)
  startDisconnectGracePeriod(hostSocket, () => {})
  t.mock.timers.tick(RECONNECT_GRACE_PERIOD_MS - 1)
  assert.equal(getPublicRoom(host.room.code)?.outcome.stage, 'sudden-death')
  assert.equal(nextRound(first.socket, { roundNumber: 5 }).success, false)
  t.mock.timers.tick(1)
  const room = getPublicRoom(host.room.code)!
  assert.equal(room.outcome.winnerId, first.guest.playerId)
  assert.equal(room.players.find((player) => player.isHost)?.id, first.guest.playerId)
  assert.equal(reconnectRoom(randomUUID(), host.room.code, host.playerId, host.sessionToken).success, false)
})

test('no winner is declared when both tied leaders have departed before tie-breaker eligibility is established', (t) => {
  t.mock.timers.enable({ apis: ['Date', 'setTimeout'], now: 1000 })
  const { host, hostSocket, addGuest } = setupRoom(t)
  const first = addGuest('First guest')
  const second = addGuest('Second guest')
  const sockets = [hostSocket, first.socket, second.socket]
  startRoom(hostSocket)
  for (let number = 1; number <= 5; number++) {
    playAutomaticRound(t, hostSocket, sockets, [1, 0, -1], number !== 5)
    if (number < 5) nextRound(hostSocket, { roundNumber: number })
  }
  leaveRoom(hostSocket)
  leaveRoom(first.socket)
  assert.equal(finishReview(second.socket, { roundNumber: 5 }).success, true)
  assert.equal(getPublicRoom(host.room.code)?.outcome.stage, 'no-winner')
  assert.equal(getPublicRoom(host.room.code)?.outcome.winnerId, null)
  assert.equal(getRoundResults(second.socket)?.players[0].cumulativeTotal, 25)
})

test('a unique normal-round leader finishes after five without entering sudden death', (t) => {
  t.mock.timers.enable({ apis: ['Date', 'setTimeout'], now: 1000 })
  const { host, hostSocket, addGuest } = setupRoom(t)
  const first = addGuest('First guest')
  const second = addGuest('Second guest')
  startRoom(hostSocket)
  for (let number = 1; number <= 5; number++) {
    playAutomaticRound(t, hostSocket, [hostSocket, first.socket, second.socket], [1, 0, 0])
    if (number < 5) nextRound(hostSocket, { roundNumber: number })
  }
  assert.equal(getPublicRoom(host.room.code)?.status, 'finished')
  assert.equal(getPublicRoom(host.room.code)?.outcome.winnerId, host.playerId)
  assert.equal(getRoundResults(hostSocket)?.players[0].cumulativeTotal, 30)
  assert.equal(nextRound(hostSocket, { roundNumber: 5 }).success, false)
})

test('non-contender departure preserves eligibility and selects guessing-only scoring for the remaining two-player round', (t) => {
  const { host, hostSocket, first, second } = suddenDeathFixture(t)
  leaveRoom(second!.socket)
  assert.equal(getPublicRoom(host.room.code)?.outcome.stage, 'sudden-death')
  assert.equal(nextRound(hostSocket, { roundNumber: 5 }).success, true)
  playAutomaticRound(t, hostSocket, [hostSocket, first.socket])
  assert.equal(getRoundResults(hostSocket)?.scoringMode, 'guessing-only')
  assert.equal(getPublicRoom(host.room.code)?.outcome.stage, 'sudden-death')
})

test('five rounds preserve scores, rotate assignments, reject stale writes and reach sudden death on a tie', (t) => {
  t.mock.timers.enable({ apis: ['Date', 'setTimeout'], now: 1000 })
  const { host, hostSocket, addGuest } = setupRoom(t)
  const first = addGuest('First guest')
  const second = addGuest('Second guest')
  const sockets = [hostSocket, first.socket, second.socket]
  const ids = [host.playerId, first.guest.playerId, second.guest.playerId]
  const previousTargets = new Map<string, string>()
  startRoom(hostSocket)
  assert.equal(nextRound(hostSocket, { roundNumber: 1 }).success, false)
  for (let number = 1; number <= GAME_CONFIG.TOTAL_ROUNDS; number++) {
    assert.equal(getPrivateRoundState(hostSocket)?.roundNumber, number)
    assert.equal(getPrivateRoundState(hostSocket)?.results, null)
    assert.equal(getPrivateRoundState(hostSocket)?.drawing.revision, 0)
    assert.equal(getRoundGallery(hostSocket), null)
    const prompts = sockets.map((id) => getPrivateRoundState(id)!.prompt)
    for (const id of sockets) updateDrawing(id, { roundNumber: number, revision: 1, image: DRAWING }, true)
    t.mock.timers.tick(DRAWING_MS)
    const offset = 1 + ((number - 1) % 2)
    for (let index = 0; index < sockets.length; index++) {
      const state = getPrivateRoundState(sockets[index])!
      if (number > 1) assert.notEqual(state.assignedDrawingId, previousTargets.get(sockets[index]))
      previousTargets.set(sockets[index], state.assignedDrawingId!)
      assert.equal(submitGuess(sockets[index], { roundNumber: number, answer: prompts[(index + offset) % 3] }).success, true)
    }
    t.mock.timers.tick(GUESSING_MS)
    t.mock.timers.tick(VOTING_MS)
    assert.equal(finishReview(hostSocket, { roundNumber: number }).success, true)
    const results = getRoundResults(hostSocket)!
    assert.ok(results.players.every((player) => player.cumulativeTotal === 4 * number))
    assert.ok(results.drawings.every((drawing, index) => drawing.guesserId === ids[(index - offset + 3) % 3]))
    if (number < GAME_CONFIG.TOTAL_ROUNDS) {
      assert.equal(nextRound(first.socket, { roundNumber: number }).success, false)
      assert.equal(nextRound(hostSocket, { roundNumber: number }).success, true)
      assert.equal(nextRound(hostSocket, { roundNumber: number }).success, true)
      assert.equal(getPrivateRoundState(hostSocket)?.roundNumber, number + 1)
      assert.equal(updateDrawing(hostSocket, { roundNumber: number, revision: 2, image: DRAWING }).success, false)
      assert.equal(submitGuess(hostSocket, { roundNumber: number, answer: 'late' }).success, false)
      assert.equal(submitVote(hostSocket, { roundNumber: number, drawingId: results.drawings[1].drawingId }).success, false)
      assert.equal(finishReview(hostSocket, { roundNumber: number }).success, false)
    }
  }
  assert.equal(getPublicRoom(host.room.code)?.status, 'playing')
  assert.equal(getPublicRoom(host.room.code)?.outcome.stage, 'sudden-death')
  assert.equal(finishReview(hostSocket, { roundNumber: 5 }).success, true)
  const restored = randomUUID()
  assert.equal(reconnectRoom(restored, host.room.code, first.guest.playerId, first.guest.sessionToken).success, true)
  assert.equal(getPrivateRoundState(restored)?.results?.players[0].cumulativeTotal, 20)
  assert.equal(nextRound(hostSocket, { roundNumber: 5 }).success, true)
})

test('round advancement waits for connected members and rejects a lone remaining host', (t) => {
  const { host, hostSocket, guest } = reviewFixture(t)
  for (const id of [host.playerId, guest.guest.playerId]) submitReview(hostSocket, { roundNumber: 1, itemId: id, decision: 'partial' })
  finishReview(hostSocket, { roundNumber: 1 })
  startDisconnectGracePeriod(guest.socket, () => {})
  assert.equal(nextRound(hostSocket, { roundNumber: 1 }).success, false)
  const restored = randomUUID()
  reconnectRoom(restored, host.room.code, guest.guest.playerId, guest.guest.sessionToken)
  leaveRoom(hostSocket)
  assert.equal(nextRound(restored, { roundNumber: 1 }).success, false)
})

test('new round rosters preserve departed scores and allow the successor host to advance', (t) => {
  t.mock.timers.enable({ apis: ['Date', 'setTimeout'], now: 1000 })
  const { host, hostSocket, addGuest } = setupRoom(t)
  const first = addGuest('First guest')
  const second = addGuest('Second guest')
  startRoom(hostSocket)
  for (const id of [hostSocket, first.socket, second.socket]) updateDrawing(id, { roundNumber: 1, revision: 1, image: DRAWING }, true)
  t.mock.timers.tick(DRAWING_MS)
  for (const id of [hostSocket, first.socket, second.socket]) submitGuess(id, { roundNumber: 1, answer: 'Needs review' })
  t.mock.timers.tick(GUESSING_MS)
  t.mock.timers.tick(VOTING_MS)
  for (const item of getPrivateRoundState(hostSocket)!.review!.items) submitReview(hostSocket, { roundNumber: 1, itemId: item.id, decision: 'partial' })
  finishReview(hostSocket, { roundNumber: 1 })
  leaveRoom(hostSocket)
  assert.equal(nextRound(hostSocket, { roundNumber: 1 }).success, false)
  assert.equal(nextRound(first.socket, { roundNumber: 1 }).success, true)
  assert.equal(getPrivateRoundState(first.socket)?.roundNumber, 2)
  t.mock.timers.tick(DRAWING_MS)
  t.mock.timers.tick(GUESSING_MS)
  assert.equal(getPrivateRoundState(first.socket)?.vote?.status, 'skipped')
  assert.equal(finishReview(first.socket, { roundNumber: 2 }).success, true)
  const result = getRoundResults(first.socket)!
  assert.equal(result.players.length, 3)
  assert.equal(result.players.find((player) => player.playerId === host.playerId)?.cumulativeTotal, 2)
  assert.equal(result.players.find((player) => player.playerId === host.playerId)?.hasLeft, true)
  assert.equal(result.drawings.length, 2)
})

function reviewFixture(t: TestContext) {
  t.mock.timers.enable({ apis: ['Date', 'setTimeout'], now: 1000 })
  const fixture = setupRoom(t)
  const guest = fixture.addGuest()
  const notify = t.mock.fn()
  startRoom(fixture.hostSocket, notify)
  for (const socketId of [fixture.hostSocket, guest.socket]) updateDrawing(socketId, { roundNumber: 1, revision: 1, image: DRAWING }, true)
  t.mock.timers.tick(DRAWING_MS)
  submitGuess(fixture.hostSocket, { roundNumber: 1, answer: 'Ambiguous host answer' })
  submitGuess(guest.socket, { roundNumber: 1, answer: 'Ambiguous guest answer' })
  t.mock.timers.tick(GUESSING_MS)
  return { ...fixture, guest, notify }
}

test('results stay private until resolved review finishes and repeated finishes cannot duplicate scores', (t) => {
  const { host, hostSocket, guest } = reviewFixture(t)
  assert.equal(getRoundResults(hostSocket), null)
  assert.equal(getRoundResults(guest.socket), null)
  assert.equal(getPrivateRoundState(hostSocket)?.results, null)
  assert.equal(finishReview(hostSocket, { roundNumber: 1 }).success, false)
  assert.equal(submitReview(hostSocket, { roundNumber: 1, itemId: host.playerId, decision: 'partial' }).success, true)
  assert.equal(submitReview(hostSocket, { roundNumber: 1, itemId: guest.guest.playerId, decision: 'correct' }).success, true)
  assert.equal(finishReview(hostSocket, { roundNumber: 1 }).success, true)
  const result = getRoundResults(guest.socket)!
  assert.deepEqual(result.players.map((player) => [player.roundTotal, player.cumulativeTotal, player.rank]), [[3, 3, 1], [3, 3, 1]])
  assert.ok(result.drawings.every((drawing) => drawing.source === 'host' && drawing.reviewerId === host.playerId))
  assert.equal(getRoundResults('outsider'), null)
  assert.equal(Object.hasOwn(getPublicRoom(host.room.code)!, 'results'), false)
  const serialized = JSON.stringify(result)
  assert.equal(serialized.includes(host.sessionToken), false)
  assert.equal(serialized.includes(guest.guest.sessionToken), false)
  assert.equal(Object.hasOwn(result, 'votes'), false)
  result.players[0].cumulativeTotal = 999
  result.drawings[0].prompt = 'mutated'
  assert.equal(finishReview(hostSocket, { roundNumber: 1 }).success, true)
  assert.equal(getRoundResults(hostSocket)?.players[0].cumulativeTotal, 3)
  assert.notEqual(getRoundResults(hostSocket)?.drawings[0].prompt, 'mutated')
  const restored = randomUUID()
  assert.equal(reconnectRoom(restored, host.room.code, guest.guest.playerId, guest.guest.sessionToken).success, true)
  assert.equal(getRoundResults(guest.socket), null)
  assert.deepEqual(getRoundResults(restored), getRoundResults(hostSocket))
  assert.deepEqual(getPrivateRoundState(restored)?.results, getRoundResults(restored))
  leaveRoom(hostSocket)
  assert.equal(getRoundResults(hostSocket), null)
  assert.equal(finishReview(restored, { roundNumber: 1 }).success, true)
  const afterTransfer = getRoundResults(restored)!
  assert.equal(afterTransfer.players.find((player) => player.playerId === host.playerId)?.hasLeft, true)
  assert.ok(afterTransfer.players.every((player) => player.cumulativeTotal === 3))
})

test('scoring retains departed artists and accepted votes while exposing no individual vote choices', (t) => {
  t.mock.timers.enable({ apis: ['Date', 'setTimeout'], now: 1000 })
  const { host, hostSocket, addGuest } = setupRoom(t)
  const first = addGuest('First guest')
  const second = addGuest('Second guest')
  startRoom(hostSocket)
  const hostPrompt = getPrivateRoundState(hostSocket)!.prompt
  for (const id of [hostSocket, first.socket, second.socket]) updateDrawing(id, { roundNumber: 1, revision: 1, image: DRAWING }, true)
  t.mock.timers.tick(DRAWING_MS)
  // Round-one cyclic assignments: second guest guesses the host's drawing.
  assert.equal(submitGuess(second.socket, { roundNumber: 1, answer: hostPrompt }).success, true)
  t.mock.timers.tick(GUESSING_MS)
  const hostDrawing = getPrivateRoundState(second.socket)!.assignedDrawingId!
  for (const id of [first.socket, second.socket]) assert.equal(submitVote(id, { roundNumber: 1, drawingId: hostDrawing }).success, true)
  leaveRoom(hostSocket)
  t.mock.timers.tick(VOTING_MS)
  assert.equal(getRoundResults(first.socket), null)
  assert.equal(finishReview(first.socket, { roundNumber: 1 }).success, true)
  const result = getRoundResults(first.socket)!
  const artist = result.players.find((player) => player.playerId === host.playerId)!
  assert.equal(artist.drawingPoints, 2)
  assert.equal(artist.creativityPoints, 2)
  assert.equal(artist.roundTotal, 4)
  assert.equal(artist.hasLeft, true)
  assert.equal(result.players.find((player) => player.playerId === second.guest.playerId)?.guessingPoints, 2)
  assert.equal(result.drawings.find((drawing) => drawing.artistId === host.playerId)?.voteCount, 2)
  assert.equal(getRoundResults(hostSocket), null)
  assert.equal(/"(?:votes|voterId|sessionToken)":/u.test(JSON.stringify(result)), false)
})

test('host review is private, accepts self-review, locks decisions and gates completion', (t) => {
  const { host, hostSocket, guest, notify } = reviewFixture(t)
  const initial = getPrivateRoundState(hostSocket)!
  assert.equal(initial.phase, 'review')
  assert.equal(initial.review?.items.length, 2)
  assert.equal(getPrivateRoundState(guest.socket)?.review, null)
  assert.equal(JSON.stringify(getPrivateRoundState(guest.socket)).includes(initial.prompt), false)
  for (const snapshot of [getPublicRoom(host.room.code), getRoundGallery(guest.socket)]) {
    assert.equal(JSON.stringify(snapshot).includes('Ambiguous'), false)
    assert.equal(JSON.stringify(snapshot).includes(initial.prompt), false)
    assert.equal(Object.hasOwn(snapshot!, 'review'), false)
  }
  const request = { roundNumber: 1, itemId: host.playerId, decision: 'partial' as const }
  const guestBeforeDecision = getPrivateRoundState(guest.socket)
  const notificationsBeforeDecision = notify.mock.callCount()
  for (const socketId of ['unknown', guest.socket]) {
    assert.equal(submitReview(socketId, request).success, false)
    assert.equal(finishReview(socketId, { roundNumber: 1 }).success, false)
  }
  for (const invalid of [null, { ...request, roundNumber: 2 }, { ...request, decision: 'invented' }, { ...request, itemId: 'unknown' }]) {
    assert.equal(submitReview(hostSocket, invalid).success, false)
  }
  assert.equal(finishReview(hostSocket, { roundNumber: 2 }).success, false)
  const incomplete = finishReview(hostSocket, { roundNumber: 1 })
  assert.equal(incomplete.success, false)
  if (!incomplete.success) assert.equal(incomplete.code, 'incomplete')
  const accepted = submitReview(hostSocket, { ...request, reviewerId: guest.guest.playerId })
  assert.equal(accepted.success, true)
  if (accepted.success) {
    assert.equal(accepted.review?.items.find((item) => item.id === host.playerId)?.reviewerId, host.playerId)
    accepted.review!.items[0].decision = 'incorrect'
  }
  assert.equal(getPrivateRoundState(hostSocket)?.review?.items.find((item) => item.id === host.playerId)?.decision, 'partial')
  assert.equal(submitReview(hostSocket, request).success, true)
  assert.deepEqual(getPrivateRoundState(guest.socket), guestBeforeDecision)
  assert.equal(notify.mock.callCount(), notificationsBeforeDecision)
  assert.equal(submitReview(hostSocket, { ...request, decision: 'correct' }).success, false)
  assert.equal(finishReview(hostSocket, { roundNumber: 1 }).success, false)
  assert.equal(submitReview(hostSocket, { roundNumber: 1, itemId: guest.guest.playerId, decision: 'incorrect' }).success, true)
  assert.equal(finishReview(hostSocket, { roundNumber: 1 }).success, true)
  assert.equal(getPublicRoom(host.room.code)?.round?.phase, 'results')
  assert.equal(getPrivateRoundState(guest.socket)?.review, null)
  assert.equal(finishReview(hostSocket, { roundNumber: 1 }).success, true)
  assert.equal(submitReview(hostSocket, request).success, true)
})

test('host refresh and ownership transfer preserve decisions, reviewer identity and departed names', (t) => {
  const { host, hostSocket, guest } = reviewFixture(t)
  const first = { roundNumber: 1, itemId: host.playerId, decision: 'correct' as const }
  assert.equal(submitReview(hostSocket, first).success, true)
  const restored = randomUUID()
  assert.equal(reconnectRoom(restored, host.room.code, host.playerId, host.sessionToken).success, true)
  assert.equal(submitReview(hostSocket, first).success, false)
  assert.equal(getPrivateRoundState(restored)?.review?.items.find((item) => item.id === host.playerId)?.decision, 'correct')
  leaveRoom(restored)
  const inherited = getPrivateRoundState(guest.socket)!.review!
  assert.equal(inherited.items.length, 2)
  assert.equal(inherited.items.find((item) => item.id === host.playerId)?.reviewerId, host.playerId)
  assert.ok(inherited.items.some((item) => item.artistName === 'Host'))
  assert.ok(inherited.items.some((item) => item.guesserName === 'Host'))
  assert.equal(submitReview(restored, first).success, false)
  assert.equal(submitReview(guest.socket, { roundNumber: 1, itemId: guest.guest.playerId, decision: 'partial' }).success, true)
  assert.equal(finishReview(guest.socket, { roundNumber: 1 }).success, true)
})

test('review waits through temporary host disconnect and transfers after grace expiry', (t) => {
  const { host, hostSocket, guest } = reviewFixture(t)
  startDisconnectGracePeriod(hostSocket, () => {})
  const request = { roundNumber: 1, itemId: host.playerId, decision: 'incorrect' as const }
  assert.equal(submitReview(hostSocket, request).success, false)
  assert.equal(submitReview(guest.socket, request).success, false)
  assert.equal(getPrivateRoundState(guest.socket)?.review, null)
  t.mock.timers.tick(RECONNECT_GRACE_PERIOD_MS - 1)
  assert.equal(getPublicRoom(host.room.code)?.round?.phase, 'review')
  assert.equal(getPrivateRoundState(guest.socket)?.review, null)
  t.mock.timers.tick(1)
  assert.equal(getPrivateRoundState(guest.socket)?.review?.items.length, 2)
  assert.equal(submitReview(guest.socket, request).success, true)
})

test('review cannot open before votes lock and automatic correct outcomes are protected', (t) => {
  t.mock.timers.enable({ apis: ['Date', 'setTimeout'], now: 1000 })
  const { host, hostSocket, addGuest } = setupRoom(t)
  const first = addGuest('First guest')
  const second = addGuest('Second guest')
  startRoom(hostSocket)
  const sockets = [hostSocket, first.socket, second.socket]
  const prompts = new Map(sockets.map((id) => [id, getPrivateRoundState(id)!.prompt]))
  for (const id of sockets) updateDrawing(id, { roundNumber: 1, revision: 1, image: DRAWING }, true)
  assert.equal(finishReview(hostSocket, { roundNumber: 1 }).success, false)
  t.mock.timers.tick(DRAWING_MS)
  // Assignments rotate host -> first guest in round one.
  submitGuess(hostSocket, { roundNumber: 1, answer: prompts.get(first.socket)! })
  submitGuess(first.socket, { roundNumber: 1, answer: 'Needs human review' })
  t.mock.timers.tick(GUESSING_MS)
  assert.equal(getPrivateRoundState(hostSocket)?.review, null)
  const decision = { roundNumber: 1, itemId: first.guest.playerId, decision: 'correct' as const }
  assert.equal(submitReview(hostSocket, decision).success, false)
  t.mock.timers.tick(VOTING_MS - 1)
  assert.equal(getPrivateRoundState(hostSocket)?.review, null)
  t.mock.timers.tick(1)
  const queue = getPrivateRoundState(hostSocket)!.review!
  assert.equal(queue.items.length, 1)
  assert.equal(queue.items[0].id, first.guest.playerId)
  for (const id of [host.playerId, second.guest.playerId]) {
    assert.equal(submitReview(hostSocket, { ...decision, itemId: id }).success, false)
  }
})

test('an empty review queue is immediately finishable without starting another round', (t) => {
  t.mock.timers.enable({ apis: ['Date', 'setTimeout'], now: 1000 })
  const { host, hostSocket, addGuest } = setupRoom(t)
  addGuest()
  startRoom(hostSocket)
  t.mock.timers.tick(DRAWING_MS)
  t.mock.timers.tick(GUESSING_MS)
  assert.deepEqual(getPrivateRoundState(hostSocket)?.review, { items: [] })
  assert.equal(finishReview(hostSocket, { roundNumber: 1 }).success, true)
  assert.equal(getPublicRoom(host.room.code)?.round?.number, 1)
  assert.equal(getPublicRoom(host.room.code)?.status, 'playing')
})

test('voting opens for three frozen participants, validates targets and keeps accepted votes private', (t) => {
  t.mock.timers.enable({ apis: ['Date', 'setTimeout'], now: 1000 })
  const { host, hostSocket, addGuest } = setupRoom(t)
  const guest = addGuest('Guest')
  const missing = addGuest('Missing drawing')
  startRoom(hostSocket)
  assert.equal(submitVote(hostSocket, { roundNumber: 1, drawingId: 'early' }).success, false)
  updateDrawing(hostSocket, { roundNumber: 1, revision: 1, image: DRAWING }, true)
  updateDrawing(guest.socket, { roundNumber: 1, revision: 1, image: OTHER_DRAWING }, true)
  t.mock.timers.tick(DRAWING_MS)
  assert.equal(getPrivateRoundState(hostSocket)?.vote, null)
  assert.deepEqual(getPrivateRoundState(hostSocket)?.eligibleVotingDrawingIds, [])
  t.mock.timers.tick(GUESSING_MS)
  const state = getPrivateRoundState(hostSocket)!
  assert.equal(state.phase, 'voting')
  assert.equal(state.votingDeadline, 1000 + DRAWING_MS + GUESSING_MS + VOTING_MS)
  const gallery = getRoundGallery(hostSocket)!
  const own = gallery.drawings.find((drawing) => drawing.image === DRAWING)!.id
  const target = gallery.drawings.find((drawing) => drawing.image === OTHER_DRAWING)!.id
  const unavailable = gallery.drawings.find((drawing) => drawing.image === null)!.id
  assert.deepEqual(state.eligibleVotingDrawingIds, [target])
  for (const request of [null, { roundNumber: 2, drawingId: target }, { roundNumber: 1, drawingId: own }, { roundNumber: 1, drawingId: unavailable }, { roundNumber: 1, drawingId: 'unknown' }]) {
    assert.equal(submitVote(hostSocket, request).success, false)
  }
  assert.equal(submitVote('unknown-socket', { roundNumber: 1, drawingId: target }).success, false)
  const response = submitVote(hostSocket, { roundNumber: 1, drawingId: target, playerId: guest.guest.playerId })
  assert.equal(response.success, true)
  if (response.success) response.vote.drawingId = 'mutated'
  assert.equal(submitVote(hostSocket, { roundNumber: 1, drawingId: target }).success, true)
  assert.equal(getPrivateRoundState(hostSocket)?.vote?.drawingId, target)
  assert.equal(getPrivateRoundState(guest.socket)?.vote?.drawingId, null)
  assert.equal(getPrivateRoundState(missing.socket)?.vote?.drawingId, null)
  assert.equal(/"(?:votes|vote|voteTotals|totals)":/u.test(JSON.stringify(getPublicRoom(host.room.code))), false)
  assert.equal(/"(?:votes|vote|voteTotals|totals)":/u.test(JSON.stringify(getRoundGallery(hostSocket))), false)
})

test('accepted votes lock, restore on reconnect, and remain idempotent after the deadline', (t) => {
  t.mock.timers.enable({ apis: ['Date', 'setTimeout'], now: 1000 })
  const { host, hostSocket, addGuest } = setupRoom(t)
  const first = addGuest('First guest')
  const second = addGuest('Second guest')
  const notify = t.mock.fn()
  startRoom(hostSocket, notify)
  for (const socketId of [hostSocket, first.socket, second.socket]) updateDrawing(socketId, { roundNumber: 1, revision: 1, image: DRAWING }, true)
  t.mock.timers.tick(DRAWING_MS)
  t.mock.timers.tick(GUESSING_MS)
  const state = getPrivateRoundState(first.socket)!
  const request = { roundNumber: 1, drawingId: state.eligibleVotingDrawingIds[0] }
  assert.equal(submitVote(first.socket, request).success, true)
  assert.equal(submitVote(first.socket, { ...request, drawingId: state.eligibleVotingDrawingIds[1] }).success, false)
  const restored = randomUUID()
  startDisconnectGracePeriod(first.socket, () => {})
  t.mock.timers.tick(5000)
  assert.equal(reconnectRoom(restored, host.room.code, first.guest.playerId, first.guest.sessionToken).success, true)
  assert.equal(getPrivateRoundState(restored)?.vote?.drawingId, request.drawingId)
  assert.equal(getPrivateRoundState(restored)?.votingDeadline, state.votingDeadline)
  assert.equal(submitVote(first.socket, request).success, false)
  t.mock.timers.tick(VOTING_MS - 5001)
  assert.equal(getPublicRoom(host.room.code)?.round?.phase, 'voting')
  t.mock.timers.tick(1)
  assert.equal(getPublicRoom(host.room.code)?.round?.phase, 'review')
  assert.equal(getPrivateRoundState(hostSocket)?.vote?.status, 'missing')
  assert.equal(submitVote(restored, request).success, true)
  assert.equal(submitVote(hostSocket, { roundNumber: 1, drawingId: getPrivateRoundState(hostSocket)!.eligibleVotingDrawingIds[0] }).success, false)
  assert.equal(notify.mock.callCount(), 3)
  t.mock.timers.tick(1000)
  assert.equal(notify.mock.callCount(), 3)
})

test('late votes fail even when the voting timer callback is delayed', (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: 1000 })
  const { hostSocket, addGuest } = setupRoom(t)
  const first = addGuest('First guest')
  addGuest('Second guest')
  startRoom(hostSocket)
  updateDrawing(hostSocket, { roundNumber: 1, revision: 1, image: DRAWING }, true)
  t.mock.timers.tick(DRAWING_MS)
  getPrivateRoundState(hostSocket)
  t.mock.timers.tick(GUESSING_MS)
  const guestSocket = randomUUID()
  // An outsider cannot bypass either the membership or deadline checks.
  assert.equal(submitVote(guestSocket, { roundNumber: 1, drawingId: 'forged' }).success, false)
  const state = getPrivateRoundState(hostSocket)!
  assert.equal(state.vote?.status, 'unavailable')
  const target = getPrivateRoundState(first.socket)!.eligibleVotingDrawingIds[0]
  assert.ok(target)
  t.mock.timers.tick(VOTING_MS)
  const response = submitVote(first.socket, { roundNumber: 1, drawingId: target })
  assert.equal(response.success, false)
  if (!response.success) assert.equal(response.code, 'expired')
  assert.equal(getPrivateRoundState(first.socket)?.vote?.status, 'missing')
  assert.equal(getPrivateRoundState(hostSocket)?.phase, 'review')
})

test('all early votes and departure do not shorten or reshuffle the voting window', (t) => {
  t.mock.timers.enable({ apis: ['Date', 'setTimeout'], now: 1000 })
  const { host, hostSocket, addGuest } = setupRoom(t)
  const first = addGuest('First guest')
  const second = addGuest('Second guest')
  startRoom(hostSocket)
  for (const socketId of [hostSocket, first.socket, second.socket]) updateDrawing(socketId, { roundNumber: 1, revision: 1, image: DRAWING }, true)
  t.mock.timers.tick(DRAWING_MS)
  t.mock.timers.tick(GUESSING_MS)
  const state = getPrivateRoundState(hostSocket)!
  for (const socketId of [hostSocket, first.socket, second.socket]) {
    const target = getPrivateRoundState(socketId)!.eligibleVotingDrawingIds[0]
    assert.equal(submitVote(socketId, { roundNumber: 1, drawingId: target }).success, true)
  }
  leaveRoom(first.socket)
  assert.deepEqual(getPrivateRoundState(hostSocket)?.eligibleVotingDrawingIds, state.eligibleVotingDrawingIds)
  t.mock.timers.tick(VOTING_MS - 1)
  assert.equal(getPublicRoom(host.room.code)?.round?.phase, 'voting')
  t.mock.timers.tick(1)
  assert.equal(getPublicRoom(host.room.code)?.round?.phase, 'review')
})

test('deleting a voting room cancels its timer and queued callbacks cannot reschedule it', (t) => {
  t.mock.timers.enable({ apis: ['Date', 'setTimeout'], now: 1000 })
  const schedule = t.mock.method(globalThis, 'setTimeout')
  const clear = t.mock.method(globalThis, 'clearTimeout')
  const { host, hostSocket, addGuest } = setupRoom(t)
  const first = addGuest('First guest')
  const second = addGuest('Second guest')
  const notify = t.mock.fn()
  startRoom(hostSocket, notify)
  t.mock.timers.tick(DRAWING_MS)
  t.mock.timers.tick(GUESSING_MS)
  const callback = schedule.mock.calls.at(-1)!.arguments[0]
  const cleared = clear.mock.callCount()
  leaveRoom(first.socket)
  leaveRoom(second.socket)
  leaveRoom(hostSocket)
  assert.equal(clear.mock.callCount(), cleared + 1)
  assert.equal(getPublicRoom(host.room.code), null)
  const scheduled = schedule.mock.callCount()
  if (typeof callback === 'function') callback()
  assert.equal(schedule.mock.callCount(), scheduled)
  t.mock.timers.tick(VOTING_MS)
  assert.equal(notify.mock.callCount(), 2)
})

test('two-player rounds skip voting without exposing prompts or scheduling a voting deadline', (t) => {
  t.mock.timers.enable({ apis: ['Date', 'setTimeout'], now: 1000 })
  const { hostSocket, addGuest } = setupRoom(t)
  addGuest()
  startRoom(hostSocket)
  t.mock.timers.tick(DRAWING_MS)
  t.mock.timers.tick(GUESSING_MS)
  const state = getPrivateRoundState(hostSocket)!
  assert.equal(state.phase, 'review')
  assert.equal(state.votingDeadline, null)
  assert.deepEqual(state.vote, { drawingId: null, status: 'skipped' })
  assert.equal(submitVote(hostSocket, { roundNumber: 1, drawingId: 'any' }).success, false)
})

test('completion evaluates frozen targets once, retains departed artists and keeps results internal', (t) => {
  t.mock.timers.enable({ apis: ['Date', 'setTimeout'], now: 1000 })
  const { host, hostSocket, addGuest } = setupRoom(t)
  const { guest, socket } = addGuest()
  startRoom(hostSocket)
  const hostPrompt = getPrivateRoundState(hostSocket)!.prompt
  updateDrawing(hostSocket, { roundNumber: 1, revision: 1, image: DRAWING }, true)
  updateDrawing(socket, { roundNumber: 1, revision: 1, image: OTHER_DRAWING }, true)
  assert.equal(getRoundEvaluations(host.room.code), null)
  t.mock.timers.tick(DRAWING_MS)
  const target = getPrivateRoundState(socket)!.assignedDrawingId
  assert.equal(submitGuess(socket, { roundNumber: 1, answer: hostPrompt.toUpperCase() + '!', playerId: host.playerId, assignedDrawingId: 'forged' }).success, true)
  leaveRoom(hostSocket)
  t.mock.timers.tick(GUESSING_MS - 1)
  assert.equal(getRoundEvaluations(host.room.code), null)
  t.mock.timers.tick(1)
  const evaluations = getRoundEvaluations(host.room.code)!
  assert.deepEqual(evaluations.get(guest.playerId), { drawingId: target, ownerId: host.playerId, result: 'correct' })
  assert.equal(evaluations.get(host.playerId)?.result, 'missing')
  evaluations.get(guest.playerId)!.result = 'needs-review'
  evaluations.clear()
  const stable = getRoundEvaluations(host.room.code)
  assert.equal(stable?.get(guest.playerId)?.result, 'correct')
  for (const snapshot of [getPublicRoom(host.room.code), getPrivateRoundState(socket), getRoundGallery(socket)]) {
    assert.equal(Object.hasOwn(snapshot!, 'evaluations'), false)
    assert.equal(JSON.stringify(snapshot).includes(hostPrompt), false)
    assert.equal(/"(?:evaluations|result|ownerId|aliases)":/u.test(JSON.stringify(snapshot)), false)
  }
  t.mock.timers.tick(1000)
  assert.deepEqual(getRoundEvaluations(host.room.code), stable)
  const restored = randomUUID()
  assert.equal(reconnectRoom(restored, host.room.code, guest.playerId, guest.sessionToken).success, true)
  assert.deepEqual(getRoundEvaluations(host.room.code), stable)
})

test('delayed guessing completion evaluates missing and unavailable without accepting a late answer', (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: 1000 })
  const { host, hostSocket, addGuest } = setupRoom(t)
  const { guest, socket } = addGuest()
  startRoom(hostSocket)
  const prompt = getPrivateRoundState(hostSocket)!.prompt
  updateDrawing(hostSocket, { roundNumber: 1, revision: 1, image: DRAWING }, true)
  t.mock.timers.tick(DRAWING_MS)
  getRoundGallery(socket)
  t.mock.timers.tick(GUESSING_MS)
  assert.equal(submitGuess(socket, { roundNumber: 1, answer: prompt }).success, false)
  const evaluations = getRoundEvaluations(host.room.code)
  assert.equal(evaluations?.get(guest.playerId)?.result, 'missing')
  assert.equal(evaluations?.get(host.playerId)?.result, 'unavailable')
})

function requireSession(response: RoomResponse): RoomSuccessResponse {
  // Do not include private session data in assertion failures.
  assert.equal(response.success, true)
  if (!response.success) throw new Error('Unable to create test session')
  return response
}

function setupRoom(t: TestContext) {
  const host = requireSession(createRoom('Host'))
  const hostSocket = randomUUID()
  registerSocketMembership(hostSocket, host.room.code, host.playerId)
  const sessions = [host]

  t.after(() => {
    for (const session of sessions) {
      const cleanupSocket = randomUUID()
      const response = reconnectRoom(
        cleanupSocket, session.room.code, session.playerId, session.sessionToken,
      )
      if (response.success) leaveRoom(cleanupSocket)
    }
  })

  function addGuest(name = 'Guest') {
    const guest = requireSession(joinRoom(name, host.room.code))
    const socket = randomUUID()
    registerSocketMembership(socket, host.room.code, guest.playerId)
    sessions.push(guest)
    return { guest, socket }
  }

  return { host, hostSocket, addGuest }
}

test('rejects a socket without room membership', () => {
  assert.deepEqual(validateGameStart(randomUUID()), {
    success: false, error: 'You are not in a room.',
  })
})

test('rejects membership pointing to a missing room', (t) => {
  const socket = randomUUID()
  registerSocketMembership(socket, 'MISSING', randomUUID())
  t.after(() => { leaveRoom(socket) })
  assert.deepEqual(validateGameStart(socket), {
    success: false, error: 'Room no longer exists.',
  })
})

test('rejects membership pointing to a missing player', (t) => {
  const { host } = setupRoom(t)
  const socket = randomUUID()
  registerSocketMembership(socket, host.room.code, randomUUID())
  t.after(() => { leaveRoom(socket) })
  assert.deepEqual(validateGameStart(socket), {
    success: false, error: 'Player not found in room.',
  })
})

test('rejects a guest even when enough players are connected', (t) => {
  const { addGuest } = setupRoom(t)
  const { socket } = addGuest()
  assert.deepEqual(validateGameStart(socket), {
    success: false, error: 'Only the host can start the game.',
  })
})

test('rejects a host alone', (t) => {
  const { hostSocket } = setupRoom(t)
  assert.deepEqual(validateGameStart(hostSocket), {
    success: false, error: 'At least 2 connected players are required to start.',
  })
})

test('accepts the host with two connected players without mutating the room or exposing credentials', (t) => {
  const { host, hostSocket, addGuest } = setupRoom(t)
  addGuest()
  const before = getPublicRoom(host.room.code)
  const result = validateGameStart(hostSocket)
  assert.equal(result.success, true)
  if (!result.success) return
  assert.deepEqual(Object.keys(result).sort(), ['room', 'success'])
  assert.deepEqual(result.room, before)
  assert.deepEqual(getPublicRoom(host.room.code), before)
  assert.equal(result.room.status, 'lobby')
  for (const player of result.room.players) {
    assert.deepEqual(Object.keys(player).sort(), ['displayName', 'id', 'isConnected', 'isHost'])
  }
})

test('excludes a guest during the disconnect grace period and accepts them after restoration', (t) => {
  const { host, hostSocket, addGuest } = setupRoom(t)
  const { guest, socket } = addGuest()
  startDisconnectGracePeriod(socket, () => {})
  assert.equal(getPublicRoom(host.room.code)?.players.length, 2)
  assert.equal(validateGameStart(hostSocket).success, false)
  const restoredSocket = randomUUID()
  const restored = reconnectRoom(restoredSocket, host.room.code, guest.playerId, guest.sessionToken)
  assert.equal(restored.success, true)
  assert.equal(validateGameStart(hostSocket).success, true)
  assert.equal(validateGameStart(socket).success, false)
})

test('blocks a three-player room with one reconnecting guest until restoration', (t) => {
  const { host, hostSocket, addGuest } = setupRoom(t)
  addGuest('Connected guest')
  const { guest, socket } = addGuest('Reconnecting guest')
  assert.equal(validateGameStart(hostSocket).success, true)

  startDisconnectGracePeriod(socket, () => {})
  const room = getPublicRoom(host.room.code)
  assert.equal(room?.players.length, 3)
  assert.equal(room?.players.filter((player) => player.isConnected).length, 2)
  assert.deepEqual(validateGameStart(hostSocket), {
    success: false, error: 'All room members must be connected to start.',
  })

  const restored = reconnectRoom(randomUUID(), host.room.code, guest.playerId, guest.sessionToken)
  assert.equal(restored.success, true)
  assert.equal(validateGameStart(hostSocket).success, true)
  assert.equal(getPublicRoom(host.room.code)?.players.length, 3)
})

test('rejects a superseded host socket and accepts its replacement', (t) => {
  const { host, hostSocket, addGuest } = setupRoom(t)
  addGuest()
  const replacement = randomUUID()
  const restored = reconnectRoom(replacement, host.room.code, host.playerId, host.sessionToken)
  assert.equal(restored.success, true)
  assert.equal(isSocketInRoom(hostSocket), false)
  assert.equal(validateGameStart(hostSocket).success, false)
  assert.equal(validateGameStart(replacement).success, true)
})

test('uses the current host after intentional host departure', (t) => {
  const { hostSocket, addGuest } = setupRoom(t)
  const firstGuest = addGuest('First guest')
  const secondGuest = addGuest('Second guest')
  assert.equal(leaveRoom(hostSocket).success, true)
  assert.equal(validateGameStart(hostSocket).success, false)
  assert.equal(validateGameStart(firstGuest.socket).success, true)
  assert.deepEqual(validateGameStart(secondGuest.socket), {
    success: false, error: 'Only the host can start the game.',
  })
})

test('keeps a disconnected guest until expiry, then removes them and rejects old credentials', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const { host, hostSocket, addGuest } = setupRoom(t)
  addGuest('Remaining guest')
  const { guest, socket } = addGuest('Expiring guest')
  const onExpired = t.mock.fn()

  startDisconnectGracePeriod(socket, onExpired)
  assert.equal(isSocketInRoom(socket), false)
  t.mock.timers.tick(RECONNECT_GRACE_PERIOD_MS - 1)
  const waitingRoom = getPublicRoom(host.room.code)
  assert.equal(waitingRoom?.players.length, 3)
  assert.equal(waitingRoom?.players.find((player) => player.id === guest.playerId)?.isConnected, false)
  assert.equal(onExpired.mock.callCount(), 0)

  t.mock.timers.tick(1)
  const remainingRoom = getPublicRoom(host.room.code)
  assert.equal(remainingRoom?.players.length, 2)
  assert.equal(remainingRoom?.players.some((player) => player.id === guest.playerId), false)
  assert.equal(onExpired.mock.callCount(), 1)
  assert.deepEqual(onExpired.mock.calls[0].arguments, [host.room.code, remainingRoom])
  assert.equal(validateGameStart(hostSocket).success, true)

  const expiredSocket = randomUUID()
  const restored = reconnectRoom(expiredSocket, host.room.code, guest.playerId, guest.sessionToken)
  assert.equal(restored.success, false)
  if (!restored.success) assert.equal(restored.error, 'Invalid player session.')
  assert.equal(isSocketInRoom(expiredSocket), false)
})

test('restoration cancels removal beyond the original grace deadline', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const { host, hostSocket, addGuest } = setupRoom(t)
  const { guest, socket } = addGuest()
  const onExpired = t.mock.fn()
  startDisconnectGracePeriod(socket, onExpired)
  t.mock.timers.tick(RECONNECT_GRACE_PERIOD_MS - 1)

  const restoredSocket = randomUUID()
  const restored = reconnectRoom(restoredSocket, host.room.code, guest.playerId, guest.sessionToken)
  assert.equal(restored.success, true)
  t.mock.timers.tick(RECONNECT_GRACE_PERIOD_MS * 2)
  assert.equal(onExpired.mock.callCount(), 0)
  assert.equal(isSocketInRoom(restoredSocket), true)
  assert.equal(getPublicRoom(host.room.code)?.players.length, 2)
  assert.equal(validateGameStart(hostSocket).success, true)
})

test('a later disconnect receives its own full grace period', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const { host, addGuest } = setupRoom(t)
  const { guest, socket } = addGuest()
  const firstExpiry = t.mock.fn()
  const secondExpiry = t.mock.fn()
  startDisconnectGracePeriod(socket, firstExpiry)
  t.mock.timers.tick(RECONNECT_GRACE_PERIOD_MS / 2)
  const restoredSocket = randomUUID()
  assert.equal(reconnectRoom(restoredSocket, host.room.code, guest.playerId, guest.sessionToken).success, true)
  startDisconnectGracePeriod(restoredSocket, secondExpiry)

  t.mock.timers.tick(RECONNECT_GRACE_PERIOD_MS - 1)
  assert.equal(firstExpiry.mock.callCount(), 0)
  assert.equal(secondExpiry.mock.callCount(), 0)
  assert.equal(getPublicRoom(host.room.code)?.players.length, 2)
  t.mock.timers.tick(1)
  assert.equal(secondExpiry.mock.callCount(), 1)
  assert.equal(getPublicRoom(host.room.code)?.players.length, 1)
})

test('host expiry transfers ownership once to the first remaining player', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const { host, hostSocket, addGuest } = setupRoom(t)
  const firstGuest = addGuest('First guest')
  const secondGuest = addGuest('Second guest')
  const onExpired = t.mock.fn()
  startDisconnectGracePeriod(hostSocket, onExpired)
  t.mock.timers.tick(RECONNECT_GRACE_PERIOD_MS - 1)
  assert.equal(getPublicRoom(host.room.code)?.players.find((player) => player.isHost)?.id, host.playerId)

  t.mock.timers.tick(1)
  const room = getPublicRoom(host.room.code)
  assert.equal(room?.players.length, 2)
  assert.deepEqual(room?.players.filter((player) => player.isHost).map((player) => player.id), [firstGuest.guest.playerId])
  assert.equal(validateGameStart(firstGuest.socket).success, true)
  assert.equal(validateGameStart(secondGuest.socket).success, false)
  assert.deepEqual(onExpired.mock.calls[0].arguments, [host.room.code, room])
  t.mock.timers.tick(RECONNECT_GRACE_PERIOD_MS * 2)
  assert.equal(onExpired.mock.callCount(), 1)
  assert.deepEqual(getPublicRoom(host.room.code), room)
})

test('final-player expiry deletes the room and reports closure once', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const { host, hostSocket } = setupRoom(t)
  const onExpired = t.mock.fn()
  startDisconnectGracePeriod(hostSocket, onExpired)
  t.mock.timers.tick(RECONNECT_GRACE_PERIOD_MS - 1)
  assert.equal(getPublicRoom(host.room.code)?.players.length, 1)
  assert.equal(onExpired.mock.callCount(), 0)

  t.mock.timers.tick(1)
  assert.equal(getPublicRoom(host.room.code), null)
  assert.deepEqual(onExpired.mock.calls[0].arguments, [host.room.code])
  const restored = reconnectRoom(randomUUID(), host.room.code, host.playerId, host.sessionToken)
  assert.equal(restored.success, false)
  if (!restored.success) assert.equal(restored.error, 'Room no longer exists.')
  t.mock.timers.tick(RECONNECT_GRACE_PERIOD_MS * 2)
  assert.equal(onExpired.mock.callCount(), 1)
})

test('start rejects outsiders, guests, and insufficient connections without changing room status', (t) => {
  const { host, hostSocket, addGuest } = setupRoom(t)
  assert.equal(startRoom(randomUUID()).success, false)
  assert.equal(startRoom(hostSocket).success, false)
  const { socket } = addGuest('First guest')
  assert.equal(startRoom(socket).success, false)
  const disconnected = addGuest('Second guest')
  startDisconnectGracePeriod(disconnected.socket, () => {})
  assert.equal(startRoom(hostSocket).success, false)
  assert.equal(getPublicRoom(host.room.code)?.status, 'lobby')
})

test('host starts once, returns a public playing snapshot, and rejects repeated starts and late joins', (t) => {
  const { host, hostSocket, addGuest } = setupRoom(t)
  addGuest()
  const started = startRoom(hostSocket)
  assert.equal(started.success, true)
  if (!started.success) return
  assert.equal(started.room.status, 'playing')
  assert.deepEqual(Object.keys(started).sort(), ['room', 'success'])
  for (const player of started.room.players) {
    assert.deepEqual(Object.keys(player).sort(), ['displayName', 'id', 'isConnected', 'isHost'])
  }
  assert.deepEqual(getPublicRoom(host.room.code), started.room)
  assert.deepEqual(startRoom(hostSocket), { success: false, error: 'The room is not in the lobby.' })
  assert.deepEqual(validateGameStart(hostSocket), { success: false, error: 'The room is not in the lobby.' })
  const lateJoin = joinRoom('Late guest', host.room.code)
  assert.equal(lateJoin.success, false)
  if (!lateJoin.success) assert.equal(lateJoin.error, 'This game has already started.')
  assert.deepEqual(getPublicRoom(host.room.code), started.room)
})

test('existing players restore the same identity and playing status after startup', (t) => {
  const { host, hostSocket, addGuest } = setupRoom(t)
  const { guest, socket } = addGuest()
  assert.equal(startRoom(hostSocket).success, true)
  startDisconnectGracePeriod(socket, () => {})
  const restored = reconnectRoom(randomUUID(), host.room.code, guest.playerId, guest.sessionToken)
  assert.equal(restored.success, true)
  if (!restored.success) return
  assert.equal(restored.playerId, guest.playerId)
  assert.equal(restored.room.status, 'playing')
  assert.equal(restored.room.players.length, 2)
  assert.equal(restored.room.players.filter((player) => player.id === guest.playerId).length, 1)
  assert.equal(restored.room.players.every((player) => player.isConnected), true)
})

test('prepares round one with distinct private prompts for all eight players and public metadata only', (t) => {
  const { host, hostSocket, addGuest } = setupRoom(t)
  const sockets = [hostSocket]
  const playerIds = [host.playerId]
  for (let index = 1; index < 8; index++) {
    const { guest, socket } = addGuest(`Guest ${index}`)
    sockets.push(socket)
    playerIds.push(guest.playerId)
  }
  assert.equal(getPublicRoom(host.room.code)?.round, null)
  assert.equal(getPrivateRoundState(hostSocket), null)
  const response = startRoom(hostSocket)
  assert.equal(response.success, true)
  if (!response.success) return
  assert.deepEqual(response.room.round, {
    number: 1, totalRounds: 5, phase: 'drawing', deadline: response.room.round?.deadline, guessingDeadline: null, votingDeadline: null,
  })
  assert.equal(response.room.round!.deadline > Date.now(), true)
  assert.deepEqual(Object.keys(response.room).sort(), ['code', 'outcome', 'players', 'round', 'status'])
  const prompts: string[] = []
  for (let index = 0; index < sockets.length; index++) {
    const state = getPrivateRoundState(sockets[index])
    assert.ok(state)
    assert.equal(state.playerId, playerIds[index])
    assert.equal(state.roomCode, host.room.code)
    assert.equal(state.roundNumber, 1)
    assert.equal(state.prompt.length > 0, true)
    assert.deepEqual(Object.keys(state).sort(), ['assignedDrawingId', 'deadline', 'drawing', 'eligibleVotingDrawingIds', 'guess', 'guessingDeadline', 'historyAccess', 'phase', 'playerId', 'prompt', 'results', 'review', 'roomCode', 'roundNumber', 'serverTime', 'vote', 'votingDeadline'])
    assert.equal(/^[a-f0-9]{64}$/.test(state.historyAccess!.accessToken), true)
    assert.equal(JSON.stringify(response.room).includes(state.historyAccess!.accessToken), false)
    prompts.push(state.prompt)
  }
  assert.equal(new Set(prompts).size, 8)
  const publicSnapshot = JSON.stringify(getPublicRoom(host.room.code))
  const startSnapshot = JSON.stringify(response)
  assert.equal(prompts.some((prompt) => publicSnapshot.includes(prompt) || startSnapshot.includes(prompt)), false)
  assert.equal(getPrivateRoundState(randomUUID()), null)
})

test('restores the same private assignment after refresh and rejects superseded access', (t) => {
  const { host, hostSocket, addGuest } = setupRoom(t)
  const { guest, socket } = addGuest()
  assert.equal(startRoom(hostSocket).success, true)
  const original = getPrivateRoundState(socket)
  assert.ok(original)
  const refreshedSocket = randomUUID()
  assert.equal(reconnectRoom(refreshedSocket, host.room.code, guest.playerId, guest.sessionToken).success, true)
  assert.equal(getPrivateRoundState(socket), null)
  assert.equal(getPrivateRoundState(refreshedSocket)?.prompt === original.prompt, true)

  startDisconnectGracePeriod(refreshedSocket, () => {})
  assert.equal(getPrivateRoundState(refreshedSocket), null)
  const restoredSocket = randomUUID()
  assert.equal(reconnectRoom(restoredSocket, host.room.code, guest.playerId, guest.sessionToken).success, true)
  assert.equal(getPrivateRoundState(restoredSocket)?.prompt === original.prompt, true)
  assert.equal(getPrivateRoundState(restoredSocket)?.roundNumber, 1)
  assert.equal(startRoom(hostSocket).success, false)
  assert.equal(getPrivateRoundState(restoredSocket)?.prompt === original.prompt, true)
})

test('rejects private assignment access after departure or invalid authentication', (t) => {
  const { host, hostSocket, addGuest } = setupRoom(t)
  const { guest, socket } = addGuest()
  assert.equal(startRoom(hostSocket).success, true)
  const unauthorizedSocket = randomUUID()
  assert.equal(reconnectRoom(unauthorizedSocket, host.room.code, guest.playerId, 'invalid').success, false)
  assert.equal(getPrivateRoundState(unauthorizedSocket), null)
  assert.equal(leaveRoom(socket).success, true)
  assert.equal(getPrivateRoundState(socket), null)
  assert.equal(reconnectRoom(unauthorizedSocket, host.room.code, guest.playerId, guest.sessionToken).success, false)
  assert.equal(getPrivateRoundState(unauthorizedSocket), null)
})

test('public round snapshots cannot mutate server round state', (t) => {
  const { host, hostSocket, addGuest } = setupRoom(t)
  addGuest()
  assert.equal(startRoom(hostSocket).success, true)
  const snapshot = getPublicRoom(host.room.code)
  assert.ok(snapshot?.round)
  snapshot.round.number = 99
  assert.equal(getPublicRoom(host.room.code)?.round?.number, 1)
  assert.equal(getPrivateRoundState(hostSocket)?.roundNumber, 1)
})

function drawingPng(width = 800, height = 600, shade = 0): string {
  function chunk(kind: string, data: Buffer): Buffer {
    const body = Buffer.concat([Buffer.from(kind), data])
    let crc = 0xffffffff
    for (const byte of body) {
      crc ^= byte
      for (let bit = 0; bit < 8; bit++) crc = (crc >>> 1) ^ ((crc & 1) ? 0xedb88320 : 0)
    }
    const size = Buffer.alloc(4)
    size.writeUInt32BE(data.length)
    const checksum = Buffer.alloc(4)
    checksum.writeUInt32BE((crc ^ 0xffffffff) >>> 0)
    return Buffer.concat([size, body, checksum])
  }
  const header = Buffer.alloc(13)
  header.writeUInt32BE(width, 0)
  header.writeUInt32BE(height, 4)
  header[8] = 8
  header[9] = 6
  const rowSize = width * 4 + 1
  const pixels = Buffer.alloc(rowSize * height, shade)
  for (let row = 0; row < height; row++) pixels[row * rowSize] = 0
  const bytes = Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', header), chunk('IDAT', deflateSync(pixels)), chunk('IEND', Buffer.alloc(0)),
  ])
  return 'data:image/png;base64,' + bytes.toString('base64')
}

const DRAWING = drawingPng()
const OTHER_DRAWING = drawingPng(800, 600, 100)

test('checkpoint ownership comes from socket membership and images stay private', (t) => {
  const { host, hostSocket, addGuest } = setupRoom(t)
  const { socket } = addGuest()
  assert.equal(startRoom(hostSocket).success, true)
  const result = updateDrawing(socket, { roundNumber: 1, revision: 1, image: DRAWING, playerId: host.playerId })
  assert.equal(result.success, true)
  assert.equal(getPrivateRoundState(socket)?.drawing.image === DRAWING, true)
  assert.equal(getPrivateRoundState(hostSocket)?.drawing.image, null)
  assert.equal(JSON.stringify(getPublicRoom(host.room.code)).includes(DRAWING), false)
  assert.equal(updateDrawing(randomUUID(), { roundNumber: 1, revision: 1, image: DRAWING }).success, false)
})

test('checkpoint rejects wrong rounds, malformed requests, and invalid image payloads', (t) => {
  const { hostSocket, addGuest } = setupRoom(t)
  addGuest()
  assert.equal(startRoom(hostSocket).success, true)
  for (const request of [
    null,
    { roundNumber: 2, revision: 1, image: DRAWING },
    { roundNumber: 1, revision: 0, image: DRAWING },
    { roundNumber: 1, revision: 1.5, image: DRAWING },
    { roundNumber: 1, revision: 1, image: {} },
    { roundNumber: 1, revision: 1, image: 'data:image/png;base64,invalid' },
    { roundNumber: 1, revision: 1, image: drawingPng(1, 1) },
    { roundNumber: 1, revision: 1, image: DRAWING.slice(0, -8) },
    { roundNumber: 1, revision: 1, image: 'data:image/png;base64,' + 'A'.repeat(GAME_CONFIG.MAX_DRAWING_DATA_URL_LENGTH) },
  ]) assert.equal(updateDrawing(hostSocket, request).success, false)
  assert.equal(getPrivateRoundState(hostSocket)?.drawing.revision, 0)
})

test('checkpoints are idempotent, revision-ordered, and rate-limited', (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: 10_000 })
  const { hostSocket, addGuest } = setupRoom(t)
  addGuest()
  startRoom(hostSocket)
  const request = { roundNumber: 1, revision: 1, image: DRAWING }
  assert.equal(updateDrawing(hostSocket, request).success, true)
  assert.equal(updateDrawing(hostSocket, request).success, true)
  const conflicting = updateDrawing(hostSocket, { ...request, image: OTHER_DRAWING })
  assert.equal(conflicting.success, false)
  if (!conflicting.success) assert.equal(conflicting.code, 'stale')
  const next = { ...request, revision: 2, image: OTHER_DRAWING }
  const early = updateDrawing(hostSocket, next)
  assert.equal(early.success, false)
  if (!early.success) assert.equal(early.code, 'rate_limited')
  t.mock.timers.tick(GAME_CONFIG.CHECKPOINT_INTERVAL_MS)
  assert.equal(updateDrawing(hostSocket, next).success, true)
  assert.equal(updateDrawing(hostSocket, request).success, false)
  assert.equal(getPrivateRoundState(hostSocket)?.drawing.image === OTHER_DRAWING, true)
})

test('submission commits the latest image immediately, locks it, and accepts identical retries', (t) => {
  const { hostSocket, addGuest } = setupRoom(t)
  addGuest()
  startRoom(hostSocket)
  assert.equal(updateDrawing(hostSocket, { roundNumber: 1, revision: 1, image: DRAWING }).success, true)
  const submitted = { roundNumber: 1, revision: 2, image: OTHER_DRAWING }
  assert.equal(updateDrawing(hostSocket, submitted, true).success, true)
  assert.equal(updateDrawing(hostSocket, submitted, true).success, true)
  for (const submit of [false, true]) {
    const rejected = updateDrawing(hostSocket, { ...submitted, revision: 3, image: DRAWING }, submit)
    assert.equal(rejected.success, false)
    if (!rejected.success) assert.equal(rejected.code, 'locked')
  }
  assert.equal(getPrivateRoundState(hostSocket)?.drawing.image === OTHER_DRAWING, true)
  assert.equal(getPrivateRoundState(hostSocket)?.drawing.submitted, true)
})

test('refresh restores checkpoints and submission locks while revoking the old socket', (t) => {
  const { host, hostSocket, addGuest } = setupRoom(t)
  const { guest, socket } = addGuest()
  startRoom(hostSocket)
  assert.equal(updateDrawing(socket, { roundNumber: 1, revision: 1, image: DRAWING }).success, true)
  const refreshedSocket = randomUUID()
  assert.equal(reconnectRoom(refreshedSocket, host.room.code, guest.playerId, guest.sessionToken).success, true)
  assert.equal(getPrivateRoundState(refreshedSocket)?.drawing.image === DRAWING, true)
  assert.equal(updateDrawing(socket, { roundNumber: 1, revision: 2, image: OTHER_DRAWING }).success, false)
  assert.equal(updateDrawing(refreshedSocket, { roundNumber: 1, revision: 2, image: DRAWING }, true).success, true)
  const restoredSocket = randomUUID()
  assert.equal(reconnectRoom(restoredSocket, host.room.code, guest.playerId, guest.sessionToken).success, true)
  assert.equal(getPrivateRoundState(restoredSocket)?.drawing.submitted, true)
  assert.equal(getPrivateRoundState(restoredSocket)?.drawing.image === DRAWING, true)
})

test('deadline finalizes the latest accepted checkpoint and records missing drawings exactly once', (t) => {
  t.mock.timers.enable({ apis: ['Date', 'setTimeout'], now: 1000 })
  const { host, hostSocket, addGuest } = setupRoom(t)
  const { socket } = addGuest()
  const onEnded = t.mock.fn()
  assert.equal(startRoom(hostSocket, onEnded).success, true)
  assert.equal(getPublicRoom(host.room.code)?.round?.deadline, 1000 + DRAWING_MS)
  assert.equal(updateDrawing(hostSocket, { roundNumber: 1, revision: 1, image: DRAWING }).success, true)
  t.mock.timers.tick(DRAWING_MS - 1)
  assert.equal(getPublicRoom(host.room.code)?.round?.phase, 'drawing')
  assert.equal(onEnded.mock.callCount(), 0)
  assert.equal(updateDrawing(hostSocket, { roundNumber: 1, revision: 2, image: OTHER_DRAWING }).success, true)
  t.mock.timers.tick(1)
  const room = getPublicRoom(host.room.code)
  assert.equal(room?.round?.phase, 'guessing')
  assert.equal(room?.round?.deadline, 1000 + DRAWING_MS)
  const hostDrawing = getPrivateRoundState(hostSocket)?.drawing
  assert.equal(hostDrawing?.image === OTHER_DRAWING, true)
  assert.equal(hostDrawing?.submitted, true)
  assert.equal(hostDrawing?.finalization, 'automatic')
  assert.deepEqual(getPrivateRoundState(socket)?.drawing, {
    image: null, revision: 1, submitted: true, finalization: 'missing',
  })
  assert.equal(onEnded.mock.callCount(), 1)
  assert.deepEqual(onEnded.mock.calls[0].arguments, [room])
  t.mock.timers.tick(DRAWING_MS)
  assert.equal(onEnded.mock.callCount(), 2)
})

test('late uploads are rejected even if the scheduled deadline callback has not run', (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: 1000 })
  const { hostSocket, addGuest } = setupRoom(t)
  addGuest()
  const onEnded = t.mock.fn()
  startRoom(hostSocket, onEnded)
  updateDrawing(hostSocket, { roundNumber: 1, revision: 1, image: DRAWING })
  t.mock.timers.tick(DRAWING_MS)
  assert.equal(onEnded.mock.callCount(), 0)
  for (const submit of [false, true]) {
    const response = updateDrawing(hostSocket, { roundNumber: 1, revision: 2, image: OTHER_DRAWING }, submit)
    assert.equal(response.success, false)
    if (!response.success) assert.equal(response.code, 'expired')
  }
  assert.equal(getPrivateRoundState(hostSocket)?.drawing.image === DRAWING, true)
  assert.equal(onEnded.mock.callCount(), 1)
})

test('an upload whose validation crosses the deadline cannot commit late artwork', (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: 1000 })
  const { hostSocket, addGuest } = setupRoom(t)
  addGuest()
  startRoom(hostSocket)
  let clockReads = 0
  t.mock.method(Date, 'now', () => ++clockReads === 1 ? 1000 + DRAWING_MS - 1 : 1000 + DRAWING_MS)
  const response = updateDrawing(hostSocket, { roundNumber: 1, revision: 1, image: DRAWING }, true)
  assert.equal(response.success, false)
  if (!response.success) assert.equal(response.code, 'expired')
  assert.equal(getPrivateRoundState(hostSocket)?.drawing.image, null)
  assert.equal(getPrivateRoundState(hostSocket)?.drawing.finalization, 'missing')
})

test('early submissions do not shorten the round or change during automatic finalization', (t) => {
  t.mock.timers.enable({ apis: ['Date', 'setTimeout'], now: 1000 })
  const { host, hostSocket, addGuest } = setupRoom(t)
  const { socket } = addGuest()
  const onEnded = t.mock.fn()
  startRoom(hostSocket, onEnded)
  assert.equal(updateDrawing(hostSocket, { roundNumber: 1, revision: 1, image: DRAWING }, true).success, true)
  assert.equal(updateDrawing(socket, { roundNumber: 1, revision: 1, image: OTHER_DRAWING }, true).success, true)
  t.mock.timers.tick(DRAWING_MS - 1)
  assert.equal(getPublicRoom(host.room.code)?.round?.phase, 'drawing')
  assert.equal(onEnded.mock.callCount(), 0)
  t.mock.timers.tick(1)
  assert.equal(getPrivateRoundState(hostSocket)?.drawing.finalization, 'manual')
  assert.equal(getPrivateRoundState(hostSocket)?.drawing.revision, 1)
  assert.equal(getPrivateRoundState(hostSocket)?.drawing.image === DRAWING, true)
  assert.equal(getPublicRoom(host.room.code)?.round?.phase, 'guessing')
  assert.equal(onEnded.mock.callCount(), 1)
})

test('refresh and reconnection preserve the deadline and restore final artwork after expiry', (t) => {
  t.mock.timers.enable({ apis: ['Date', 'setTimeout'], now: 1000 })
  const { host, hostSocket, addGuest } = setupRoom(t)
  const { guest, socket } = addGuest()
  startRoom(hostSocket)
  updateDrawing(socket, { roundNumber: 1, revision: 1, image: DRAWING })
  t.mock.timers.tick(20_000)
  startDisconnectGracePeriod(socket, () => {})
  t.mock.timers.tick(10_000)
  const restoredSocket = randomUUID()
  const restored = reconnectRoom(restoredSocket, host.room.code, guest.playerId, guest.sessionToken)
  assert.equal(restored.success, true)
  assert.equal(getPrivateRoundState(restoredSocket)?.deadline, 1000 + DRAWING_MS)
  assert.equal(getPrivateRoundState(restoredSocket)?.serverTime, 31_000)
  t.mock.timers.tick(DRAWING_MS - 30_000)
  startDisconnectGracePeriod(restoredSocket, () => {})
  t.mock.timers.tick(1000)
  const finalSocket = randomUUID()
  assert.equal(reconnectRoom(finalSocket, host.room.code, guest.playerId, guest.sessionToken).success, true)
  const final = getPrivateRoundState(finalSocket)
  assert.equal(final?.phase, 'guessing')
  assert.equal(final?.deadline, 1000 + DRAWING_MS)
  assert.equal(final?.drawing.finalization, 'automatic')
  assert.equal(final?.drawing.image === DRAWING, true)
})

test('deleting the last room member cancels the drawing timer', (t) => {
  t.mock.timers.enable({ apis: ['Date', 'setTimeout'], now: 1000 })
  const clearTimer = t.mock.method(globalThis, 'clearTimeout')
  const { host, hostSocket, addGuest } = setupRoom(t)
  const { socket } = addGuest()
  const onEnded = t.mock.fn()
  startRoom(hostSocket, onEnded)
  leaveRoom(socket)
  leaveRoom(hostSocket)
  assert.equal(clearTimer.mock.callCount(), 1)
  assert.equal(getPublicRoom(host.room.code), null)
  t.mock.timers.tick(120_000)
  assert.equal(onEnded.mock.callCount(), 0)
})

test('an already-queued callback cannot reschedule a finalized round', (t) => {
  t.mock.timers.enable({ apis: ['Date', 'setTimeout'], now: 1000 })
  const schedule = t.mock.method(globalThis, 'setTimeout')
  const { hostSocket, addGuest } = setupRoom(t)
  addGuest()
  const onEnded = t.mock.fn()
  startRoom(hostSocket, onEnded)
  const callback = schedule.mock.calls[0].arguments[0]
  t.mock.timers.tick(DRAWING_MS)
  assert.equal(onEnded.mock.callCount(), 1)
  const scheduledCount = schedule.mock.callCount()
  if (typeof callback === 'function') callback()
  assert.equal(schedule.mock.callCount(), scheduledCount)
  assert.equal(onEnded.mock.callCount(), 1)
})

test('guessing assignments cover two through eight players without self-assignment and rotate before repeating', () => {
  for (let count = 2; count <= 8; count++) {
    const players = Array.from({ length: count }, (_, index) => `player-${index}`)
    const seen = new Map(players.map((player) => [player, new Set<string>()]))
    for (let round = 1; round < count; round++) {
      const assignments = assignGuessingTargets(players, round)
      assert.equal(assignments.size, count)
      assert.equal(new Set(assignments.values()).size, count)
      for (const player of players) {
        const target = assignments.get(player)!
        assert.equal(players.includes(target), true)
        assert.notEqual(target, player)
        assert.equal(seen.get(player)!.has(target), false)
        seen.get(player)!.add(target)
      }
    }
    for (const targets of seen.values()) assert.equal(targets.size, count - 1)
    assert.deepEqual(assignGuessingTargets(players, count), assignGuessingTargets(players, 1))
  }
})

test('assignment construction handles small rosters and rejects invalid inputs', () => {
  assert.equal(assignGuessingTargets([], 1).size, 0)
  assert.equal(assignGuessingTargets(['only-player'], 1).size, 0)
  assert.throws(() => assignGuessingTargets(['duplicate', 'duplicate'], 1))
  assert.throws(() => assignGuessingTargets(['first', 'second'], 0))
  assert.throws(() => assignGuessingTargets(['first', 'second'], 1.5))
})

test('gallery is withheld until finalization and excludes prompts, credentials, and other assignments', (t) => {
  t.mock.timers.enable({ apis: ['Date', 'setTimeout'], now: 1000 })
  const { host, hostSocket, addGuest } = setupRoom(t)
  const { guest, socket } = addGuest()
  assert.equal(getRoundGallery(hostSocket), null)
  startRoom(hostSocket)
  updateDrawing(hostSocket, { roundNumber: 1, revision: 1, image: DRAWING }, true)
  t.mock.timers.tick(DRAWING_MS - 1)
  assert.equal(getRoundGallery(hostSocket), null)
  assert.equal(getPrivateRoundState(hostSocket)?.assignedDrawingId, null)
  t.mock.timers.tick(1)
  const gallery = getRoundGallery(hostSocket)
  assert.ok(gallery)
  assert.equal(gallery.drawings.length, 2)
  assert.deepEqual(Object.keys(gallery).sort(), ['drawings', 'roomCode', 'roundNumber'])
  for (const drawing of gallery.drawings) assert.deepEqual(Object.keys(drawing).sort(), ['id', 'image'])
  const hostArtwork = gallery.drawings.find((drawing) => drawing.image === DRAWING)!
  const missingArtwork = gallery.drawings.find((drawing) => drawing.image === null)!
  assert.ok(hostArtwork)
  assert.ok(missingArtwork)
  assert.equal(getPrivateRoundState(hostSocket)?.assignedDrawingId, missingArtwork.id)
  assert.equal(getPrivateRoundState(socket)?.assignedDrawingId, hostArtwork.id)
  const payload = JSON.stringify(gallery)
  assert.equal(payload.includes(getPrivateRoundState(hostSocket)!.prompt), false)
  assert.equal(payload.includes(getPrivateRoundState(socket)!.prompt), false)
  assert.equal(payload.includes(host.sessionToken) || payload.includes(guest.sessionToken), false)
  assert.equal(getRoundGallery(randomUUID()), null)
  assert.equal(JSON.stringify(getPublicRoom(host.room.code)).includes(DRAWING), false)
})

test('participants who leave before completion are excluded from the gallery roster', (t) => {
  t.mock.timers.enable({ apis: ['Date', 'setTimeout'], now: 1000 })
  const { hostSocket, addGuest } = setupRoom(t)
  addGuest('Remaining guest')
  const leaving = addGuest('Leaving guest')
  startRoom(hostSocket)
  updateDrawing(leaving.socket, { roundNumber: 1, revision: 1, image: OTHER_DRAWING }, true)
  leaveRoom(leaving.socket)
  t.mock.timers.tick(DRAWING_MS)
  const gallery = getRoundGallery(hostSocket)
  assert.equal(gallery?.drawings.length, 2)
  assert.equal(gallery?.drawings.some((drawing) => drawing.image === OTHER_DRAWING), false)
  assert.equal(getRoundGallery(leaving.socket), null)
})

test('grace-period members remain in the frozen gallery and later departure or expiry does not reshuffle it', (t) => {
  t.mock.timers.enable({ apis: ['Date', 'setTimeout'], now: 1000 })
  const { hostSocket, addGuest } = setupRoom(t)
  const disconnected = addGuest('Reconnecting guest')
  const departing = addGuest('Departing guest')
  startRoom(hostSocket)
  t.mock.timers.tick(DRAWING_MS - 30_000)
  startDisconnectGracePeriod(disconnected.socket, () => {})
  t.mock.timers.tick(30_000)
  const frozen = getRoundGallery(hostSocket)
  const assignment = getPrivateRoundState(hostSocket)?.assignedDrawingId
  assert.equal(frozen?.drawings.length, 3)
  assert.ok(assignment)
  leaveRoom(departing.socket)
  t.mock.timers.tick(30_000)
  assert.deepEqual(getRoundGallery(hostSocket), frozen)
  assert.equal(getPrivateRoundState(hostSocket)?.assignedDrawingId, assignment)
  assert.equal(getRoundGallery(disconnected.socket), null)
})

test('fewer than two participants produce a gallery without a self-assignment', (t) => {
  t.mock.timers.enable({ apis: ['Date', 'setTimeout'], now: 1000 })
  const { hostSocket, addGuest } = setupRoom(t)
  const { socket } = addGuest()
  startRoom(hostSocket)
  leaveRoom(socket)
  t.mock.timers.tick(DRAWING_MS)
  assert.equal(getRoundGallery(hostSocket)?.drawings.length, 1)
  assert.equal(getPrivateRoundState(hostSocket)?.assignedDrawingId, null)
})

test('gallery IDs, images, and assignments survive restoration and returned copies cannot change the snapshot', (t) => {
  t.mock.timers.enable({ apis: ['Date', 'setTimeout'], now: 1000 })
  const { host, hostSocket, addGuest } = setupRoom(t)
  const { guest, socket } = addGuest()
  startRoom(hostSocket)
  updateDrawing(socket, { roundNumber: 1, revision: 1, image: DRAWING }, true)
  t.mock.timers.tick(DRAWING_MS)
  const gallery = getRoundGallery(socket)
  const assignment = getPrivateRoundState(socket)?.assignedDrawingId
  const restoredSocket = randomUUID()
  assert.equal(reconnectRoom(restoredSocket, host.room.code, guest.playerId, guest.sessionToken).success, true)
  assert.deepEqual(getRoundGallery(restoredSocket), gallery)
  assert.equal(getPrivateRoundState(restoredSocket)?.assignedDrawingId, assignment)
  assert.equal(getRoundGallery(socket), null)
  const copy = getRoundGallery(restoredSocket)!
  copy.drawings[0].image = 'changed locally'
  copy.drawings.pop()
  assert.deepEqual(getRoundGallery(restoredSocket), gallery)
})
