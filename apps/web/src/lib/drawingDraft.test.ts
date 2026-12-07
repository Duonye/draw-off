/// <reference types="node" />
import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  clearDrawingDrafts,
  drawingDraftKey,
  readDrawingDraft,
  removeDrawingDraft,
  saveDrawingDraft,
} from './drawingDraft.ts'

const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAAB'

function memoryStorage() {
  const entries = new Map<string, string>()
  return {
    get length() { return entries.size },
    getItem(key: string) { return entries.get(key) ?? null },
    setItem(key: string, value: string) { entries.set(key, value) },
    removeItem(key: string) { entries.delete(key) },
    key(index: number) { return [...entries.keys()][index] ?? null },
  }
}

test('saves and reads a draft without mixing rooms, players, or rounds', () => {
  const storage = memoryStorage()
  const key = drawingDraftKey('ROOM01', 'player-one', 1)
  assert.equal(saveDrawingDraft(key, PNG, storage), null)
  assert.deepEqual(readDrawingDraft(key, storage), { image: PNG, warning: null })
  for (const other of [
    drawingDraftKey('ROOM02', 'player-one', 1),
    drawingDraftKey('ROOM01', 'player-two', 1),
    drawingDraftKey('ROOM01', 'player-one', 2),
  ]) {
    assert.notEqual(other, key)
    assert.deepEqual(readDrawingDraft(other, storage), { image: null, warning: null })
  }
  assert.equal(storage.getItem(key), PNG)
})

test('independent tab stores do not share a draft', () => {
  const firstTab = memoryStorage()
  const secondTab = memoryStorage()
  const key = drawingDraftKey('ROOM01', 'player-one', 1)
  saveDrawingDraft(key, PNG, firstTab)
  assert.equal(readDrawingDraft(key, secondTab).image, null)
})

test('Clear removes the saved image so the next read is blank', () => {
  const storage = memoryStorage()
  const key = drawingDraftKey('ROOM01', 'player-one', 1)
  saveDrawingDraft(key, PNG, storage)
  assert.equal(removeDrawingDraft(key, storage), null)
  assert.deepEqual(readDrawingDraft(key, storage), { image: null, warning: null })
})

test('session cleanup removes all drawing drafts and preserves unrelated storage', () => {
  const storage = memoryStorage()
  storage.setItem('draw-off:guest-session', 'session-placeholder')
  storage.setItem('unrelated', 'keep')
  saveDrawingDraft(drawingDraftKey('ROOM01', 'player-one', 1), PNG, storage)
  saveDrawingDraft(drawingDraftKey('ROOM01', 'player-one', 2), PNG, storage)
  assert.equal(clearDrawingDrafts(storage), true)
  assert.equal(storage.length, 2)
  assert.equal(storage.getItem('draw-off:guest-session'), 'session-placeholder')
  assert.equal(storage.getItem('unrelated'), 'keep')
})

test('rejects invalid or oversized draft data instead of treating it as an image', () => {
  const storage = memoryStorage()
  const key = drawingDraftKey('ROOM01', 'player-one', 1)
  storage.setItem(key, 'https://example.invalid/image.png')
  assert.equal(readDrawingDraft(key, storage).image, null)
  assert.ok(readDrawingDraft(key, storage).warning)
  assert.ok(saveDrawingDraft(key, 'not-an-image', storage))
  assert.ok(saveDrawingDraft(key, 'data:image/png;base64,' + 'A'.repeat(3_000_000), storage))
})

test('reports unavailable storage without throwing', (t) => {
  const storage = memoryStorage()
  t.mock.method(storage, 'getItem', () => { throw new Error('Unavailable') })
  const result = readDrawingDraft(drawingDraftKey('ROOM01', 'player-one', 1), storage)
  assert.equal(result.image, null)
  assert.ok(result.warning)
})

test('a failed save reports the problem and preserves the last stored draft', (t) => {
  const storage = memoryStorage()
  const key = drawingDraftKey('ROOM01', 'player-one', 1)
  saveDrawingDraft(key, PNG, storage)
  t.mock.method(storage, 'setItem', () => { throw new Error('Quota exceeded') })
  assert.ok(saveDrawingDraft(key, PNG + 'AA', storage))
  assert.equal(readDrawingDraft(key, storage).image, PNG)
})

test('reports failed deletion and cleanup without claiming the draft was removed', (t) => {
  const storage = memoryStorage()
  const key = drawingDraftKey('ROOM01', 'player-one', 1)
  saveDrawingDraft(key, PNG, storage)
  t.mock.method(storage, 'removeItem', () => { throw new Error('Unavailable') })
  assert.ok(removeDrawingDraft(key, storage))
  assert.equal(clearDrawingDrafts(storage), false)
  assert.equal(readDrawingDraft(key, storage).image, PNG)
})
