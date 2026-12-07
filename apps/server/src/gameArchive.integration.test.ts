import 'dotenv/config'
import assert from 'node:assert/strict'
import { createHash, randomBytes, randomUUID } from 'node:crypto'
import { test } from 'node:test'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve, sep } from 'node:path'
import { setImmediate } from 'node:timers/promises'
import { PrismaPg } from '@prisma/adapter-pg'
import { PrismaClient } from './generated/prisma/client.js'
import { saveGameArchive, type FinishedGameArchive } from './gameArchive.js'
import { readGameHistory } from './history.js'
import { ArchiveSpool } from './archiveSpool.js'
import { createArchiveWriter } from './archiveWriter.js'
import { GAME_CONFIG } from '@draw-off/shared'
import { createRoom, joinRoom, registerSocketMembership, startRoom, getPublicRoom,
  getPrivateRoundState, finishReview, nextRound, leaveRoom, getFinishedGameArchive } from './rooms.js'

test('PostgreSQL replays a disk-spooled game atomically and preserves the first result on retry', async () => {
  const connectionString = process.env.DATABASE_URL
  assert.ok(connectionString, 'Configure the private server environment before database integration tests')
  assert.equal(new URL(connectionString).pathname, '/draw_off', 'Use the dedicated Draw Off database')
  const database = new PrismaClient({ adapter: new PrismaPg({ connectionString, connectionTimeoutMillis: 5000 }) })
  const rollback = new Error('intentional test rollback')
  const spoolDirectory = mkdtempSync(join(tmpdir(), 'draw-off-db-spool-'))
  const token = randomBytes(32).toString('hex')
  const archive: FinishedGameArchive = {
    id: randomUUID(), roomCode: 'TEST01', finishedAt: Date.now(),
    outcome: { stage: 'no-winner', contenderIds: [], winnerId: null },
    rounds: [{ roomCode: 'TEST01', roundNumber: 1, scoringMode: 'standard', players: [], drawings: [] }],
    access: [{ playerId: randomUUID(), tokenHash: createHash('sha256').update(token).digest('hex') }],
  }
  try {
    await assert.rejects(database.$transaction(async transaction => {
      new ArchiveSpool(spoolDirectory).put(archive)
      let delivered: () => void = () => {}
      const saved = new Promise<void>(resolve => { delivered = resolve })
      const deliveryDatabase = { game: { upsert: async (...args: Parameters<typeof transaction.game.upsert>) => {
        const result = await transaction.game.upsert(...args)
        delivered()
        return result
      } } } as unknown as PrismaClient
      const writer = createArchiveWriter('configured', deliveryDatabase, spoolDirectory)
      try {
        await Promise.race([saved, new Promise((_, reject) => {
          const timeout = setTimeout(() => reject(new Error('Spool delivery timed out')), 4000)
          timeout.unref()
        })])
        await setImmediate()
        assert.equal(new ArchiveSpool(spoolDirectory).pendingIds().length, 0)
      } finally { writer.stop() }
      await saveGameArchive(transaction, { ...archive, rounds: [] })
      const stored = await transaction.game.findUnique({ where: { id: archive.id }, include: { rounds: true } })
      assert.ok(stored)
      assert.equal(stored.rounds.length, 1)
      assert.deepEqual(stored.outcome, archive.outcome)
      assert.deepEqual(stored.rounds[0].results, archive.rounds[0])
      const history = await readGameHistory(transaction, archive.id, token)
      assert.ok(history)
      assert.equal(JSON.stringify(history).includes(token), false)
      assert.equal(JSON.stringify(history).includes('tokenHash'), false)
      assert.equal(await readGameHistory(transaction, archive.id, randomBytes(32).toString('hex')), null)
      assert.deepEqual(await readGameHistory(transaction, archive.id, token, 1), { results: archive.rounds[0] })
      throw rollback
    }), error => error === rollback)
    assert.equal(await database.game.findUnique({ where: { id: archive.id } }), null,
      'Database integration test must leave no game record behind')
  } finally {
    await database.$disconnect()
    assert.ok(resolve(spoolDirectory).startsWith(resolve(tmpdir()) + sep))
    rmSync(spoolDirectory, { recursive: true, force: true })
  }
})

test('a completed five-round game archives departed-player access without session credentials', async t => {
  t.mock.timers.enable({ apis: ['Date'], now: Date.now() })
  const host = createRoom('Archive Host')
  assert.ok(host.success)
  const guest = joinRoom('Archive Guest', host.room.code)
  assert.ok(guest.success)
  const hostSocket = randomUUID(), guestSocket = randomUUID()
  registerSocketMembership(hostSocket, host.room.code, host.playerId)
  registerSocketMembership(guestSocket, host.room.code, guest.playerId)
  t.after(() => { leaveRoom(hostSocket); leaveRoom(guestSocket) })
  assert.equal(startRoom(hostSocket).success, true)
  const access = getPrivateRoundState(guestSocket)!.historyAccess!
  for (let number = 1; number <= 5; number++) {
    t.mock.timers.tick(GAME_CONFIG.DRAWING_TIME_SECONDS * 1000)
    getPublicRoom(host.room.code)
    t.mock.timers.tick(GAME_CONFIG.GUESSING_TIME_SECONDS * 1000)
    getPublicRoom(host.room.code)
    assert.equal(finishReview(hostSocket, { roundNumber: number }).success, true)
    if (number < 5) assert.equal(nextRound(hostSocket, { roundNumber: number }).success, true)
  }
  assert.equal(getPublicRoom(host.room.code)?.outcome.stage, 'sudden-death')
  leaveRoom(guestSocket)
  const archive = getFinishedGameArchive(host.room.code)!
  assert.equal(archive.rounds.length, 5)
  assert.equal(JSON.stringify(archive).includes(guest.sessionToken), false)
  assert.equal(JSON.stringify(archive).includes(access.accessToken), false)
  const database = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL!, connectionTimeoutMillis: 5000 }) })
  const rollback = new Error('rollback completed game test')
  try {
    await assert.rejects(database.$transaction(async transaction => {
      await saveGameArchive(transaction, archive)
      const history = await readGameHistory(transaction, access.gameId, access.accessToken)
      assert.ok(history, 'A departed participant retains their private history access')
      assert.equal('rounds' in history && history.rounds.length, 5)
      throw rollback
    }), error => error === rollback)
    assert.equal(await database.game.findUnique({ where: { id: archive.id } }), null)
  } finally { await database.$disconnect() }
})
