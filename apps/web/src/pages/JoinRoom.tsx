
import { useState } from 'react'
import type { FormEvent } from 'react'

import Button from '../components/ui/Button'
import Card from '../components/ui/Card'
import Input from '../components/ui/Input'

interface JoinRoomProps {
  pending: boolean
  onBack: () => void
  onJoin: (displayName: string, roomCode: string) => void
}

export default function JoinRoom({
  pending,
  onBack,
  onJoin,
}: JoinRoomProps){

  const [displayName, setDisplayName] = useState('')
  const [roomCode, setRoomCode] = useState('')
  const [errors, setErrors] = useState({
    displayName: '',
    roomCode: '',
  })

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (pending) return

    const name = displayName.trim()
    const code = roomCode.trim().toUpperCase()

    const newErrors = {
      displayName:
        name.length < 2 || name.length > 20
          ? 'Your name must be between 2 and 20 characters.'
          : '',
      roomCode:
        !/^[A-Z0-9]{6}$/.test(code)
          ? 'Enter a valid 6-character room code.'
          : '',
    }

    setErrors(newErrors)

    if (newErrors.displayName || newErrors.roomCode) {
      return
    }

    onJoin(name, code)
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-game-bg px-4 py-8 text-game-text">
      <div className="w-full max-w-md">
        <div className="mb-8 text-center">
          <div aria-hidden="true" className="mb-4 text-5xl">
            🎨
          </div>

          <h1 className="text-4xl font-black">
            Join a <span className="text-game-secondary">Room</span>
          </h1>

          <p className="mt-3 text-game-muted">
            Enter your name and the room code shared by your host.
          </p>
        </div>

        <Card>
          <form onSubmit={handleSubmit} noValidate aria-busy={pending}>
            <div className="space-y-5">
              <Input
                label="Display name"
                disabled={pending}
                placeholder="e.g. SketchMaster"
                value={displayName}
                onChange={(event) =>
                  setDisplayName(event.target.value)
                }
                maxLength={20}
                autoComplete="nickname"
                required
                fullWidth
                error={errors.displayName}
              />

              <Input
                label="Room code"
                disabled={pending}
                placeholder="e.g. ABC123"
                value={roomCode}
                onChange={(event) =>
                  setRoomCode(event.target.value.toUpperCase())
                }
                maxLength={6}
                autoCapitalize="characters"
                autoComplete="off"
                required
                fullWidth
                error={errors.roomCode}
              />

              <Button type="submit" variant="primary" fullWidth disabled={pending}>
                {pending ? 'Joining room…' : '🚀 Join Room'}
              </Button>
            </div>
          </form>
        </Card>

        <div className="mt-6 text-center">
          <button
            type="button"
            onClick={onBack}
            disabled={pending}
            className="font-semibold text-game-secondary transition-colors hover:text-game-primary"
          >
            ← Back to Home
          </button>
        </div>
      </div>
    </main>
  )
}
