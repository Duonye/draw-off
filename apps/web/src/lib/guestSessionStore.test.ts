/// <reference types="node" />
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createGuestSessionStore } from './guestSessionStore.ts'

const KEY = 'draw-off:guest-session'
const session = { roomCode: 'ROOM01', playerId: 'test-player', sessionToken: 'a'.repeat(64) }
function storage() {
  const entries = new Map<string, string>()
  return {
    getItem: (key: string) => entries.get(key) ?? null,
    setItem: (key: string, value: string) => { entries.set(key, value) },
    removeItem: (key: string) => { entries.delete(key) },
  }
}
function blocked(): never { throw new Error('Storage unavailable') }

test('persists only credentials and restores an independent copy after refresh', () => {
  const disk = storage()
  const store = createGuestSessionStore(() => disk)
  store.save({ ...session, extra: 'private room data' } as typeof session)
  assert.deepEqual(JSON.parse(disk.getItem(KEY)!), session)
  const restored = createGuestSessionStore(() => disk)
  const loaded = restored.load()!
  loaded.playerId = 'changed'
  assert.deepEqual(restored.load(), session)
  assert.equal(restored.getWarning(), null)
})

test('blocked storage getter permits in-memory play and safe session clearing', () => {
  const store = createGuestSessionStore(blocked)
  assert.equal(store.load(), null)
  assert.match(store.getWarning()!, /unavailable/)
  store.save(session)
  assert.deepEqual(store.load(), session)
  assert.match(store.getWarning()!, /refreshing/)
  assert.ok(!store.getWarning()!.includes(session.sessionToken))
  store.clear()
  assert.equal(store.load(), null)
})

test('quota failure keeps new credentials authoritative over an older saved session', () => {
  const disk = storage()
  disk.setItem(KEY, JSON.stringify({ ...session, playerId: 'old-player' }))
  const store = createGuestSessionStore(() => ({ ...disk, setItem: blocked }))
  store.save(session)
  assert.deepEqual(store.load(), session)
  assert.match(store.getWarning()!, /only in this tab/)
})

test('failed removal cannot resurrect credentials in the active tab', () => {
  const disk = storage()
  disk.setItem(KEY, JSON.stringify(session))
  const store = createGuestSessionStore(() => ({ ...disk, removeItem: blocked }))
  store.load()
  store.clear()
  assert.equal(store.load(), null)
  assert.match(store.getWarning()!, /could not be fully cleared/)
})

test('invalid persisted data is removed without touching unrelated keys', () => {
  for (const value of ['{', 'null', '{}', JSON.stringify({ ...session, sessionToken: '' }), JSON.stringify({ ...session, roomCode: 'bad' })]) {
    const disk = storage()
    disk.setItem(KEY, value)
    disk.setItem('unrelated', 'keep')
    const store = createGuestSessionStore(() => disk)
    assert.equal(store.load(), null)
    assert.equal(disk.getItem(KEY), null)
    assert.equal(disk.getItem('unrelated'), 'keep')
    assert.match(store.getWarning()!, /invalid/)
  }
})

test('draft cleanup failure does not prevent credential removal', () => {
  for (const cleanup of [() => false, blocked]) {
    const disk = storage()
    const store = createGuestSessionStore(() => disk, cleanup)
    store.save(session)
    store.clear()
    assert.equal(disk.getItem(KEY), null)
    assert.equal(store.load(), null)
    assert.match(store.getWarning()!, /could not be fully cleared/)
  }
})

test('storage recovery clears the warning and notifies subscribed UI', () => {
  const disk = storage()
  let unavailable = true
  const store = createGuestSessionStore(() => unavailable ? blocked() : disk)
  let notifications = 0
  const unsubscribe = store.subscribe(() => { notifications++ })
  store.save(session)
  store.save(session)
  assert.equal(notifications, 1)
  unavailable = false
  store.save(session)
  assert.equal(store.getWarning(), null)
  assert.equal(notifications, 2)
  unsubscribe()
  unavailable = true
  store.save(session)
  assert.equal(notifications, 2)
})
