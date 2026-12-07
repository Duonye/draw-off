import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createRequestRateLimit } from './requestRateLimit.js'

test('allows a bounded burst, rejects excess work, and refills over time', () => {
  let time = 0
  const allow = createRequestRateLimit(() => time)
  for (let index = 0; index < 40; index++) assert.equal(allow(), true)
  assert.equal(allow(), false)
  time = 49
  assert.equal(allow(), false)
  time = 50
  assert.equal(allow(), true)
  assert.equal(allow(), false)
  time = 150
  assert.equal(allow(), true)
  assert.equal(allow(), true)
  assert.equal(allow(), false)
})

test('idle time cannot increase the burst ceiling and connections have separate budgets', () => {
  let time = 0
  const first = createRequestRateLimit(() => time)
  const second = createRequestRateLimit(() => time)
  time = 1_000_000
  for (let index = 0; index < 40; index++) assert.equal(first(), true)
  assert.equal(first(), false)
  assert.equal(second(), true)
})

test('clock rollback cannot mint tokens', () => {
  let time = 100
  const allow = createRequestRateLimit(() => time)
  for (let index = 0; index < 40; index++) allow()
  time = 0
  assert.equal(allow(), false)
  time = 100
  assert.equal(allow(), false)
  time = 150
  assert.equal(allow(), true)
})
