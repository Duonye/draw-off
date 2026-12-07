import Button from '../components/ui/Button'
import LeaveRoomButton from '../components/LeaveRoomButton'
import Card from '../components/ui/Card'
import { GAME_CONFIG } from '@draw-off/shared'
import type { PlayerInfo } from '@draw-off/shared'

interface RoomLobbyProps {
  roomCode: string
  players: PlayerInfo[]
  connectionWarning: string | null
  isHost: boolean
  isStarting: boolean
  onLeave: () => void
  onStart: () => void
}

export default function RoomLobby({
  roomCode,
  players,
  connectionWarning,
  isHost,
  isStarting,
  onLeave,
  onStart,
}: RoomLobbyProps) {
  const connectedPlayerCount = players.filter((player) => player.isConnected).length
  const allPlayersConnected = connectedPlayerCount === players.length
  const canStart =
    isHost &&
    !isStarting &&
    connectionWarning === null &&
    connectedPlayerCount >= GAME_CONFIG.MIN_PLAYERS &&
    allPlayersConnected

  return (
    <main className="min-h-screen bg-game-bg px-4 py-8 text-game-text">
      <div className="mx-auto max-w-xl">
        <header className="mb-8 flex items-center justify-between">
          <h1 className="text-xl font-extrabold">
            🎨 Draw Off!
          </h1>

          <span className="rounded-full bg-game-surface px-4 py-2 text-sm text-game-secondary">
            Waiting Room
          </span>
        </header>

        {connectionWarning && (
          <div
            role="status"
            className="mb-6 rounded-xl border border-amber-400/40 bg-amber-500/10 px-4 py-3 text-sm text-amber-400"
          >
            <p className="font-semibold">{connectionWarning}</p>
            <p className="mt-1">Player statuses may be outdated until your room session is restored.</p>
          </div>
        )}

        <div className="mb-8 text-center">
          <p className="text-sm font-semibold tracking-widest text-game-muted">
            ROOM CODE
          </p>

          <p className="mt-2 text-5xl font-black tracking-[0.15em] text-game-secondary">
            {roomCode}
          </p>

          <p className="mt-3 text-sm text-game-muted">
            Share this code with your friends!
          </p>
        </div>

        <Card>
          <div className="mb-5 flex items-center justify-between">
            <h2 className="text-xl font-bold">
              Players
            </h2>

            <span className="font-semibold text-game-secondary">
              {players.length} / 8
            </span>
          </div>

          
        <ul className="space-y-3">
        {players.map((player) => (
            <li
            key={player.id}
            className="flex items-center gap-3 rounded-xl bg-game-bg p-3"
            >
            {/* Player avatar */}
            <div
                aria-hidden="true"
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-game-primary font-bold text-game-bg"
            >
                {player.displayName.charAt(0).toUpperCase()}
            </div>

            {/* Player details */}
            <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                <span className="truncate font-semibold">
                    {player.displayName}
                </span>

                {player.isHost && (
                    <span className="text-xs font-semibold text-game-accent">
                    👑 Host
                    </span>
                )}
                </div>

                {/* Connection status */}
                <div className="mt-1.5">
                <span
                    className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ${
                    player.isConnected
                        ? 'bg-green-500/10 text-green-400'
                        : 'bg-amber-500/10 text-amber-400'
                    }`}
                >
                    <span
                    aria-hidden="true"
                    className={`h-2 w-2 rounded-full ${
                        player.isConnected
                        ? 'bg-green-400'
                        : 'bg-amber-400'
                    }`}
                    />

                    {player.isConnected
                    ? 'Connected'
                    : 'Reconnecting…'}
                </span>
                </div>
            </div>
            </li>
        ))}
        </ul>

        </Card>

        <div className="mt-6 space-y-3">
          {isHost && (
            <Button
              variant="primary"
              fullWidth
              disabled={!canStart}
              onClick={onStart}
            >
              {isStarting ? 'Starting…' : '🎮 Start Game'}
            </Button>
          )}

          <LeaveRoomButton onConfirm={onLeave} />
        </div>

        <p className="mt-5 text-center text-sm text-game-muted">
          {isHost
            ? connectionWarning !== null
              ? 'Waiting for your room connection to be restored…'
              : connectedPlayerCount < GAME_CONFIG.MIN_PLAYERS
                ? `Waiting for at least ${GAME_CONFIG.MIN_PLAYERS} connected players…`
                : !allPlayersConnected
                  ? 'Waiting for all room members to reconnect…'
                  : 'All room members are connected. You can start.'
            : 'Waiting for the host to start the game...'}
        </p>
      </div>
    </main>
  )
}
