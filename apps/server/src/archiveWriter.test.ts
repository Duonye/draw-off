import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { mkdtempSync, renameSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve, sep } from 'node:path'
import { test, type TestContext } from 'node:test'
import { setImmediate } from 'node:timers/promises'
import type { PrismaClient } from './generated/prisma/client.js'
import { createArchiveWriter } from './archiveWriter.js'
import { ArchiveSpool } from './archiveSpool.js'
import type { FinishedGameArchive } from './gameArchive.js'

function fixture(): FinishedGameArchive { return { id: randomUUID(), roomCode: 'TEST01', finishedAt: 1,
  outcome: { stage: 'no-winner', contenderIds: [], winnerId: null }, rounds: [] } }
function directory(t: TestContext) {
  const dir = mkdtempSync(join(tmpdir(), 'draw-off-writer-'))
  t.after(() => { for (const candidate of [dir, `${dir}-parked`]) {
    assert.ok(resolve(candidate).startsWith(resolve(tmpdir()) + sep))
    rmSync(candidate, { recursive: true, force: true })
  } })
  return dir
}

test('archive failure retains its disk file and retries without duplicate delivery', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  t.mock.method(console, 'error', () => {})
  const dir = directory(t), archive = fixture()
  let calls = 0
  const db = { game: { upsert: async () => { calls++; if (calls === 1) throw new Error('private diagnostic') } } } as unknown as PrismaClient
  const write = createArchiveWriter('configured', db, dir)
  t.after(() => write.stop())
  assert.equal(write(archive), true)
  write(archive)
  await setImmediate()
  assert.equal(calls, 1)
  assert.equal(new ArchiveSpool(dir).pendingIds().length, 1)
  t.mock.timers.tick(5000)
  await setImmediate()
  assert.equal(calls, 2)
  assert.equal(new ArchiveSpool(dir).pendingIds().length, 0)
  write(archive)
  assert.equal(calls, 2)
})

test('more than 100 pending archives remain on disk and all eventually deliver', async t => {
  const dir = directory(t)
  let calls = 0
  let release: () => void = () => {}
  const blocked = new Promise<void>(resolve => { release = resolve })
  const db = { game: { upsert: async () => { calls++; await blocked } } } as unknown as PrismaClient
  createArchiveWriter(undefined, db, dir)(fixture())
  assert.equal(calls, 0)
  const write = createArchiveWriter('configured', db, dir)
  t.after(() => write.stop())
  for (let index = 0; index < 105; index++) assert.equal(write(fixture()), true)
  assert.equal(new ArchiveSpool(dir).pendingIds(1000).length, 105)
  release()
  await setImmediate()
  assert.equal(calls, 105)
  assert.equal(new ArchiveSpool(dir).pendingIds().length, 0)
})

test('a new writer recovers the prior writer backlog without a new game event', async t => {
  t.mock.method(console, 'error', () => {})
  const dir = directory(t), archive = fixture()
  const unavailable = { game: { upsert: async () => { throw new Error('unavailable') } } } as unknown as PrismaClient
  const oldWriter = createArchiveWriter('configured', unavailable, dir)
  oldWriter(archive)
  await setImmediate()
  oldWriter.stop()
  let calls = 0
  const available = { game: { upsert: async () => { calls++ } } } as unknown as PrismaClient
  const recovered = createArchiveWriter('configured', available, dir)
  t.after(() => recovered.stop())
  await setImmediate()
  assert.equal(calls, 1)
  assert.equal(new ArchiveSpool(dir).pendingIds().length, 0)
})

test('disk staging failure returns false and retries after filesystem recovery', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  t.mock.method(console, 'error', () => {})
  const dir = directory(t)
  let calls = 0
  const db = { game: { upsert: async () => { calls++ } } } as unknown as PrismaClient
  const write = createArchiveWriter('configured', db, dir)
  t.after(() => write.stop())
  renameSync(dir, `${dir}-parked`)
  assert.equal(write(fixture()), false)
  assert.equal(calls, 0)
  renameSync(`${dir}-parked`, dir)
  t.mock.timers.tick(5000)
  await setImmediate()
  assert.equal(calls, 1)
})
