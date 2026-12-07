import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { createServer } from 'node:net'
import { setTimeout as delay } from 'node:timers/promises'
import { fileURLToPath } from 'node:url'
import { test } from 'node:test'
import { io } from 'socket.io-client'

test('room transport ignores missing acknowledgements before mutations and preserves sessions', { timeout: 25_000 }, async (t) => {
  const reservation = createServer()
  reservation.listen(0, '127.0.0.1')
  await once(reservation, 'listening')
  const address = reservation.address()
  if (!address || typeof address === 'string') throw new Error('Unable to reserve a local test port')
  const port = address.port
  await new Promise<void>((resolve) => reservation.close(() => resolve()))
  const serverDirectory = fileURLToPath(new URL('../../server/', import.meta.url))
  const server = spawn(process.execPath, ['--import', 'tsx', 'src/index.ts'], {
    cwd: serverDirectory,
    env: { ...process.env, PORT: String(port), CLIENT_URL: 'http://localhost:5173' },
    stdio: 'ignore',
  })
  let startupFailed = false
  server.on('error', () => { startupFailed = true })
  t.after(async () => {
    if (server.pid && server.exitCode === null && server.signalCode === null) {
      const exited = once(server, 'exit')
      server.kill()
      await exited
    }
  })
  const url = `http://127.0.0.1:${port}`
  let ready = false
  for (let attempt = 0; attempt < 80; attempt++) {
    if (startupFailed) throw new Error('Unable to spawn disposable server')
    if (server.exitCode !== null) throw new Error('Disposable server exited before readiness')
    try {
      if ((await fetch(`${url}/health`, { signal: AbortSignal.timeout(250) })).ok) { ready = true; break }
    } catch { /* Startup may not have bound the port yet. */ }
    await delay(50)
  }
  assert.equal(ready, true, 'Disposable server must become ready')

  async function connectClient() {
    const client = io(url, { autoConnect: false, transports: ['websocket'], reconnection: false })
    t.after(() => client.disconnect())
    const connected = once(client, 'connect')
    client.connect()
    await connected
    return client
  }
  const host = await connectClient()
  host.emit('room:create', { displayName: 'Ignored host' })
  const created = await host.timeout(2000).emitWithAck('room:create', { displayName: 'Transport Host' })
  assert.equal(created.success, true, 'Missing ack must not create a phantom room or crash the server')
  assert.equal(created.room.players.length, 1)
  assert.equal(created.room.players[0].displayName, 'Transport Host')
  assert.equal(created.room.players[0].isConnected, true)
  const createdAgain = await host.timeout(2000).emitWithAck('room:create', { displayName: ' Transport Host ' })
  assert.equal(createdAgain.success, true, 'Identical creation retry must recover the original room')
  assert.equal(createdAgain.playerId === created.playerId, true)
  assert.equal(createdAgain.sessionToken === created.sessionToken, true)
  assert.equal(createdAgain.room.code, created.room.code)
  assert.equal((await host.timeout(2000).emitWithAck('room:create', { displayName: 'Changed host' })).success, false)

  const guest = await connectClient()
  const roomCode = created.room.code
  const membershipBroadcast = once(host, 'room:updated')
  guest.emit('room:join', { displayName: 'Ignored guest', roomCode })
  const joined = await guest.timeout(2000).emitWithAck('room:join', { displayName: 'Transport Guest', roomCode })
  assert.equal(joined.success, true, 'Missing ack must not create a phantom guest')
  assert.equal(joined.room.players.length, 2)
  assert.ok(joined.room.players.every((player: { isConnected: boolean }) => player.isConnected))
  const [publicRoom] = await membershipBroadcast
  const serializedRoom = JSON.stringify(publicRoom)
  assert.equal(serializedRoom.includes(created.sessionToken), false, 'Public broadcast must omit host credentials')
  assert.equal(serializedRoom.includes(joined.sessionToken), false, 'Public broadcast must omit guest credentials')
  assert.equal(serializedRoom.includes('sessionToken'), false)

  const outsider = await connectClient()
  let privateMessages = 0
  outsider.on('round:private', () => { privateMessages++ })
  outsider.on('round:gallery', () => { privateMessages++ })
  const forged = { roundNumber: 1, revision: 1, image: null, answer: 'forged', drawingId: 'forged',
    itemId: 'forged', decision: 'correct', roomCode, playerId: created.playerId }
  for (const event of ['room:start', 'round:next', 'drawing:checkpoint', 'drawing:submit',
    'guess:submit', 'vote:submit', 'review:submit', 'review:finish']) {
    const rejected = event === 'room:start'
      ? await outsider.timeout(2000).emitWithAck(event)
      : await outsider.timeout(2000).emitWithAck(event, forged)
    assert.equal(rejected.success, false, `${event} must require authenticated socket membership`)
  }
  const invalidSession = await outsider.timeout(2000).emitWithAck('room:reconnect', {
    roomCode, playerId: created.playerId, sessionToken: 'invalid',
  })
  assert.equal(invalidSession.success, false)
  assert.equal(privateMessages, 0, 'Rejected actions must not deliver private state')
  const joinedAgain = await guest.timeout(2000).emitWithAck('room:join', { displayName: 'Transport Guest', roomCode: roomCode.toLowerCase() })
  assert.equal(joinedAgain.success, true, 'Identical join retry must recover the original player')
  assert.equal(joinedAgain.playerId === joined.playerId, true)
  assert.equal(joinedAgain.sessionToken === joined.sessionToken, true)
  assert.equal(joinedAgain.room.players.length, 2)
  assert.equal((await guest.timeout(2000).emitWithAck('room:join', { displayName: 'Changed guest', roomCode })).success, false)
  assert.equal((await guest.timeout(2000).emitWithAck('room:join', { displayName: 'Transport Guest', roomCode: 'BAD123' })).success, false)
  const freshHost = await host.timeout(2000).emitWithAck('room:create', { displayName: 'Transport Host' })
  assert.equal(freshHost.room.players.length, 2, 'Retry must return a current room snapshot')
  assert.equal(freshHost.room.status, 'lobby', 'Unauthorized actions must not start or advance the game')
  assert.equal(freshHost.room.players.find((player: { id: string }) => player.id === created.playerId)?.isConnected, true,
    'Invalid reconnection must not supersede the host')

  guest.emit('room:leave')
  const credentials = { roomCode, playerId: joined.playerId, sessionToken: joined.sessionToken }
  const stillPresent = await guest.timeout(2000).emitWithAck('room:reconnect', credentials)
  assert.equal(stillPresent.success, true)
  assert.equal(stillPresent.room.players.length, 2, 'An unacknowledged leave must not remove membership')

  const replacement = await connectClient()
  replacement.emit('room:reconnect', credentials)
  const guestStillPresent = await guest.timeout(2000).emitWithAck('room:reconnect', credentials)
  assert.equal(guestStillPresent.success, true, 'An unacknowledged reconnect must not supersede the active socket')
  const guestDisconnected = once(guest, 'disconnect')
  const restored = await replacement.timeout(2000).emitWithAck('room:reconnect', credentials)
  assert.equal(restored.success, true)
  await guestDisconnected
  assert.equal(restored.playerId, joined.playerId)
  assert.equal(restored.room.players.length, 2)

  for (const event of ['room:create', 'room:join', 'room:reconnect']) {
    const invalid = await replacement.timeout(2000).emitWithAck(event, null)
    assert.equal(invalid.success, false)
  }
  assert.equal((await fetch(`${url}/health`)).ok, true)
  assert.equal((await replacement.timeout(2000).emitWithAck('room:leave')).success, true)
  assert.equal((await replacement.timeout(2000).emitWithAck('room:leave')).success, true,
    'Retry after a lost leave acknowledgement must confirm the already-completed departure')
  const departedSession = await replacement.timeout(2000).emitWithAck('room:reconnect', credentials)
  assert.equal(departedSession.success, false, 'Repeated leave must not restore the departed membership')
  const hostRestored = await host.timeout(2000).emitWithAck('room:reconnect', {
    roomCode, playerId: created.playerId, sessionToken: created.sessionToken,
  })
  assert.equal(hostRestored.success, true)
  assert.equal(hostRestored.room.players.length, 1)
  assert.equal((await host.timeout(2000).emitWithAck('room:leave')).success, true)
  assert.equal((await host.timeout(2000).emitWithAck('room:leave')).success, true,
    'Retry must also succeed after the last departure closes the room')
  const newRoom = await host.timeout(2000).emitWithAck('room:create', { displayName: 'Transport Host' })
  assert.equal(newRoom.success, true)
  assert.equal(newRoom.playerId !== created.playerId, true, 'Leaving invalidates entry retry credentials')
  assert.equal((await host.timeout(2000).emitWithAck('room:leave')).success, true)

  const noisy = await connectClient()
  const rejected = await Promise.all(Array.from({ length: 100 }, () =>
    noisy.timeout(2000).emitWithAck('room:create', null)))
  assert.ok(rejected.every(response => response.success === false))
  assert.ok(rejected.some(response => response.code === 'rate_limited'), 'A burst must be bounded before room creation')
  assert.equal(noisy.connected, true, 'Excess requests should not disconnect the player')
  assert.equal((await fetch(`${url}/health`)).ok, true)
  const unaffected = await connectClient()
  const otherRoom = await unaffected.timeout(2000).emitWithAck('room:create', { displayName: 'Unaffected' })
  assert.equal(otherRoom.success, true, 'Another connection must retain its own request budget')
  assert.equal((await unaffected.timeout(2000).emitWithAck('room:leave')).success, true)
  await delay(150)
  const recovered = await noisy.timeout(2000).emitWithAck('room:create', { displayName: 'Recovered' })
  assert.equal(recovered.success, true, 'Requests should resume after the budget refills')
  assert.equal((await noisy.timeout(2000).emitWithAck('room:leave')).success, true)
})
