import { useState } from 'react'
import type { HistoryAccess } from '../lib/historyAccess'
import { historyLink, openHistory } from '../lib/historyAccess'
import Button from './ui/Button'

export default function GameHistoryActions({ access }: { access: HistoryAccess }) {
  const [message, setMessage] = useState('')
  const [showManualLink, setShowManualLink] = useState(false)
  function offerManualCopy() {
    setShowManualLink(true)
    setMessage('Automatic copying is unavailable. Press and hold the private link below, or select it, then choose Copy. Anyone with this link can view the saved game.')
  }
  async function copy() {
    if (!window.isSecureContext || !navigator.clipboard?.writeText) {
      offerManualCopy()
      return
    }
    try {
      await navigator.clipboard.writeText(historyLink(access))
      setShowManualLink(false)
      setMessage('Private link copied. Anyone with this link can view the saved game once it finishes.')
    } catch { offerManualCopy() }
  }
  return <div className="space-y-3 rounded-xl border border-slate-600 p-4">
    <p className="text-sm text-game-muted">Saved results become available after the game finishes. Keep your access link private.</p>
    <Button variant="secondary" fullWidth onClick={copy}>Copy private history link</Button>
    <Button variant="secondary" fullWidth onClick={() => openHistory(access)}>View saved game</Button>
    {message && <p role="status" className="text-sm">{message}</p>}
    {showManualLink && <label className="block text-sm font-semibold">
      Private history link
      <textarea readOnly rows={4} value={historyLink(access)}
        onFocus={event => event.currentTarget.select()}
        className="mt-2 block w-full resize-none rounded-lg border border-slate-600 bg-game-bg p-3 font-mono text-xs font-normal"
        spellCheck={false} autoCapitalize="off" />
    </label>}
  </div>
}
