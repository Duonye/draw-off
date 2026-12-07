import type { RoomSuccessResponse } from '@draw-off/shared'
import { clearDrawingDrafts } from './drawingDraft'
import { createGuestSessionStore } from './guestSessionStore'
export type { GuestSession } from './guestSessionStore'
const store = createGuestSessionStore(() => window.sessionStorage, () => clearDrawingDrafts())
export function saveGuestSession(response: RoomSuccessResponse): void {
  store.save({ roomCode: response.room.code, playerId: response.playerId, sessionToken: response.sessionToken })
}
export const loadGuestSession = store.load
export const clearGuestSession = store.clear
export const getGuestSessionWarning = store.getWarning
export const subscribeGuestSessionWarning = store.subscribe
