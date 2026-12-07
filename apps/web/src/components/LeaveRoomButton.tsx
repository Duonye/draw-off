import { useId, useRef } from 'react'
import Button from './ui/Button'

export default function LeaveRoomButton({ onConfirm }: { onConfirm: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const stay = useRef<HTMLButtonElement>(null)
  const titleId = useId()
  const descriptionId = useId()

  function askToLeave() {
    dialog.current?.showModal()
    stay.current?.focus()
  }

  return <>
    <Button variant="secondary" fullWidth onClick={askToLeave}>Leave Room</Button>
    <dialog ref={dialog} aria-labelledby={titleId} aria-describedby={descriptionId}
      className="fixed inset-0 m-auto w-[calc(100%-2rem)] max-w-md rounded-2xl border border-slate-600 bg-game-surface p-6 text-game-text backdrop:bg-black/70">
      <h2 id={titleId} className="text-xl font-bold">Leave this room?</h2>
      <p id={descriptionId} className="mt-3 text-game-muted">Leaving ends your player session. You will not be able to restore it by refreshing.</p>
      <div className="mt-6 space-y-3">
        <Button variant="danger" fullWidth onClick={() => {
          dialog.current?.close()
          onConfirm()
        }}>Confirm leave</Button>
        <Button ref={stay} variant="secondary" fullWidth onClick={() => dialog.current?.close()}>Stay in room</Button>
      </div>
    </dialog>
  </>
}
