const KEY = 'draw-off:guest-session'
export interface GuestSession { roomCode: string; playerId: string; sessionToken: string }
type StorageAccess = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>
function copy(value: GuestSession): GuestSession {
  return { roomCode: value.roomCode, playerId: value.playerId, sessionToken: value.sessionToken }
}
function valid(value: unknown): value is GuestSession {
  if (typeof value !== 'object' || value === null) return false
  const item = value as Partial<GuestSession>
  return typeof item.roomCode === 'string' && /^[A-Z0-9]{6}$/.test(item.roomCode)
    && typeof item.playerId === 'string' && item.playerId.trim().length > 0 && item.playerId.length <= 100
    && typeof item.sessionToken === 'string' && /^[a-f0-9]{64}$/i.test(item.sessionToken)
}
export function createGuestSessionStore(getStorage: () => StorageAccess, clearDrafts: () => boolean = () => true) {
  let session: GuestSession | null | undefined
  let warning: string | null = null
  const listeners = new Set<() => void>()
  function setWarning(next: string | null) {
    if (warning === next) return
    warning = next
    listeners.forEach(listener => listener())
  }
  function clear() {
    // Clear memory first so failed storage cleanup cannot restore this session.
    session = null
    let cleared = true
    try { getStorage().removeItem(KEY) } catch { cleared = false }
    try { if (!clearDrafts()) cleared = false } catch { cleared = false }
    setWarning(cleared ? null : 'Saved room data could not be fully cleared. This tab will not restore the old session.')
  }
  return {
    save(value: GuestSession) {
      session = copy(value)
      try {
        getStorage().setItem(KEY, JSON.stringify(session))
        setWarning(null)
      } catch {
        setWarning('Your room session is available only in this tab. Browser storage is full or unavailable; refreshing or closing the tab may lose access to the room.')
      }
    },
    load(): GuestSession | null {
      if (session !== undefined) return session ? copy(session) : null
      let stored: string | null
      try { stored = getStorage().getItem(KEY) } catch {
        session = null
        setWarning('Browser storage is unavailable. You can play in this tab, but refreshing or closing it may lose your room session.')
        return null
      }
      if (stored === null) { session = null; return null }
      try {
        const parsed: unknown = JSON.parse(stored)
        if (valid(parsed)) { session = copy(parsed); return copy(session) }
      } catch { /* Invalid saved data is removed below. */ }
      clear()
      if (!warning) setWarning('The saved room session was invalid and has been cleared. Create or join a room to continue.')
      return null
    },
    clear,
    getWarning: () => warning,
    subscribe(listener: () => void) {
      listeners.add(listener)
      return () => { listeners.delete(listener) }
    },
  }
}
