import { createHash, randomBytes, randomUUID } from 'node:crypto'

import { GAME_CONFIG } from '@draw-off/shared'
import { selectRoundPrompts } from './prompts.js'
import { validDrawingImage } from './drawingImage.js'
import { assignGuessingTargets } from './guessingAssignments.js'
import { evaluateRoundGuesses, type StoredGuessEvaluation } from './answerEvaluation.js'
import { calculateRoundResults } from './scoring.js'
import type { FinishedGameArchive } from './gameArchive.js'

import type {
  GameOutcome,
  RoundResults,
  PrivateReviewItem,
  PrivateReviewState,
  ReviewResponse,
  FinishReviewResponse,
  PrivateVoteState,
  VoteResponse,
  PrivateGuessState,
  GuessResponse,
  PlayerInfo,
  RoomInfo,
  RoomResponse,
  StartRoomResponse,
  RoundInfo,
  PrivateRoundState,
  PrivateDrawingState,
  DrawingResponse,
  RoundGallery,
} from '@draw-off/shared'

interface StoredPlayer {
  id: string
  displayName: string
  sessionToken: string
  isHost: boolean
}

interface StoredRoom {
  gameId: string
  archive: FinishedGameArchive | null
  historyTokens: Map<string, string>
  outcome: GameOutcome
  originalContenderIds: string[] | null
  scoredRounds: Map<number, RoundResults>
  code: string
  players: StoredPlayer[]
  status: RoomInfo['status']
  round: {
    info: RoundInfo
    prompts: Map<string, string>
    drawings: Map<string, PrivateDrawingState & { lastCheckpointAt?: number }>
    guesses: Map<string, PrivateGuessState>
    evaluations: Map<string, StoredGuessEvaluation> | null
    votes: Map<string, PrivateVoteState>
    playerNames: Map<string, string>
    reviews: Map<string, PrivateReviewItem>
    timeout: ReturnType<typeof setTimeout> | null
    onEnded?: (room: RoomInfo) => void
    gallery: {
      drawings: Array<{ id: string; ownerId: string; image: string | null }>
      assignments: Map<string, string>
    } | null
  } | null
}

const rooms = new Map<string, StoredRoom>()


interface SocketMembership {
  roomCode: string
  playerId: string
}

const socketMemberships = new Map<string, SocketMembership>()


function findActivePlayerSocket(
  roomCode: string,
  playerId: string,
): string | undefined {
  for (const [socketId, membership] of socketMemberships) {
    if (
      membership.roomCode === roomCode &&
      membership.playerId === playerId
    ) {
      return socketId
    }
  }

  return undefined
}


export const RECONNECT_GRACE_PERIOD_MS = 60_000

interface PendingDisconnect {
  roomCode: string
  playerId: string
  timeout: ReturnType<typeof setTimeout>
}

const pendingDisconnects = new Map<string, PendingDisconnect>()


export function isSocketInRoom(socketId: string): boolean {
  return socketMemberships.has(socketId)
}

export function registerSocketMembership(
  socketId: string,
  roomCode: string,
  playerId: string,
): void {
  if (socketMemberships.has(socketId)) {
    throw new Error('Socket already belongs to a room')
  }

  socketMemberships.set(socketId, {
    roomCode,
    playerId,
  })
}


const ROOM_CHARACTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'

function generateRoomCode(): string {
  for (let attempt = 0; attempt < 100; attempt++) {
    const bytes = randomBytes(GAME_CONFIG.ROOM_CODE_LENGTH)

    const code = Array.from(bytes, (byte) => {
      return ROOM_CHARACTERS[byte % ROOM_CHARACTERS.length]
    }).join('')

    if (!rooms.has(code)) {
      return code
    }
  }

  throw new Error('Unable to generate a unique room code')
}

function toPublicRoom(room: StoredRoom): RoomInfo {
  advanceRoundIfDue(room)
  captureFinishedGame(room)
  const players: PlayerInfo[] = room.players.map((player) => ({
    id: player.id,
    displayName: player.displayName,
    isHost: player.isHost,
    isConnected: [...socketMemberships.values()].some(
    (membership) =>
      membership.roomCode === room.code &&
      membership.playerId === player.id,
  ),
  })) 

  return {
    code: room.code,
    outcome: { ...room.outcome, contenderIds: [...room.outcome.contenderIds] },
    players,
    status: room.status,
    round: room.round ? { ...room.round.info } : null,
  }
}

export function getPublicRoom(
  roomCode: string,
): RoomInfo | null {
  const room = rooms.get(roomCode)

  return room ? toPublicRoom(room) : null
}

type GameStartValidationResult =
  | { success: true; room: RoomInfo }
  | { success: false; error: string }

export function getPrivateRoundState(socketId: string): PrivateRoundState | null {
  const membership = socketMemberships.get(socketId)
  if (!membership) return null
  const room = rooms.get(membership.roomCode)
  if (!room || room.status === 'lobby' || !room.round) return null
  if (!room.players.some((player) => player.id === membership.playerId)) return null
  advanceRoundIfDue(room)
  const prompt = room.round.prompts.get(membership.playerId)
  if (!prompt) return null

  return {
    roomCode: room.code,
    results: getRoundResults(socketId),
    historyAccess: { gameId: room.gameId, accessToken: room.historyTokens.get(membership.playerId)! },
    review: privateReviewSnapshot(room, membership.playerId),
    playerId: membership.playerId,
    roundNumber: room.round.info.number,
    prompt,
    drawing: drawingSnapshot(room.round.drawings.get(membership.playerId)),
    phase: room.round.info.phase,
    deadline: room.round.info.deadline,
    guessingDeadline: room.round.info.guessingDeadline,
    votingDeadline: room.round.info.votingDeadline,
    vote: room.round.votes.has(membership.playerId) ? { ...room.round.votes.get(membership.playerId)! } : null,
    eligibleVotingDrawingIds: eligibleVotingDrawings(room, membership.playerId),
    guess: room.round.guesses.has(membership.playerId) ? { ...room.round.guesses.get(membership.playerId)! } : null,
    serverTime: Date.now(),
    assignedDrawingId: room.round.gallery?.assignments.get(membership.playerId) ?? null,
  }
}

export function getRoundGallery(socketId: string): RoundGallery | null {
  const membership = socketMemberships.get(socketId)
  const room = membership ? rooms.get(membership.roomCode) : undefined
  if (!membership || !room?.round || room.status === 'lobby' ||
      !room.players.some((player) => player.id === membership.playerId)) return null
  advanceRoundIfDue(room)
  if (!room.round.gallery) return null
  return {
    roomCode: room.code,
    roundNumber: room.round.info.number,
    drawings: room.round.gallery.drawings.map(({ id, image }) => ({ id, image })),
  }
}

function drawingSnapshot(drawing?: PrivateDrawingState): PrivateDrawingState {
  return {
    image: drawing?.image ?? null,
    revision: drawing?.revision ?? 0,
    submitted: drawing?.submitted ?? false,
    finalization: drawing?.finalization ?? null,
  }
}

function finalizeDrawingIfDue(room: StoredRoom): boolean {
  const round = room.round
  if (!round || round.info.phase !== 'drawing' || Date.now() < round.info.deadline) return false
  round.info.phase = 'drawing-ended'
  if (round.timeout !== null) clearTimeout(round.timeout)
  round.timeout = null
  for (const player of room.players) {
    const previous = round.drawings.get(player.id)
    if (previous?.submitted) continue
    round.drawings.set(player.id, {
      image: previous?.image ?? null,
      revision: (previous?.revision ?? 0) + 1,
      submitted: true,
      finalization: previous?.image ? 'automatic' : 'missing',
    })
  }
  const drawings = room.players.map((player) => ({
    id: randomUUID(),
    ownerId: player.id,
    image: round.drawings.get(player.id)?.image ?? null,
  }))
  const drawingIds = new Map(drawings.map((drawing) => [drawing.ownerId, drawing.id]))
  const targets = assignGuessingTargets(room.players.map((player) => player.id), round.info.number)
  round.gallery = {
    drawings,
    assignments: new Map([...targets].map(([guesserId, ownerId]) => [guesserId, drawingIds.get(ownerId)!])),
  }
  round.info.phase = drawings.length >= 2 ? 'guessing' : 'guessing-ended'
  round.info.guessingDeadline = drawings.length >= 2 ? Date.now() + GAME_CONFIG.GUESSING_TIME_SECONDS * 1000 : null
  for (const player of room.players) {
    const target = round.gallery.assignments.get(player.id)
    const available = drawings.some((drawing) => drawing.id === target && drawing.image !== null)
    round.guesses.set(player.id, { answer: null, status: available ? 'pending' : 'unavailable' })
  }
  if (round.info.phase === 'guessing-ended') {
    round.evaluations = evaluateRoundGuesses(round.gallery, round.prompts, round.guesses)
    startVoting(room)
  }
  if (round.info.guessingDeadline !== null) {
    const onDeadline = () => {
      if (rooms.get(room.code) !== room || room.round !== round || round.info.phase !== 'guessing') return
      if (!finalizeGuessingIfDue(room)) round.timeout = setTimeout(onDeadline, Math.max(1, round.info.guessingDeadline! - Date.now()))
    }
    round.timeout = setTimeout(onDeadline, Math.max(1, round.info.guessingDeadline - Date.now()))
  }
  round.onEnded?.(toPublicRoom(room))
  return true
}

function finalizeGuessingIfDue(room: StoredRoom): boolean {
  const round = room.round
  if (!round || round.info.phase !== 'guessing' || round.info.guessingDeadline === null || Date.now() < round.info.guessingDeadline) return false
  round.info.phase = 'guessing-ended'
  if (round.timeout !== null) clearTimeout(round.timeout)
  round.timeout = null
  for (const [id, guess] of round.guesses) {
    if (guess.status === 'pending') round.guesses.set(id, { answer: null, status: 'missing' })
  }
  if (round.gallery) round.evaluations = evaluateRoundGuesses(round.gallery, round.prompts, round.guesses)
  startVoting(room)
  round.onEnded?.(toPublicRoom(room))
  return true
}

function advanceRoundIfDue(room: StoredRoom): void {
  finalizeDrawingIfDue(room)
  finalizeGuessingIfDue(room)
  finalizeVotingIfDue(room)
}

function eligibleVotingDrawings(room: StoredRoom, playerId: string): string[] {
  const round = room.round
  if (!round?.gallery || round.info.votingDeadline === null) return []
  return round.gallery.drawings.filter((drawing) => drawing.ownerId !== playerId && drawing.image !== null).map((drawing) => drawing.id)
}

function startVoting(room: StoredRoom): void {
  const round = room.round!
  const drawings = round.gallery?.drawings ?? []
  const skipped = drawings.length < 3
  round.info.phase = skipped ? 'voting-ended' : 'voting'
  round.info.votingDeadline = skipped ? null : Date.now() + GAME_CONFIG.VOTING_TIME_SECONDS * 1000
  for (const drawing of drawings) {
    round.votes.set(drawing.ownerId, {
      drawingId: null,
      status: skipped ? 'skipped' : eligibleVotingDrawings(room, drawing.ownerId).length ? 'pending' : 'unavailable',
    })
  }
  if (skipped) {
    openReview(room)
    return
  }
  const onDeadline = () => {
    if (rooms.get(room.code) !== room || room.round !== round || round.info.phase !== 'voting') return
    if (!finalizeVotingIfDue(room)) round.timeout = setTimeout(onDeadline, Math.max(1, round.info.votingDeadline! - Date.now()))
  }
  round.timeout = setTimeout(onDeadline, Math.max(1, round.info.votingDeadline! - Date.now()))
}

function finalizeVotingIfDue(room: StoredRoom): boolean {
  const round = room.round
  if (!round || round.info.phase !== 'voting' || round.info.votingDeadline === null || Date.now() < round.info.votingDeadline) return false
  round.info.phase = 'voting-ended'
  if (round.timeout !== null) clearTimeout(round.timeout)
  round.timeout = null
  for (const [id, vote] of round.votes) {
    if (vote.status === 'pending') round.votes.set(id, { drawingId: null, status: 'missing' })
  }
  openReview(room)
  round.onEnded?.(toPublicRoom(room))
  return true
}

function openReview(room: StoredRoom): void {
  const round = room.round!
  round.info.phase = 'review'
  for (const [guesserId, evaluation] of round.evaluations ?? []) {
    if (evaluation.result !== 'needs-review') continue
    const drawing = round.gallery?.drawings.find((entry) => entry.id === evaluation.drawingId)
    const answer = round.guesses.get(guesserId)?.answer
    const prompt = drawing ? round.prompts.get(drawing.ownerId) : undefined
    if (!drawing?.image || !answer || !prompt) throw new Error('Incomplete frozen review data')
    round.reviews.set(guesserId, {
      id: guesserId, image: drawing.image, prompt, answer,
      artistName: round.playerNames.get(drawing.ownerId)!,
      guesserName: round.playerNames.get(guesserId)!,
      decision: null, reviewerId: null,
    })
  }
}

function privateReviewSnapshot(room: StoredRoom, playerId: string): PrivateReviewState | null {
  const round = room.round
  if (!round || (round.info.phase !== 'review' && round.info.phase !== 'review-ended') ||
      !room.players.some((player) => player.id === playerId && player.isHost)) return null
  return { items: [...round.reviews.values()].map((item) => ({ ...item })) }
}

function reviewHost(socketId: string) {
  const membership = socketMemberships.get(socketId)
  const room = membership ? rooms.get(membership.roomCode) : undefined
  if (!membership || !room?.round || !room.players.some((player) => player.id === membership.playerId && player.isHost)) return null
  advanceRoundIfDue(room)
  return { room, round: room.round, playerId: membership.playerId }
}

export function submitReview(socketId: string, request: unknown): ReviewResponse {
  const host = reviewHost(socketId)
  if (!host) return { success: false, code: 'unauthorized', error: 'Only the current connected host can review answers.' }
  const { room, round, playerId } = host
  if (!request || typeof request !== 'object' || !('roundNumber' in request) || request.roundNumber !== round.info.number ||
      !('itemId' in request) || typeof request.itemId !== 'string' || !('decision' in request) ||
      (request.decision !== 'correct' && request.decision !== 'partial' && request.decision !== 'incorrect')) {
    return { success: false, code: 'invalid', error: 'Invalid review decision or round number.' }
  }
  const item = round.reviews.get(request.itemId)
  if (!item) return { success: false, code: 'invalid', error: 'This answer is not awaiting host review.' }
  if (item.decision) return item.decision === request.decision
    ? { success: true, review: privateReviewSnapshot(room, playerId) }
    : { success: false, code: 'locked', error: 'This review decision is locked.' }
  if (round.info.phase !== 'review') return { success: false, code: 'phase', error: 'Host review is not open.' }
  item.decision = request.decision
  item.reviewerId = playerId
  return { success: true, review: privateReviewSnapshot(room, playerId) }
}

export function getRoundResults(socketId: string): RoundResults | null {
  const membership = socketMemberships.get(socketId)
  const room = membership ? rooms.get(membership.roomCode) : undefined
  if (!membership || !room?.round || room.round.info.phase !== 'results' || !room.players.some((player) => player.id === membership.playerId)) return null
  const record = room.scoredRounds.get(room.round.info.number) ?? (room.status === 'finished' ? [...room.scoredRounds.values()].at(-1) : undefined)
  if (!record) return null
  const snapshot = structuredClone(record)
  for (const player of snapshot.players) player.hasLeft = !room.players.some((member) => member.id === player.playerId)
  return snapshot
}

export function finishReview(socketId: string, request: unknown): FinishReviewResponse {
  const host = reviewHost(socketId)
  if (!host) return { success: false, code: 'unauthorized', error: 'Only the current connected host can finish review.' }
  const { room, round } = host
  if (!request || typeof request !== 'object' || !('roundNumber' in request) || request.roundNumber !== round.info.number) {
    return { success: false, code: 'invalid', error: 'Invalid review round.' }
  }
  if (round.info.phase === 'results') return { success: true, room: toPublicRoom(room) }
  if (round.info.phase !== 'review') return { success: false, code: 'phase', error: 'Host review is not open.' }
  if ([...round.reviews.values()].some((item) => item.decision === null)) {
    return { success: false, code: 'incomplete', error: 'Decide every ambiguous answer before finishing review.' }
  }
  if (!round.gallery || !round.evaluations) throw new Error('Missing finalized round data')
  const results = calculateRoundResults({
    guessingOnly: round.info.number > GAME_CONFIG.TOTAL_ROUNDS && round.gallery.drawings.length === 2,
    roomCode: room.code, roundNumber: round.info.number, gallery: round.gallery,
    prompts: round.prompts, playerNames: round.playerNames, guesses: round.guesses,
    evaluations: round.evaluations, reviews: round.reviews, votes: round.votes,
    previousRounds: [...room.scoredRounds.values()],
  })
  room.scoredRounds.set(round.info.number, results)
  round.info.phase = 'results'
  if (round.info.number >= GAME_CONFIG.TOTAL_ROUNDS) settleGameOutcome(room, true)
  return { success: true, room: toPublicRoom(room) }
}

export function submitVote(socketId: string, request: unknown): VoteResponse {
  const membership = socketMemberships.get(socketId)
  const room = membership ? rooms.get(membership.roomCode) : undefined
  if (!membership || !room?.round || !room.players.some((player) => player.id === membership.playerId)) {
    return { success: false, code: 'unauthorized', error: 'No active round for this connection.' }
  }
  advanceRoundIfDue(room)
  const round = room.round
  if (!request || typeof request !== 'object' || !('roundNumber' in request) || request.roundNumber !== round.info.number ||
      !('drawingId' in request) || typeof request.drawingId !== 'string') {
    return { success: false, code: 'invalid', error: 'Invalid vote or round number.' }
  }
  const stored = round.votes.get(membership.playerId)
  const vote = stored ? { ...stored } : undefined
  if (vote?.status === 'submitted') {
    return vote.drawingId === request.drawingId ? { success: true, vote } : { success: false, code: 'locked', error: 'Your accepted vote is locked.', vote }
  }
  if (vote?.status === 'unavailable' || vote?.status === 'skipped') return { success: false, code: 'unavailable', error: 'Voting is unavailable for this round.', vote }
  advanceRoundIfDue(room)
  if (round.info.phase !== 'voting') return { success: false, code: 'expired', error: 'Voting is not open.', vote: round.votes.has(membership.playerId) ? { ...round.votes.get(membership.playerId)! } : undefined }
  if (!vote || !eligibleVotingDrawings(room, membership.playerId).includes(request.drawingId)) {
    return { success: false, code: 'invalid', error: 'Choose another player’s available drawing.' }
  }
  const accepted: PrivateVoteState = { drawingId: request.drawingId, status: 'submitted' }
  round.votes.set(membership.playerId, accepted)
  return { success: true, vote: { ...accepted } }
}

// Server-only inspection; never included in socket responses or public snapshots.
export function getRoundEvaluations(roomCode: string): Map<string, StoredGuessEvaluation> | null {
  const room = rooms.get(roomCode)
  if (!room) return null
  advanceRoundIfDue(room)
  const evaluations = room.round?.evaluations
  return evaluations ? new Map([...evaluations].map(([id, evaluation]) => [id, { ...evaluation }])) : null
}

export function submitGuess(socketId: string, request: unknown): GuessResponse {
  const membership = socketMemberships.get(socketId)
  const room = membership ? rooms.get(membership.roomCode) : undefined
  if (!membership || !room?.round || !room.players.some((player) => player.id === membership.playerId)) {
    return { success: false, code: 'unauthorized', error: 'No active round for this connection.' }
  }
  advanceRoundIfDue(room)
  const round = room.round
  if (!request || typeof request !== 'object' || !('roundNumber' in request) || request.roundNumber !== round.info.number ||
      !('answer' in request) || typeof request.answer !== 'string') {
    return { success: false, code: 'invalid', error: 'Invalid guess or round number.' }
  }
  const answer = request.answer.trim()
  if (!answer || answer.length > GAME_CONFIG.MAX_GUESS_LENGTH * 2 || Array.from(answer).length > GAME_CONFIG.MAX_GUESS_LENGTH) {
    return { success: false, code: 'invalid', error: 'Enter a guess between 1 and 200 characters.' }
  }
  const stored = round.guesses.get(membership.playerId)
  const guess = stored ? { ...stored } : undefined
  if (guess?.status === 'submitted') {
    return guess.answer === answer ? { success: true, guess } : { success: false, code: 'locked', error: 'Your accepted guess is locked.', guess }
  }
  if (guess?.status === 'unavailable') return { success: false, code: 'unavailable', error: 'Your assigned drawing is unavailable.', guess }
  advanceRoundIfDue(room)
  if (round.info.phase !== 'guessing') return { success: false, code: 'expired', error: 'Guessing is not open.', guess: round.guesses.has(membership.playerId) ? { ...round.guesses.get(membership.playerId)! } : undefined }
  if (!guess || !round.gallery?.assignments.has(membership.playerId)) return { success: false, code: 'unavailable', error: 'No guessing assignment is available.' }
  const accepted: PrivateGuessState = { answer, status: 'submitted' }
  round.guesses.set(membership.playerId, accepted)
  return { success: true, guess: { ...accepted } }
}

function deleteRoom(room: StoredRoom): void {
  if (room.round?.timeout !== null && room.round?.timeout !== undefined) clearTimeout(room.round.timeout)
  rooms.delete(room.code)
}

export function updateDrawing(socketId: string, request: unknown, submit = false): DrawingResponse {
  const membership = socketMemberships.get(socketId)
  const room = membership ? rooms.get(membership.roomCode) : undefined
  if (!membership || !room?.round || room.status !== 'playing' ||
      !room.players.some((player) => player.id === membership.playerId)) {
    return { success: false, code: 'unauthorized', error: 'No active drawing round for this connection.' }
  }
  finalizeDrawingIfDue(room)
  if (room.round.info.phase !== 'drawing') {
    return {
      success: false, code: 'expired', error: 'The drawing deadline has passed.',
      drawing: drawingSnapshot(room.round.drawings.get(membership.playerId)),
    }
  }
  if (!request || typeof request !== 'object' ||
      !('roundNumber' in request) || request.roundNumber !== room.round.info.number ||
      !('revision' in request) || typeof request.revision !== 'number' || !Number.isSafeInteger(request.revision) || request.revision < 1 ||
      !('image' in request) || (request.image !== null && typeof request.image !== 'string')) {
    return { success: false, code: 'invalid', error: 'Invalid drawing request or round number.' }
  }
  const previous = room.round.drawings.get(membership.playerId)
  const drawing = drawingSnapshot(previous)
  const sameRequest = request.revision === drawing.revision && request.image === drawing.image
  if (drawing.submitted) {
    if (submit && sameRequest) return { success: true, drawing }
    return { success: false, code: 'locked', error: 'Your drawing is already submitted and locked.', drawing }
  }
  if (sameRequest && !submit) return { success: true, drawing }
  if (request.revision <= drawing.revision) {
    return { success: false, code: 'stale', error: 'A newer drawing revision is already stored.', drawing }
  }
  if (!submit && previous?.lastCheckpointAt !== undefined &&
      Date.now() - previous.lastCheckpointAt < GAME_CONFIG.CHECKPOINT_INTERVAL_MS) {
    return { success: false, code: 'rate_limited', error: 'Drawing checkpoints are arriving too quickly.', drawing }
  }
  if (!validDrawingImage(request.image)) {
    return { success: false, code: 'invalid', error: 'Send a valid 800 by 600 PNG within the drawing size limit.' }
  }
  // Validation can take time; check again immediately before committing artwork.
  if (finalizeDrawingIfDue(room)) {
    return {
      success: false, code: 'expired', error: 'The drawing deadline has passed.',
      drawing: drawingSnapshot(room.round.drawings.get(membership.playerId)),
    }
  }
  const next = {
    image: request.image,
    revision: request.revision,
    submitted: submit,
    finalization: submit ? 'manual' as const : null,
    lastCheckpointAt: Date.now(),
  }
  room.round.drawings.set(membership.playerId, next)
  return { success: true, drawing: drawingSnapshot(next) }
}

export function validateGameStart(socketId: string): GameStartValidationResult {
  const membership = socketMemberships.get(socketId)

  if (!membership) {
    return { success: false, error: 'You are not in a room.' }
  }

  const room = rooms.get(membership.roomCode)

  if (!room) {
    return { success: false, error: 'Room no longer exists.' }
  }

  const player = room.players.find((candidate) => candidate.id === membership.playerId)

  if (!player) {
    return { success: false, error: 'Player not found in room.' }
  }

  if (!player.isHost) {
    return { success: false, error: 'Only the host can start the game.' }
  }

  if (room.status !== 'lobby') {
    return { success: false, error: 'The room is not in the lobby.' }
  }

  const publicRoom = toPublicRoom(room)
  const connectedPlayerCount = publicRoom.players.filter((candidate) => candidate.isConnected).length

  if (connectedPlayerCount < GAME_CONFIG.MIN_PLAYERS) {
    return {
      success: false,
      error: `At least ${GAME_CONFIG.MIN_PLAYERS} connected players are required to start.`,
    }
  }

  if (connectedPlayerCount !== publicRoom.players.length) {
    return {
      success: false,
      error: 'All room members must be connected to start.',
    }
  }

  return { success: true, room: publicRoom }
}

function captureFinishedGame(room: StoredRoom): void {
  if (room.status !== 'finished' || room.archive) return
  room.archive = structuredClone({
    id: room.gameId, roomCode: room.code, finishedAt: Date.now(),
    outcome: room.outcome, rounds: [...room.scoredRounds.values()],
    access: [...room.historyTokens].map(([playerId, token]) => ({ playerId,
      tokenHash: createHash('sha256').update(token).digest('hex') })),
  })
}

export function getFinishedGameArchive(roomCode: string): FinishedGameArchive | null {
  const room = rooms.get(roomCode)
  if (!room) return null
  captureFinishedGame(room)
  return room.archive ? structuredClone(room.archive) : null
}

export function startRoom(socketId: string, onEnded?: (room: RoomInfo) => void): StartRoomResponse {
  const result = validateGameStart(socketId)
  if (!result.success) return result

  // Validate and transition in the same synchronous operation.
  const room = rooms.get(result.room.code)!
  room.historyTokens = new Map(room.players.map(player => [player.id, randomBytes(32).toString('hex')]))
  beginRound(room, 1, onEnded)
  return { success: true, room: toPublicRoom(room) }
}

function settleGameOutcome(room: StoredRoom, compareScores: boolean): void {
  const latest = [...room.scoredRounds.values()].at(-1)
  if (!latest || latest.roundNumber < GAME_CONFIG.TOTAL_ROUNDS) return
  if (room.originalContenderIds === null) {
    const leaders = latest.players.filter((player) => player.rank === 1)
    if (leaders.length === 1) {
      room.outcome = { stage: 'winner', contenderIds: [], winnerId: leaders[0].playerId }
      room.status = 'finished'
      return
    }
    room.originalContenderIds = leaders.map((player) => player.playerId)
  }
  const eligible = room.originalContenderIds.filter((id) => room.players.some((player) => player.id === id))
  const contenders = latest.players.filter((player) => eligible.includes(player.playerId))
  const highest = contenders.length ? Math.max(...contenders.map((player) => player.cumulativeTotal)) : 0
  const leaders = contenders.filter((player) => player.cumulativeTotal === highest)
  const resolved = eligible.length <= 1 || (compareScores && leaders.length === 1)
  room.outcome = { stage: resolved ? eligible.length ? 'winner' : 'no-winner' : 'sudden-death', contenderIds: eligible, winnerId: resolved ? leaders[0]?.playerId ?? null : null }
  room.status = resolved ? 'finished' : 'playing'
  if (resolved && room.round) {
    if (room.round.timeout !== null) clearTimeout(room.round.timeout)
    room.round.timeout = null
    room.round.info.phase = 'results'
  }
}

function settleContenderDeparture(room: StoredRoom): void {
  if (room.outcome.stage === 'sudden-death') settleGameOutcome(room, false)
}

export function nextRound(socketId: string, request: unknown): StartRoomResponse {
  const host = reviewHost(socketId)
  if (!host) return { success: false, error: 'Only the current connected host can advance rounds.' }
  const { room, round } = host
  if (!request || typeof request !== 'object' || !('roundNumber' in request) || !Number.isSafeInteger(request.roundNumber)) {
    return { success: false, error: 'Invalid round number.' }
  }
  // A retry for the previous results screen must never advance twice.
  if (request.roundNumber === round.info.number - 1 && room.scoredRounds.has(request.roundNumber as number)) {
    return { success: true, room: toPublicRoom(room) }
  }
  if (request.roundNumber !== round.info.number) return { success: false, error: 'The room has already moved to another round.' }
  if (room.status !== 'playing' || (round.info.number >= GAME_CONFIG.TOTAL_ROUNDS && room.outcome.stage !== 'sudden-death')) return { success: false, error: 'The game is complete.' }
  if (round.info.phase !== 'results') return { success: false, error: 'Finish the current round before advancing.' }
  const players = toPublicRoom(room).players
  if (players.filter((player) => player.isConnected).length < GAME_CONFIG.MIN_PLAYERS) return { success: false, error: 'At least two connected players are required for the next round.' }
  if (players.some((player) => !player.isConnected)) return { success: false, error: 'Wait for remaining players to reconnect before advancing.' }
  beginRound(room, round.info.number + 1, round.onEnded)
  return { success: true, room: toPublicRoom(room) }
}

function beginRound(room: StoredRoom, number: number, onEnded?: (room: RoomInfo) => void): void {
  const prompts = selectRoundPrompts(room.players.length)
  const priorNames = room.round?.playerNames ?? new Map<string, string>()
  const playerNames = new Map([...priorNames, ...room.players.map((player): [string, string] => [player.id, player.displayName])])
  room.round = {
    info: {
      number, totalRounds: GAME_CONFIG.TOTAL_ROUNDS, phase: 'drawing',
      deadline: Date.now() + GAME_CONFIG.DRAWING_TIME_SECONDS * 1000,
      guessingDeadline: null,
      votingDeadline: null,
    },
    prompts: new Map(room.players.map((player, index) => [player.id, prompts[index]])),
    drawings: new Map(),
    guesses: new Map(),
    evaluations: null,
    votes: new Map(),
    playerNames,
    reviews: new Map(),
    timeout: null,
    onEnded,
    gallery: null,
  }
  room.status = 'playing'
  const round = room.round
  function onDeadline() {
    if (rooms.get(room.code) !== room || room.round !== round || round.info.phase !== 'drawing') return
    if (!finalizeDrawingIfDue(room)) {
      round.timeout = setTimeout(onDeadline, Math.max(1, round.info.deadline - Date.now()))
    }
  }
  round.timeout = setTimeout(onDeadline, Math.max(1, round.info.deadline - Date.now()))
}

export function createRoom(displayName: string): RoomResponse {
  const name = displayName.trim()

  if (name.length < 2 || name.length > 20) {
    return {
      success: false,
      error: 'Display name must be between 2 and 20 characters.',
    }
  }

  const player: StoredPlayer = {
    id: randomUUID(),
    displayName: name,
    sessionToken: randomBytes(32).toString('hex'),
    isHost: true,
  }

  const room: StoredRoom = {
    gameId: randomUUID(),
    archive: null,
    historyTokens: new Map(),
    outcome: { stage: 'normal', contenderIds: [], winnerId: null },
    originalContenderIds: null,
    scoredRounds: new Map(),
    code: generateRoomCode(),
    players: [player],
    status: 'lobby',
    round: null,
  }

  rooms.set(room.code, room)

  return {
    success: true,
    room: toPublicRoom(room),
    playerId: player.id,
    sessionToken: player.sessionToken,
  }
}


export function joinRoom(
  displayName: string,
  roomCode: string,
): RoomResponse {
  const name = displayName.trim()
  const code = roomCode.trim().toUpperCase()

  if (name.length < 2 || name.length > 20) {
    return {
      success: false,
      error: 'Display name must be between 2 and 20 characters.',
    }
  }

  if (!/^[A-Z0-9]{6}$/.test(code)) {
    return {
      success: false,
      error: 'Room code must contain 6 letters or numbers.',
    }
  }

  const room = rooms.get(code)

  if (!room) {
    return {
      success: false,
      error: 'Room not found.',
    }
  }

  if (room.status !== 'lobby') {
    return {
      success: false,
      error: 'This game has already started.',
    }
  }

  if (room.players.length >= GAME_CONFIG.MAX_PLAYERS) {
    return {
      success: false,
      error: 'This room is full.',
    }
  }

  const nameTaken = room.players.some(
    (player) =>
      player.displayName.toLowerCase() === name.toLowerCase(),
  )

  if (nameTaken) {
    return {
      success: false,
      error: 'This display name is already taken in the room.',
    }
  }

  const player: StoredPlayer = {
    id: randomUUID(),
    displayName: name,
    sessionToken: randomBytes(32).toString('hex'),
    isHost: false,
  }

  
    room.players.push(player)

    return {
    success: true,
    room: toPublicRoom(room),
    playerId: player.id,
    sessionToken: player.sessionToken,
    }

}


export function leaveRoom(socketId: string): {
  success: boolean
  error?: string
  roomCode?: string
  room?: RoomInfo
  closed?: boolean
} {
  const membership = socketMemberships.get(socketId)

  if (!membership) {
    return {
      success: false,
      error: 'You are not in a room.',
    }
  }

  const room = rooms.get(membership.roomCode)

  socketMemberships.delete(socketId)

  if (!room) {
    return {
      success: false,
      error: 'Room no longer exists.',
    }
  }

  const playerIndex = room.players.findIndex(
    (player) => player.id === membership.playerId,
  )

  if (playerIndex === -1) {
    return {
      success: false,
      error: 'Player not found in room.',
    }
  }

  const [leavingPlayer] = room.players.splice(playerIndex, 1)

  if (room.players.length === 0) {
    deleteRoom(room)

    return {
      success: true,
      roomCode: room.code,
      closed: true,
    }
  }

  if (leavingPlayer.isHost) {
    room.players[0].isHost = true
  }

  settleContenderDeparture(room)

  return {
    success: true,
    roomCode: room.code,
    room: toPublicRoom(room),
    closed: false,
  }
}


export function startDisconnectGracePeriod(
  socketId: string,
  onExpired: (roomCode: string, room?: RoomInfo) => void,
): RoomInfo | null {
  const membership = socketMemberships.get(socketId)

  if (!membership) {
    return null
}

  socketMemberships.delete(socketId)

  const { roomCode, playerId } = membership

  const existing = pendingDisconnects.get(playerId)

  if (existing) {
    clearTimeout(existing.timeout)
  }

  const timeout = setTimeout(() => {
    const pending = pendingDisconnects.get(playerId)

    if (!pending || pending.timeout !== timeout) {
      return
    }

    pendingDisconnects.delete(playerId)

    const room = rooms.get(roomCode)

    if (!room) {
      return
    }

    const playerIndex = room.players.findIndex(
      (player) => player.id === playerId,
    )

    if (playerIndex === -1) {
      return
    }

    const [removedPlayer] = room.players.splice(playerIndex, 1)

    if (room.players.length === 0) {
      deleteRoom(room)
      onExpired(roomCode)
      return
    }

    if (removedPlayer.isHost) {
      room.players[0].isHost = true
    }

    settleContenderDeparture(room)

    onExpired(roomCode, toPublicRoom(room))
  }, RECONNECT_GRACE_PERIOD_MS)

  pendingDisconnects.set(playerId, {
    roomCode,
    playerId,
    timeout,
  })

  const room = rooms.get(roomCode)

  return room ? toPublicRoom(room) : null
}

type ReconnectRoomResult = RoomResponse & {
  supersededSocketId?: string
}

export function reconnectRoom(
  socketId: string,
  roomCode: string,
  playerId: string,
  sessionToken: string,
): ReconnectRoomResult {
//   if (socketMemberships.has(socketId)) {
//     return {
//       success: false,
//       error: 'This connection already belongs to a room.',
//     }
//   }

  const code = roomCode.trim().toUpperCase()
  const room = rooms.get(code)

  if (!room) {
    return {
      success: false,
      error: 'Room no longer exists.',
    }
  }

  const player = room.players.find(
    (candidate) => candidate.id === playerId,
  )

  if (!player || player.sessionToken !== sessionToken) {
    return {
      success: false,
      error: 'Invalid player session.',
    }
  }

    const existingMembership = socketMemberships.get(socketId)

    if (existingMembership) {
    const isSamePlayer =
        existingMembership.roomCode === code &&
        existingMembership.playerId === player.id

    if (!isSamePlayer) {
        return {
        success: false,
        error: 'This connection already belongs to a room.',
        }
    }

    // The same authenticated player is already registered
    // on this socket. Treat the repeated request as successful.
    return {
        success: true,
        room: toPublicRoom(room),
        playerId: player.id,
        sessionToken: player.sessionToken,
    }
    }

  // Cancel any pending removal for this player.
  const pending = pendingDisconnects.get(player.id)

  if (pending) {
    clearTimeout(pending.timeout)
    pendingDisconnects.delete(player.id)
  }

  // A fast refresh may connect before the old socket disconnects.
  // Remove the old socket's membership before registering the new one.
  const previousSocketId = findActivePlayerSocket(code, player.id)

  if (previousSocketId && previousSocketId !== socketId) {
    socketMemberships.delete(previousSocketId)
  }

  registerSocketMembership(socketId, code, player.id)

    return {
        success: true,
        room: toPublicRoom(room),
        playerId: player.id,
        sessionToken: player.sessionToken,
        supersededSocketId: previousSocketId,
    }

}


