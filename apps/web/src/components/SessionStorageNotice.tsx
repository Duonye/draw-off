import { useSyncExternalStore } from 'react'
import { getGuestSessionWarning, subscribeGuestSessionWarning } from '../lib/guestSession'
export default function SessionStorageNotice() {
  const warning = useSyncExternalStore(subscribeGuestSessionWarning, getGuestSessionWarning)
  return warning ? (
    <p role="status" className="border-b border-amber-400/40 bg-amber-950 px-4 py-3 text-center text-sm text-amber-200">
      {warning}
    </p>
  ) : null
}
