/// <reference types="node" />
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { remainingDrawingSeconds } from './drawingClock.ts'

test('countdown uses the server sample and monotonic elapsed time', () => {
  assert.equal(remainingDrawingSeconds(61_000, 1000, 0), 60)
  assert.equal(remainingDrawingSeconds(61_000, 1000, 1000), 59)
  assert.equal(remainingDrawingSeconds(61_000, 31_000, 0), 30)
})

test('countdown rounds up until the exact boundary and never goes negative', () => {
  assert.equal(remainingDrawingSeconds(61_000, 1000, 59_999), 1)
  assert.equal(remainingDrawingSeconds(61_000, 1000, 60_000), 0)
  assert.equal(remainingDrawingSeconds(61_000, 1000, 90_000), 0)
})

test('a restored clock sample does not grant a fresh drawing window', () => {
  assert.equal(remainingDrawingSeconds(61_000, 60_000, 0), 1)
  assert.equal(remainingDrawingSeconds(61_000, 62_000, 0), 0)
})
