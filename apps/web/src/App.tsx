import { useEffect, useRef, useState } from 'react'

import JoinRoom from './pages/JoinRoom'
import CreateRoom from './pages/CreateRoom'
import RoomLobby from './pages/RoomLobby'
import GamePreparation from './pages/GamePreparation'
import GameHistory from './pages/GameHistory'
import { rememberHistoryAccess } from './lib/historyAccess'

import { socket } from './lib/socket'
import {
  saveGuestSession,
  loadGuestSession,
  clearGuestSession,
} from './lib/guestSession'
import type { RoomInfo, PrivateRoundState, RoundGallery } from '@draw-off/shared'
import { GAME_CONFIG } from '@draw-off/shared'

import Card from './components/ui/Card'
import Button from './components/ui/Button'
import ConnectionStatus from './components/ConnectionStatus'
import SessionStorageNotice from './components/SessionStorageNotice'

type Page = 'home' | 'join' | 'create' | 'lobby'
type LocalConnectionState = 'connected' | 'disconnected' | 'restoring' | 'restore-failed'

interface LocalPlayer {
  id: string
  displayName: string
  isHost: boolean
}

function GameApp() {
  const [page, setPage] = useState<Page>('home')
  const [currentRoom, setCurrentRoom] = useState<RoomInfo | null>(null)
  const [roomError, setRoomError] = useState('')
  const [localPlayer, setLocalPlayer] = useState<LocalPlayer | null>(null)
  const [privateRound, setPrivateRound] = useState<PrivateRoundState | null>(null)
  const [gallery, setGallery] = useState<RoundGallery | null>(null)
  const [localConnectionState, setLocalConnectionState] =
    useState<LocalConnectionState>(socket.connected ? 'connected' : 'disconnected')
  const reconnectAttemptRef = useRef(0)
  const startPendingRef = useRef(false)
  const [isStarting, setIsStarting] = useState(false)
  const entryPendingRef = useRef(false)
  const [entryPending, setEntryPending] = useState(false)
 
  useEffect(() => {
    function handleRoomUpdated(room: RoomInfo) {
      setCurrentRoom((previousRoom) => {
        // Ignore updates for rooms other than our current room.
        if (!previousRoom || previousRoom.code !== room.code) {
          return previousRoom
        }

        return room
      })
    }

    socket.on('room:updated', handleRoomUpdated)
    function handleRoomError(message: string) { setRoomError(message) }
    socket.on('room:error', handleRoomError)
    function handlePrivateRound(state: PrivateRoundState) {
      const session = loadGuestSession()
      if (!session || session.roomCode !== state.roomCode || session.playerId !== state.playerId) return
      if (state.historyAccess) rememberHistoryAccess(state.historyAccess)
      setPrivateRound(state)
    }

    socket.on('round:private', handlePrivateRound)
    function handleGallery(state: RoundGallery) {
      const session = loadGuestSession()
      if (!session || session.roomCode !== state.roomCode) return
      setGallery(state)
    }
    socket.on('round:gallery', handleGallery)

    return () => {
      socket.off('room:updated', handleRoomUpdated)
      socket.off('room:error', handleRoomError)
      socket.off('round:private', handlePrivateRound)
      socket.off('round:gallery', handleGallery)
    }
  }, [])


  

  useEffect(() => {
    let cancelled = false

    function restoreSession() {
      const savedSession = loadGuestSession()

      if (!savedSession) {
        setLocalConnectionState('connected')
        return
      }

      setLocalConnectionState('restoring')

      // Identify this reconnection attempt.
      const attemptId = ++reconnectAttemptRef.current

      socket.timeout(10_000).emit(
        'room:reconnect',
        {
          roomCode: savedSession.roomCode,
          playerId: savedSession.playerId,
          sessionToken: savedSession.sessionToken,
        },
        (error, response) => {
          // Ignore responses from older attempts or unmounted effects.
          if (
            cancelled ||
            attemptId !== reconnectAttemptRef.current
          ) {
            return
          }

          // Ignore a response from a connection that has since dropped.
          if (!socket.connected) {
            return
          }

          if (error) {
            setLocalConnectionState('restore-failed')
            setRoomError(
              'Unable to reconnect. Please check your connection.',
            )
            return
          }
        
          if (!response.success) {
            setLocalConnectionState('restore-failed')
            const roomClosed =
              response.error === 'Room no longer exists.'

            const playerSessionExpired =
              response.error === 'Invalid player session.'

            if (roomClosed || playerSessionExpired) {
              clearGuestSession()
              setPrivateRound(null)
              setGallery(null)

              setCurrentRoom(null)
              setLocalPlayer(null)
              setPage('home')

              if (roomClosed) {
                setRoomError(
                  'Your previous room is no longer available. ' +
                  'You can create or join another room.',
                )
              } else {
                setRoomError(
                  'Your player session has expired. ' +
                  'You can rejoin the room using its room code ' +
                  'if the game is still in the lobby.',
                )
              }

              return
            }

            // Preserve the saved session for potentially
            // recoverable server errors.
            setRoomError(response.error)
            return
          }

          const player = response.room.players.find(
            (item) => item.id === response.playerId,
          )

          if (!player) {
            setLocalConnectionState('restore-failed')
            clearGuestSession()
            setPrivateRound(null)
            setGallery(null)
            setCurrentRoom(null)
            setLocalPlayer(null)
            setPage('home')
            return
          }

          setCurrentRoom(response.room)

          setLocalPlayer({
            id: player.id,
            displayName: player.displayName,
            isHost: player.isHost,
          })

          setRoomError('')
          setLocalConnectionState('connected')
          setPage('lobby')
        },
      )
    }

    function handleDisconnect() {
      setLocalConnectionState('disconnected')
      // Invalidate responses from the previous connection.
      reconnectAttemptRef.current += 1
    }

    socket.on('connect', restoreSession)
    socket.on('disconnect', handleDisconnect)

    if (socket.connected) {
      restoreSession()
    } else {
      socket.connect()
    }

    return () => {
      cancelled = true
      reconnectAttemptRef.current += 1

      socket.off('connect', restoreSession)
      socket.off('disconnect', handleDisconnect)
    }
  }, [])



  // Create a real room through the Socket.IO backend.
  function handleCreateRoom(displayName: string) {
    if (entryPendingRef.current) return
    setRoomError('')

    if (!socket.connected) {
      setRoomError('Not connected to the game server.')
      return
    }

    entryPendingRef.current = true
    setEntryPending(true)
    socket
      .timeout(10_000)
      .emit(
        'room:create',
        { displayName },
        (error, response) => {
          entryPendingRef.current = false
          setEntryPending(false)
          if (error) {
            setRoomError(
              'The server did not respond. Please try again.',
            )
            return
          }

          if (!response.success) {
            setRoomError(response.error)
            return
          }

          // Save the private guest session for reconnection.
          saveGuestSession(response)
          setPrivateRound(null)
          setGallery(null)
          setLocalConnectionState('connected')

          // Use the room information returned by the server.
          setCurrentRoom(response.room)

          setLocalPlayer({
            id: response.playerId,
            displayName,
            isHost: true,
          })

          //setRoomCode(response.room.code)
          setPage('lobby')
        },
      )
  }

  // Temporary local joining logic.
  // Real Socket.IO room joining will be implemented next.
  

function handleJoinRoom(displayName: string, code: string) {
  if (entryPendingRef.current) return
  setRoomError('')

  if (!socket.connected) {
    setRoomError('Not connected to the game server.')
    return
  }

  entryPendingRef.current = true
  setEntryPending(true)
  socket.timeout(10_000).emit(
    'room:join',
    {
      displayName,
      roomCode: code.trim().toUpperCase(),
    },
    (error, response) => {
      entryPendingRef.current = false
      setEntryPending(false)
      if (error) {
        setRoomError(
          'The server did not respond. Please try again.',
        )
        return
      }

      if (!response.success) {
        setRoomError(response.error)
        return
      }

      saveGuestSession(response)
      setPrivateRound(null)
      setGallery(null)
      setLocalConnectionState('connected')
      setCurrentRoom(response.room)

      setLocalPlayer({
        id: response.playerId,
        displayName,
        isHost: false,
      })

      setPage('lobby')
    },
  )
}



  // Temporary local leaving logic.
  // The backend room:leave event will be connected later.
  
function handleLeaveRoom() {
  setRoomError('')

  if (!socket.connected) {
    setRoomError(
      'Cannot leave while disconnected. Please reconnect and try again.',
    )
    return
  }

  socket.timeout(10_000).emit(
    'room:leave',
    (error, response) => {
      if (error) {
        setRoomError(
          'The server did not respond. Please try again.',
        )
        return
      }

      if (!response.success) {
        setRoomError(
          response.error ?? 'Unable to leave the room.',
        )
        return
      }

      // The server confirmed that the player left.
      clearGuestSession()
      setPrivateRound(null)
      setGallery(null)

      // Clear the local lobby state.
      setLocalPlayer(null)
      setCurrentRoom(null)
      setRoomError('')
      setPage('home')
    },
  )
}


  function handleStartRoom() {
    if (startPendingRef.current || !currentRoom || currentRoom.status !== 'lobby') return
    if (!socket.connected || localConnectionState !== 'connected') {
      setRoomError('Restore your room connection before starting.')
      return
    }

    const roomCode = currentRoom.code
    const connectionAttempt = reconnectAttemptRef.current
    startPendingRef.current = true
    setIsStarting(true)
    setRoomError('')
    socket.timeout(10_000).emit('room:start', (error, response) => {
      startPendingRef.current = false
      setIsStarting(false)
      if (!socket.connected || connectionAttempt !== reconnectAttemptRef.current) return
      if (error) {
        setRoomError('The server did not confirm startup. Reconnect to refresh the room status before retrying.')
        return
      }
      if (!response.success) {
        setRoomError(response.error)
        return
      }
      setCurrentRoom((previous) => previous?.code === roomCode ? response.room : previous)
    })
  }

  // Join Room page
  
if (page === 'join') {
  return (
    <>
      <JoinRoom
        pending={entryPending}
        onBack={() => { if (!entryPendingRef.current) setPage('home') }}
        onJoin={handleJoinRoom}
      />

      {roomError && (
        <p
          role="alert"
          className="text-center text-sm text-game-coral"
        >
          {roomError}
        </p>
      )}
    </>
  )
}


  // Create Room page
  if (page === 'create') {
    return (
      <>
        <CreateRoom
          pending={entryPending}
          onBack={() => { if (!entryPendingRef.current) setPage('home') }}
          onCreate={handleCreateRoom}
        />

        {roomError && (
          <p
            role="alert"
            className="text-center text-sm text-game-coral"
          >
            {roomError}
          </p>
        )}
      </>
    )
  }

  // Lobby page — display real room information from the server.
  
if (page === 'lobby' && currentRoom && localPlayer) {
  const connectionWarning =
    localConnectionState === 'disconnected'
      ? 'Connection lost. Attempting to reconnect…'
      : localConnectionState === 'restoring'
        ? 'Connected to server. Restoring your room session…'
        : localConnectionState === 'restore-failed'
          ? 'Connected to server, but your room session could not be restored.'
          : null

  if (currentRoom.status === 'playing' || currentRoom.status === 'finished') {
    const ownRound =
      privateRound?.roomCode === currentRoom.code &&
      privateRound.playerId === localPlayer.id &&
      privateRound.roundNumber === currentRoom.round?.number
        ? privateRound
        : null
    const currentGallery = gallery?.roomCode === currentRoom.code && gallery.roundNumber === currentRoom.round?.number
      ? gallery
      : null
    return <GamePreparation room={currentRoom} privateRound={ownRound} gallery={currentGallery} connectionWarning={connectionWarning} error={roomError} onLeave={handleLeaveRoom} />
  }

  return (
    <>
      <RoomLobby
        roomCode={currentRoom.code}
        players={currentRoom.players}
        connectionWarning={connectionWarning}
        isStarting={isStarting}
        isHost={currentRoom.players.some(
          (player) =>
            player.id === localPlayer.id &&
            player.isHost
        )}
        onLeave={handleLeaveRoom}
        onStart={handleStartRoom}
      />

      {roomError && (
        <p
          role="alert"
          className="text-center text-sm text-game-coral"
        >
          {roomError}
        </p>
      )}
    </>
  )
}


  // Home page
  return (
    <main className="min-h-screen bg-game-bg px-4 py-6 text-game-text">
      <div className="mx-auto flex min-h-[calc(100vh-3rem)] max-w-5xl flex-col">

        {/* Header */}
        <header className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span aria-hidden="true" className="text-2xl">
              🎨
            </span>

            <span className="text-xl font-extrabold">
              Draw Off!
            </span>
          </div>

          <span className="rounded-full bg-game-surface px-4 py-2 text-sm font-semibold text-game-secondary">
            2–8 Players
          </span>
        </header>

        {/* Main content */}
        <section className="flex flex-1 flex-col items-center justify-center py-12">         
          {roomError && (
            <div
              role="alert"
              className="mb-6 w-full max-w-md rounded-xl border border-game-coral bg-game-surface px-4 py-3 text-center text-sm font-medium text-game-coral"
            >
              {roomError}
            </div>
          )}
          <div
            aria-hidden="true"
            className="mb-5 flex items-center gap-4 text-5xl"
          >
            <span>✏️</span>
            <span>✨</span>
            <span>🖌️</span>
          </div>

          <h1 className="text-center text-5xl font-black tracking-tight sm:text-7xl">
            Draw <span className="text-game-primary">Off!</span>
          </h1>

          <p className="mt-4 text-center text-xl font-semibold text-game-secondary">
            Draw it. Guess it. Vote. Win.
          </p>

          <p className="mt-3 max-w-md text-center text-game-muted">
            Challenge your friends to a hilarious drawing and guessing competition!
          </p>

          {/* Game actions */}
          <Card className="mt-10 w-full max-w-sm">
            <div className="space-y-4">
              <Button
                variant="primary"
                fullWidth
                onClick={() => {
                  setRoomError('')
                  setPage('create')
                }}
              >
                🎮 Create Room
              </Button>

              <Button
                variant="secondary"
                fullWidth
                onClick={() => {
                  setRoomError('')
                  setPage('join')
                }}
              >
                🚀 Join Room
              </Button>
            </div>

            <p className="mt-5 text-center text-sm text-game-muted">
              No account needed. Just pick a name and play!
            </p>
          </Card>

          {/* Game information */}
          <div className="mt-8 flex flex-wrap justify-center gap-4 text-sm font-medium text-game-muted">
            <span>👥 2–8 Players</span>
            <span>⏱️ {GAME_CONFIG.DRAWING_TIME_SECONDS}s Drawing</span>
            <span>🏆 5 Rounds</span>
          </div>
        </section>

        {/* Footer */}
        <footer className="flex flex-col items-center gap-3 py-4">
          <ConnectionStatus />

          <Button variant="secondary" onClick={() => { window.location.hash = 'history' }}>Saved game history</Button>
          <p className="text-center text-sm text-slate-500">
            Draw Off! — A multiplayer drawing party game
          </p>
        </footer>

      </div>
    </main>
  )
}

export default function App() {
  const [hash, setHash] = useState(window.location.hash)
  useEffect(() => {
    const changed = () => setHash(window.location.hash)
    window.addEventListener('hashchange', changed)
    return () => window.removeEventListener('hashchange', changed)
  }, [])
  return <><SessionStorageNotice />{hash.startsWith('#history') ? <GameHistory key={hash} /> : <GameApp />}</>
}
