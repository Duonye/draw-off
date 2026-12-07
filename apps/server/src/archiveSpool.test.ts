import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { existsSync, mkdtempSync, readFileSync, readdirSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve, sep } from 'node:path'
import { test, type TestContext } from 'node:test'
import { ArchiveSpool } from './archiveSpool.js'
import type { FinishedGameArchive } from './gameArchive.js'

function setup(t: TestContext) {
  const dir = mkdtempSync(join(tmpdir(), 'draw-off-spool-'))
  t.after(() => { assert.ok(resolve(dir).startsWith(resolve(tmpdir()) + sep)); rmSync(dir, { recursive: true, force: true }) })
  const archive: FinishedGameArchive = { id: randomUUID(), roomCode: 'TEST01', finishedAt: 1,
    outcome: { stage: 'no-winner', contenderIds: [], winnerId: null }, rounds: [] }
  return { dir, archive, spool: new ArchiveSpool(dir) }
}

test('disk staging preserves the first snapshot across instances without extra credential fields', t => {
  const { dir, archive, spool } = setup(t)
  spool.put({ ...archive, sessionToken: 'not-for-disk' } as FinishedGameArchive)
  const original = structuredClone(archive)
  archive.finishedAt = 2
  spool.put(archive)
  assert.deepEqual(new ArchiveSpool(dir).read(archive.id), original)
  assert.equal(readFileSync(join(dir, `${archive.id}.json`), 'utf8').includes('not-for-disk'), false)
})

test('complete temporary records recover after interruption before publication', t => {
  const { dir, archive, spool } = setup(t)
  spool.put(archive)
  renameSync(join(dir, `${archive.id}.json`), join(dir, `${archive.id}.${randomUUID()}.tmp`))
  assert.deepEqual(new ArchiveSpool(dir).read(archive.id), archive)
})

test('corrupt records are retained separately and do not block valid records', t => {
  t.mock.method(console, 'error', () => {})
  const { dir, archive, spool } = setup(t)
  spool.put(archive)
  const corruptId = randomUUID()
  writeFileSync(join(dir, `${corruptId}.json`), '{truncated')
  assert.equal(spool.read(corruptId), null)
  assert.deepEqual(spool.read(archive.id), archive)
  assert.equal(readdirSync(dir).some(name => name.endsWith('.invalid')), true)
})

test('a complete temporary record replaces a corrupt final record on restart', t => {
  t.mock.method(console, 'error', () => {})
  const { dir, archive, spool } = setup(t)
  spool.put(archive)
  renameSync(join(dir, `${archive.id}.json`), join(dir, `${archive.id}.${randomUUID()}.tmp`))
  writeFileSync(join(dir, `${archive.id}.json`), 'broken')
  assert.deepEqual(new ArchiveSpool(dir).read(archive.id), archive)
})

test('checksum changes are detected and path traversal is rejected', t => {
  t.mock.method(console, 'error', () => {})
  const { dir, archive, spool } = setup(t)
  spool.put(archive)
  const filename = join(dir, `${archive.id}.json`)
  const envelope = JSON.parse(readFileSync(filename, 'utf8'))
  envelope.archive.finishedAt = 9
  writeFileSync(filename, JSON.stringify(envelope))
  assert.equal(spool.read(archive.id), null)
  assert.throws(() => spool.read('../outside'))
  assert.equal(existsSync(filename), false)
})
