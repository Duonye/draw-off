const PREFIX = 'draw-off:drawing-draft:'
const PNG_PREFIX = 'data:image/png;base64,'
const MAX_IMAGE_LENGTH = 3_000_000

type DraftStorage = Pick<Storage, 'getItem' | 'setItem' | 'removeItem' | 'key' | 'length'>

export function drawingDraftKey(roomCode: string, playerId: string, roundNumber: number): string {
  return PREFIX + JSON.stringify([roomCode, playerId, roundNumber])
}

function validImage(image: string): boolean {
  return image.startsWith(PNG_PREFIX) && image.length > PNG_PREFIX.length && image.length <= MAX_IMAGE_LENGTH
}

export function readDrawingDraft(key: string, storage?: DraftStorage): {
  image: string | null
  warning: string | null
} {
  try {
    const image = (storage ?? window.sessionStorage).getItem(key)
    if (image === null) return { image: null, warning: null }
    if (!validImage(image)) {
      return { image: null, warning: 'The saved drawing is invalid and could not be restored.' }
    }
    return { image, warning: null }
  } catch {
    return { image: null, warning: 'Browser storage is unavailable. Your drawing may not survive a refresh.' }
  }
}

export function saveDrawingDraft(key: string, image: string, storage?: DraftStorage): string | null {
  if (!validImage(image)) return 'This drawing could not be saved for refresh recovery.'
  try {
    (storage ?? window.sessionStorage).setItem(key, image)
    return null
  } catch {
    return 'Your latest drawing could not be saved. Browser storage may be full or unavailable; refreshing may lose recent changes.'
  }
}

export function removeDrawingDraft(key: string, storage?: DraftStorage): string | null {
  try {
    (storage ?? window.sessionStorage).removeItem(key)
    return null
  } catch {
    return 'The saved draft could not be cleared. Refreshing may restore an older drawing.'
  }
}

export function clearDrawingDrafts(storage?: DraftStorage): boolean {
  try {
    const target = storage ?? window.sessionStorage
    const keys: string[] = []
    for (let index = 0; index < target.length; index++) {
      const key = target.key(index)
      if (key?.startsWith(PREFIX)) keys.push(key)
    }
    for (const key of keys) target.removeItem(key)
    return true
  } catch {
    return false
  }
}
