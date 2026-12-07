import { io, type Socket } from 'socket.io-client'
import type {
  ClientToServerEvents,
  ServerToClientEvents,
} from '@draw-off/shared'

export const SERVER_URL =
  import.meta.env.VITE_SERVER_URL ?? 'http://localhost:3001'

export const socket: Socket<
  ServerToClientEvents,
  ClientToServerEvents
> = io(SERVER_URL, {
  autoConnect: false,

  // Automatically retry after a lost connection.
  reconnection: true,

  // Keep retrying while the application is open.
  reconnectionAttempts: Infinity,

  // Start with approximately one second between attempts.
  reconnectionDelay: 1000,

  // Limit the maximum delay between attempts.
  reconnectionDelayMax: 5000,

  // Maximum time to establish each connection.
  timeout: 10000,
})


// if (import.meta.env.DEV) {
//   Object.assign(window, { drawOffSocket: socket })
// }
