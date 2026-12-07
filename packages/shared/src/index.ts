
/**
 * Shared types and utilities for Draw Off!
 *
 * Socket.IO event contracts will be added here.
 */

export const GAME_CONFIG = {
  MAX_GUESS_LENGTH: 200,
  MIN_PLAYERS: 2,
  MAX_PLAYERS: 8,
  TOTAL_ROUNDS: 5,
  DRAWING_TIME_SECONDS: 90,
  GUESSING_TIME_SECONDS: 45,
  VOTING_TIME_SECONDS: 45,
  ROOM_CODE_LENGTH: 6,
  DRAWING_WIDTH: 800,
  DRAWING_HEIGHT: 600,
  MAX_DRAWING_DATA_URL_LENGTH: 700_000,
  CHECKPOINT_INTERVAL_MS: 750,
} as const

export type {
  GameOutcome,
  RoundResults,
  RoundScore,
  DrawingResult,
  ReviewDecision,
  PrivateReviewItem,
  PrivateReviewState,
  ReviewRequest,
  ReviewResponse,
  FinishReviewResponse,
  PrivateVoteState,
  VoteRequest,
  VoteResponse,
  PrivateGuessState,
  GuessRequest,
  GuessResponse,
  PlayerInfo,
  RoomInfo,
  RoundInfo,
  PrivateRoundState,
  GalleryDrawing,
  RoundGallery,
  PrivateDrawingState,
  DrawingRequest,
  DrawingResponse,
  CreateRoomRequest,
  JoinRoomRequest,
  ReconnectRoomRequest,
  RoomSuccessResponse,
  RoomErrorResponse,
  RoomResponse,
  StartRoomResponse,
  ClientToServerEvents,
  ServerToClientEvents,
} from './socket-events.js'
