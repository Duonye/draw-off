export interface PlayerInfo {
  id: string
  displayName: string
  isHost: boolean
  isConnected: boolean
}

export interface RoundInfo {
  number: number
  totalRounds: number
  phase: 'drawing' | 'drawing-ended' | 'guessing' | 'guessing-ended' | 'voting' | 'voting-ended' | 'review' | 'review-ended' | 'results'
  deadline: number
  guessingDeadline: number | null
  votingDeadline: number | null
}

export interface PrivateDrawingState {
  image: string | null
  revision: number
  submitted: boolean
  finalization: 'manual' | 'automatic' | 'missing' | null
}

export interface DrawingRequest {
  roundNumber: number
  revision: number
  image: string | null
}

export type DrawingResponse =
  | { success: true; drawing: PrivateDrawingState }
  | {
      success: false
      error: string
      code: 'invalid' | 'unauthorized' | 'stale' | 'locked' | 'rate_limited' | 'expired'
      drawing?: PrivateDrawingState
    }

export interface PrivateGuessState {
  answer: string | null
  status: 'pending' | 'submitted' | 'missing' | 'unavailable'
}

export interface GuessRequest { roundNumber: number; answer: string }
export interface PrivateVoteState {
  drawingId: string | null
  status: 'pending' | 'submitted' | 'missing' | 'unavailable' | 'skipped'
}
export interface VoteRequest { roundNumber: number; drawingId: string }
export type VoteResponse =
  | { success: true; vote: PrivateVoteState }
  | { success: false; code: 'invalid' | 'unauthorized' | 'locked' | 'expired' | 'unavailable' | 'rate_limited'; error: string; vote?: PrivateVoteState }
export type GuessResponse =
  | { success: true; guess: PrivateGuessState }
  | { success: false; code: 'invalid' | 'unauthorized' | 'unavailable' | 'locked' | 'expired' | 'rate_limited'; error: string; guess?: PrivateGuessState }

export interface PrivateRoundState {
  historyAccess?: { gameId: string; accessToken: string }
  results: RoundResults | null
  review: PrivateReviewState | null
  roomCode: string
  playerId: string
  roundNumber: number
  prompt: string
  drawing: PrivateDrawingState
  phase: RoundInfo['phase']
  deadline: number
  guessingDeadline: number | null
  votingDeadline: number | null
  vote: PrivateVoteState | null
  eligibleVotingDrawingIds: string[]
  guess: PrivateGuessState | null
  serverTime: number
  assignedDrawingId: string | null
}

export interface RoundScore {
  playerId: string
  displayName: string
  guessingPoints: number
  drawingPoints: number
  creativityPoints: number
  roundTotal: number
  cumulativeTotal: number
  rank: number
  hasLeft: boolean
}
export interface DrawingResult {
  drawingId: string
  image: string | null
  prompt: string
  artistId: string
  artistName: string
  guesserId: string | null
  guesserName: string | null
  answer: string | null
  outcome: 'correct' | 'partial' | 'incorrect' | 'missing' | 'unavailable'
  source: 'automatic' | 'host' | 'none'
  reviewerName: string | null
  reviewerId: string | null
  guesserPoints: number
  artistPoints: number
  voteCount: number
}
export interface RoundResults {
  scoringMode: 'standard' | 'guessing-only'
  roomCode: string
  roundNumber: number
  players: RoundScore[]
  drawings: DrawingResult[]
}

export type ReviewDecision = 'correct' | 'partial' | 'incorrect'
export interface PrivateReviewItem {
  id: string
  image: string
  prompt: string
  answer: string
  artistName: string
  guesserName: string
  decision: ReviewDecision | null
  reviewerId: string | null
}
export interface PrivateReviewState { items: PrivateReviewItem[] }
export interface ReviewRequest { roundNumber: number; itemId: string; decision: ReviewDecision }
export type ReviewResponse =
  | { success: true; review: PrivateReviewState | null }
  | { success: false; code: 'unauthorized' | 'invalid' | 'locked' | 'phase' | 'rate_limited'; error: string }
export type FinishReviewResponse =
  | { success: true; room: RoomInfo }
  | { success: false; code: 'unauthorized' | 'invalid' | 'incomplete' | 'phase' | 'rate_limited'; error: string }

export interface GalleryDrawing {
  id: string
  image: string | null
}

export interface RoundGallery {
  roomCode: string
  roundNumber: number
  drawings: GalleryDrawing[]
}

export interface GameOutcome {
  stage: 'normal' | 'sudden-death' | 'winner' | 'no-winner'
  contenderIds: string[]
  winnerId: string | null
}

export interface RoomInfo {
  outcome: GameOutcome
  code: string
  players: PlayerInfo[]
  status: 'lobby' | 'playing' | 'finished'
  round: RoundInfo | null
}

export interface CreateRoomRequest {
  displayName: string
}

export interface JoinRoomRequest {
  displayName: string
  roomCode: string
}

export interface ReconnectRoomRequest {
  roomCode: string
  playerId: string
  sessionToken: string
}


export interface RoomSuccessResponse {
  success: true
  room: RoomInfo
  playerId: string
  sessionToken: string
}

export interface RoomErrorResponse {
  success: false
  error: string
}

export type RoomResponse =
  | RoomSuccessResponse
  | RoomErrorResponse

export type StartRoomResponse =
  | { success: true; room: RoomInfo }
  | RoomErrorResponse

export interface ClientToServerEvents {
  'round:next': (request: { roundNumber: number }, callback: (response: StartRoomResponse) => void) => void
  'review:submit': (request: ReviewRequest, callback: (response: ReviewResponse) => void) => void
  'review:finish': (request: { roundNumber: number }, callback: (response: FinishReviewResponse) => void) => void
  'vote:submit': (request: VoteRequest, callback: (response: VoteResponse) => void) => void
  'guess:submit': (request: GuessRequest, callback: (response: GuessResponse) => void) => void
  'drawing:checkpoint': (request: DrawingRequest, callback: (response: DrawingResponse) => void) => void
  'drawing:submit': (request: DrawingRequest, callback: (response: DrawingResponse) => void) => void
  'room:start': (callback: (response: StartRoomResponse) => void) => void

  'room:create': (
    request: CreateRoomRequest,
    callback: (response: RoomResponse) => void
  ) => void

  'room:join': (
    request: JoinRoomRequest,
    callback: (response: RoomResponse) => void
  ) => void

  'room:leave': (
    callback: (response: {
      success: boolean
      error?: string
    }) => void
  ) => void

    'room:reconnect': (
    request: ReconnectRoomRequest,
    callback: (response: RoomResponse) => void
    ) => void

}

export interface ServerToClientEvents {
  'round:gallery': (gallery: RoundGallery) => void
  'round:private': (state: PrivateRoundState) => void

  'room:updated': (room: RoomInfo) => void

  'room:closed': (reason: string) => void

  'room:error': (message: string) => void
}

