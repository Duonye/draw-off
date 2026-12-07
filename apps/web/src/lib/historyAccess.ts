export interface HistoryAccess { gameId: string; accessToken: string }
const prefix = 'draw-off:history:'
const memory = new Map<string, HistoryAccess>()
export function validHistoryAccess(value: unknown): value is HistoryAccess {
  if (!value || typeof value !== 'object') return false
  const access = value as Partial<HistoryAccess>
  return typeof access.gameId === 'string' && /^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(access.gameId)
    && typeof access.accessToken === 'string' && /^[a-f0-9]{64}$/.test(access.accessToken)
}
export function rememberHistoryAccess(access: HistoryAccess) {
  if (!validHistoryAccess(access)) return
  memory.set(access.gameId, { ...access })
  try { sessionStorage.setItem(prefix + access.gameId, JSON.stringify(access)) } catch { /* Keep access in memory for this tab. */ }
}
export function storedHistoryAccess(): HistoryAccess[] {
  try {
    for (let index = 0; index < sessionStorage.length; index++) {
      const key = sessionStorage.key(index)
      if (!key?.startsWith(prefix)) continue
      try {
        const value: unknown = JSON.parse(sessionStorage.getItem(key) ?? 'null')
        if (validHistoryAccess(value)) memory.set(value.gameId, value)
      } catch { /* Ignore malformed local entries. */ }
    }
  } catch { /* Browser storage may be blocked. */ }
  return [...memory.values()].map(value => ({ ...value }))
}
export function historyLink(access: HistoryAccess) {
  return `${window.location.origin}/#history/${access.gameId}/${access.accessToken}`
}
export function openHistory(access: HistoryAccess) {
  rememberHistoryAccess(access)
  window.location.hash = `history/${access.gameId}`
}
