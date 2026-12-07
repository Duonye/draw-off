import 'dotenv/config'
import type {
  ClientToServerEvents,
  ServerToClientEvents,
  RoomInfo,
  RoomResponse,
} from '@draw-off/shared'

import {
  createRoom,
  startRoom,
  nextRound,
  getPrivateRoundState,
  getRoundGallery,
  updateDrawing,
  submitGuess,
  submitVote,
  submitReview,
  finishReview,
  joinRoom,
  leaveRoom,
  isSocketInRoom,
  registerSocketMembership,
  startDisconnectGracePeriod,
  reconnectRoom,
  getPublicRoom,
  getFinishedGameArchive,
} from './rooms.js'
import { createServer } from 'node:http'
import { Server } from 'socket.io'
import { createRequestRateLimit } from './requestRateLimit.js'
import { createArchiveWriter } from './archiveWriter.js'
import { PrismaPg } from '@prisma/adapter-pg'
import { PrismaClient } from './generated/prisma/client.js'
import { createHistoryHandler } from './history.js'



const PORT = Number(process.env.PORT ?? 3001)
const CLIENT_URL = process.env.CLIENT_URL ?? 'http://localhost:5173'
const database = process.env.DATABASE_URL
  ? new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL, connectionTimeoutMillis: 5000 }) }) : null
const archiveGame = createArchiveWriter(process.env.DATABASE_URL, database ?? undefined)
const historyHandler = createHistoryHandler(database, CLIENT_URL)

// Create the HTTP server.
const httpServer = createServer(async (request, response) => {
  if (request.url === '/health') {
    response.writeHead(200, {
      'Content-Type': 'application/json',
    })

    response.end(
      JSON.stringify({
        status: 'ok',
        service: 'draw-off-server',
      }),
    )

    return
  }

  if (await historyHandler(request, response)) return
  response.writeHead(404, {
    'Content-Type': 'application/json',
  })

  response.end(JSON.stringify({ error: 'Not found' }))
})


// Attach Socket.IO to the HTTP server.
const io = new Server<
  ClientToServerEvents,
  ServerToClientEvents
>(httpServer, {
  cors: {
    origin: CLIENT_URL,
    methods: ['GET', 'POST'],
  },
})

// Listen for player connections.
function stageArchive(room: RoomInfo) {
  const archive = room.status === 'finished' ? getFinishedGameArchive(room.code) : null
  if (archive && !archiveGame(archive)) io.to(room.code).emit('room:error',
    'This game finished, but its history could not be secured on disk. Keep the server running while storage is repaired.')
}

function broadcastRound(room: RoomInfo) {
  stageArchive(room)
  io.to(room.code).emit('room:updated', room)
  for (const memberId of io.sockets.adapter.rooms.get(room.code) ?? []) {
    const state = getPrivateRoundState(memberId)
    if (state) io.sockets.sockets.get(memberId)?.emit('round:private', state)
    const gallery = getRoundGallery(memberId)
    if (gallery) io.sockets.sockets.get(memberId)?.emit('round:gallery', gallery)
  }
}

function broadcastMembershipUpdate(room: RoomInfo) {
  if (room.round?.phase === 'review' || room.round?.phase === 'review-ended' || room.round?.phase === 'results') broadcastRound(room)
  else io.to(room.code).emit('room:updated', room)
}

io.on('connection', (socket) => {
  let lastEntry: {
    kind: 'create' | 'join'; name: string; roomCode: string; playerId: string; sessionToken: string
  } | null = null

  function recoverEntry(kind: 'create' | 'join', name: string, code: string | null,
    callback: (response: RoomResponse) => void): boolean {
    if (!lastEntry || !isSocketInRoom(socket.id) || lastEntry.kind !== kind ||
        lastEntry.name !== name.trim() || (code !== null && lastEntry.roomCode !== code.trim().toUpperCase())) return false
    const room = getPublicRoom(lastEntry.roomCode)
    if (!room?.players.some(player => player.id === lastEntry!.playerId)) return false
    callback({ success: true, room, playerId: lastEntry.playerId, sessionToken: lastEntry.sessionToken })
    const privateRound = getPrivateRoundState(socket.id)
    if (privateRound) socket.emit('round:private', privateRound)
    const gallery = getRoundGallery(socket.id)
    if (gallery) socket.emit('round:gallery', gallery)
    return true
  }

  const allowRequest = createRequestRateLimit()
  socket.use((packet, next) => {
    if (allowRequest()) { next(); return }
    const acknowledge = packet[packet.length - 1]
    if (typeof acknowledge === 'function') {
      acknowledge({ success: false, code: 'rate_limited', error: 'Too many requests. Please wait a moment and try again.' })
    }
  })
  socket.on('round:next', (request, callback) => {
    if (typeof callback !== 'function') return
    const response = nextRound(socket.id, request)
    callback(response)
    if (response.success) broadcastRound(response.room)
  })
  socket.on('review:submit', (request, callback) => {
    if (typeof callback !== 'function') return
    callback(submitReview(socket.id, request))
  })
  socket.on('review:finish', (request, callback) => {
    if (typeof callback !== 'function') return
    const response = finishReview(socket.id, request)
    if (response.success) stageArchive(response.room)
    callback(response)
    if (response.success) broadcastRound(response.room)
  })
  socket.on('vote:submit', (request, callback) => {
    if (typeof callback === 'function') callback(submitVote(socket.id, request))
  })
  socket.on('guess:submit', (request, callback) => {
    if (typeof callback === 'function') callback(submitGuess(socket.id, request))
  })
  console.log(`Player connected: ${socket.id}`)

  socket.on('drawing:checkpoint', (request, callback) => {
    if (typeof callback !== 'function') return
    callback(updateDrawing(socket.id, request))
  })
  socket.on('drawing:submit', (request, callback) => {
    if (typeof callback !== 'function') return
    callback(updateDrawing(socket.id, request, true))
  })

  socket.on('room:start', (callback) => {
    if (typeof callback !== 'function') return

    const response = startRoom(socket.id, broadcastRound)
    callback(response)
    if (response.success) {
      broadcastRound(response.room)
    }
  })

    socket.on('room:create', (request, callback) => {
    if (typeof callback !== 'function') return
    try {
        if (
        !request ||
        typeof request.displayName !== 'string'
        ) {
        callback({
            success: false,
            error: 'A valid display name is required.',
        })

        return
        }

        
        if (recoverEntry('create', request.displayName, null, callback)) return
        if (isSocketInRoom(socket.id)) {
        callback({
            success: false,
            error: 'You are already in a room.',
        })
        return
        }


        const response = createRoom(request.displayName)

        
        if (response.success) {
            registerSocketMembership(
                socket.id,
                response.room.code,
                response.playerId,
            )

            socket.join(response.room.code)

            lastEntry = { kind: 'create', name: request.displayName.trim(), roomCode: response.room.code,
                playerId: response.playerId, sessionToken: response.sessionToken }

            console.log(
                `Room ${response.room.code} created by ${request.displayName.trim()}`,
            )

            const updatedRoom = getPublicRoom(response.room.code)

            if (updatedRoom) {
            response.room = updatedRoom
            }

        }

        callback(response)
    } catch (error) {
        console.error('Room creation failed:', error)

        callback({
            success: false,
            error: 'Unable to create room.',
        })
    }
    })

    
    socket.on('room:join', (request, callback) => {
    if (typeof callback !== 'function') return
    try {
        if (
        !request ||
        typeof request.displayName !== 'string' ||
        typeof request.roomCode !== 'string'
        ) {
        callback({
            success: false,
            error: 'A valid display name and room code are required.',
        })

        return
        }

        
        if (recoverEntry('join', request.displayName, request.roomCode, callback)) return
        if (isSocketInRoom(socket.id)) {
        callback({
            success: false,
            error: 'You are already in a room.',
        })
        return
        }

        const response = joinRoom(
        request.displayName,
        request.roomCode,
        )

        if (!response.success) {
        callback(response)
        return
        }

        
        registerSocketMembership(
        socket.id,
        response.room.code,
        response.playerId,
        )

        socket.join(response.room.code)

        lastEntry = { kind: 'join', name: request.displayName.trim(), roomCode: response.room.code,
            playerId: response.playerId, sessionToken: response.sessionToken }

        const updatedRoom = getPublicRoom(response.room.code)

        if (updatedRoom) {
        response.room = updatedRoom
        }

        callback(response)

        io.to(response.room.code).emit(
        'room:updated',
        response.room,
        )

        console.log(
        `${request.displayName.trim()} joined room ${response.room.code}`,
        )
    } catch (error) {
        console.error('Room joining failed:', error)

        callback({
        success: false,
        error: 'Unable to join room.',
        })
    }
    })

    
    socket.on('room:leave', (callback) => {
        if (typeof callback !== 'function') return
        // A retry may follow a successful departure whose acknowledgement was lost.
        if (!isSocketInRoom(socket.id)) {
            lastEntry = null
            callback({ success: true })
            return
        }
        const result = leaveRoom(socket.id)

        if (!result.success) {
            callback({
            success: false,
            error: result.error,
            })
            return
        }

        if (result.roomCode) {
            lastEntry = null
            socket.leave(result.roomCode)
        }

        if (result.room) stageArchive(result.room)
        callback({ success: true })

        if (result.roomCode && result.room) {
            broadcastMembershipUpdate(result.room)
        }

        console.log(`Player left room ${result.roomCode}`)
    })



  
    
    socket.on('disconnect', () => {
    console.log(`Player disconnected: ${socket.id}`)

    const updatedRoom = startDisconnectGracePeriod(
        socket.id,
        (roomCode, room) => {
        if (room) {
            broadcastMembershipUpdate(room)
        } else {
            io.to(roomCode).emit(
            'room:closed',
            'The room has closed.',
            )
        }
        },
    )

    // Notify remaining connected players immediately.
    if (updatedRoom) {
        io.to(updatedRoom.code).emit(
        'room:updated',
        updatedRoom,
        )
    }
    })


        
    socket.on('room:reconnect', (request, callback) => {
    if (typeof callback !== 'function') return
    try {
        if (
        !request ||
        typeof request.roomCode !== 'string' ||
        typeof request.playerId !== 'string' ||
        typeof request.sessionToken !== 'string'
        ) {
        callback({
            success: false,
            error: 'Invalid reconnection request.',
        })
        return
        }

        const response = reconnectRoom(
        socket.id,
        request.roomCode,
        request.playerId,
        request.sessionToken,
        )

        if (!response.success) {
        callback(response)
        return
        }
    
        if (response.supersededSocketId) {
            const oldSocket = io.sockets.sockets.get(
                response.supersededSocketId,
            )

            if (oldSocket) {
                oldSocket.leave(response.room.code)
                oldSocket.disconnect(true)
            }
        }

        socket.join(response.room.code)

        callback(response)

        io.to(response.room.code).emit(
        'room:updated',
        response.room,
        )

        console.log(
        `Player ${response.playerId} reconnected to room ${response.room.code}`,
        )

        const privateRound = getPrivateRoundState(socket.id)
        if (privateRound) socket.emit('round:private', privateRound)
        const gallery = getRoundGallery(socket.id)
        if (gallery) socket.emit('round:gallery', gallery)
    } catch (error) {
        console.error('Room reconnection failed:', error)

        callback({
        success: false,
        error: 'Unable to reconnect to room.',
        })
    }
    })


})

// Start the HTTP server.
httpServer.listen(PORT, () => {
  const address = httpServer.address()
  const listeningPort = address && typeof address === 'object' ? address.port : PORT
  console.log('🎨 Draw Off! Game Server')
  console.log(`Server running at http://localhost:${listeningPort}`)
  console.log(`Allowed frontend origin: ${CLIENT_URL}`)
})
