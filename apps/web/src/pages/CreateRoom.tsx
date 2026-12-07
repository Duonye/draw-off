
import { useState } from 'react'
import type { FormEvent } from 'react'
import { GAME_CONFIG } from '@draw-off/shared'

import Button from '../components/ui/Button'
import Card from '../components/ui/Card'
import Input from '../components/ui/Input'

interface CreateRoomProps {
  pending: boolean
  onBack: () => void
  onCreate: (displayName: string) => void
}

export default function CreateRoom({
  pending,
  onBack,
  onCreate,
}: CreateRoomProps) {
    
  const [displayName, setDisplayName] = useState('')
  const [nameError, setNameError] = useState('')

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (pending) return

    const name = displayName.trim()

    if (name.length < 2 || name.length > 20) {
      setNameError('Your name must be between 2 and 20 characters.')
      return
    }

    setNameError('')

    onCreate(name)
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-game-bg px-4 py-8 text-game-text">
      <div className="w-full max-w-md">
        {/* Page heading */}
        <div className="mb-8 text-center">
          <div aria-hidden="true" className="mb-4 text-5xl">
            🎉
          </div>

          <h1 className="text-4xl font-black">
            Create a <span className="text-game-primary">Room</span>
          </h1>

          <p className="mt-3 text-game-muted">
            Start a new drawing challenge with your friends!
          </p>
        </div>

        <Card>
          <form onSubmit={handleSubmit} noValidate aria-busy={pending}>
            <div className="space-y-6">
              <Input
                label="Your display name"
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
                error={nameError}
              />

              {/* Game information */}
              <div className="space-y-3 rounded-xl bg-game-bg p-4">
                <h2 className="font-bold text-game-text">
                  Game Settings
                </h2>

                <p className="text-sm text-game-muted">
                  👥 2–8 Players
                </p>

                <p className="text-sm text-game-muted">
                  ⏱️ {GAME_CONFIG.DRAWING_TIME_SECONDS}-second drawing rounds
                </p>

                <p className="text-sm text-game-muted">
                  🏆 5 rounds per game
                </p>
              </div>

              <Button type="submit" variant="primary" fullWidth disabled={pending}>
                {pending ? 'Creating room…' : '🎮 Create Room'}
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
