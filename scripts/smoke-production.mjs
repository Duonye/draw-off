import { spawn } from 'node:child_process'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { io } from 'socket.io-client'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const temporary = mkdtempSync(join(tmpdir(), 'draw-off-production-smoke-'))
const sockets = []
const server = spawn(process.execPath, [join(root, 'apps/server/dist/index.js')], {
  cwd: temporary,
  env: { ...process.env, NODE_ENV: 'production', PORT: '0', DATABASE_URL: '',
    CLIENT_URL: 'http://localhost:5173', DOTENV_CONFIG_PATH: join(temporary, '.env') },
  stdio: ['ignore', 'pipe', 'ignore'],
})
// Do not forward child output: future diagnostics could contain private data.
const exited = new Promise(resolve => server.once('exit', resolve))
let childError = false
server.on('error', () => { childError = true })

function check(condition, message) {
  if (!condition) throw new Error(message)
}

function event(socket, name, predicate = () => true) {
  return new Promise((resolve, reject) => {
    const timeout = setTimeout(() => { socket.off(name, listener); reject(new Error(`Timed out waiting for ${name}`)) }, 5000)
    function listener(value) {
      if (!predicate(value)) return
      clearTimeout(timeout)
      socket.off(name, listener)
      resolve(value)
    }
    socket.on(name, listener)
  })
}

async function connect(url, transport) {
  const socket = io(url, { autoConnect: false, transports: [transport], upgrade: false, reconnection: false,
    timeout: 5000, extraHeaders: { Origin: 'http://localhost:5173' } })
  sockets.push(socket)
  const connected = event(socket, 'connect')
  socket.connect()
  await connected
  return socket
}

async function request(socket, name, ...args) {
  const response = await socket.timeout(5000).emitWithAck(name, ...args)
  // Keep credentials and payloads out of assertion diagnostics.
  check(response?.success === true, `${name} failed`)
  return response
}

try {
  const port = await new Promise((resolve, reject) => {
    let output = ''
    const timeout = setTimeout(() => reject(new Error('Compiled server startup timed out')), 10_000)
    server.once('error', () => { clearTimeout(timeout); reject(new Error('Compiled server could not start')) })
    server.once('exit', () => { clearTimeout(timeout); reject(new Error('Compiled server exited before startup')) })
    server.stdout.on('data', chunk => {
      output = (output + chunk.toString()).slice(-4096)
      const match = output.match(/Server running at http:\/\/localhost:(\d+)/)
      if (match) { clearTimeout(timeout); resolve(Number(match[1])) }
    })
  })
  const url = `http://127.0.0.1:${port}`
  const health = await fetch(`${url}/health`, { signal: AbortSignal.timeout(5000) })
  check(health.ok && (await health.json()).status === 'ok', 'Compiled server health failed')
  const host = await connect(url, 'websocket')
  let guest = await connect(url, 'polling')
  const created = await request(host, 'room:create', { displayName: 'Smoke Host' })
  check(created.room.players.length === 1 && created.room.players[0].isConnected, 'Host connection state failed')
  const joined = await request(guest, 'room:join', { displayName: 'Smoke Guest', roomCode: created.room.code })
  check(joined.room.players.length === 2 && joined.room.players.every(player => player.isConnected), 'Guest connection state failed')
  const disconnected = event(host, 'room:updated', room => room.players.some(player => player.id === joined.playerId && !player.isConnected))
  guest.disconnect()
  await disconnected
  guest = await connect(url, 'polling')
  const restored = await request(guest, 'room:reconnect', {
    roomCode: created.room.code, playerId: joined.playerId, sessionToken: joined.sessionToken,
  })
  check(restored.playerId === joined.playerId && restored.room.players.length === 2
    && new Set(restored.room.players.map(player => player.id)).size === 2
    && restored.room.players.every(player => player.isConnected), 'Player restoration failed')
  const left = event(host, 'room:updated', room => room.players.length === 1)
  await request(guest, 'room:leave')
  await left
  await request(host, 'room:leave')
  console.log('Production smoke passed: compiled startup, health, WebSocket/polling, membership, reconnect and leave.')
  console.log('Database, browser UI, HTTPS and hosted proxy behavior are outside this smoke check.')
} catch {
  // Use fixed local messages only; Socket.IO errors can carry request details.
  console.error('Production smoke failed. Check the compiled artifact and isolated runtime configuration.')
  process.exitCode = 1
} finally {
  for (const socket of sockets) socket.disconnect()
  if (!childError && server.exitCode === null && server.signalCode === null) server.kill()
  if (!childError) await exited
  check(resolve(temporary).startsWith(resolve(tmpdir()) + sep), 'Unsafe cleanup path')
  rmSync(temporary, { recursive: true, force: true })
}
