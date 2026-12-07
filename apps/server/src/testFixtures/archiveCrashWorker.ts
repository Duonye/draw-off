import { readdirSync } from 'node:fs'
import { setImmediate } from 'node:timers/promises'
import type { PrismaClient } from '../generated/prisma/client.js'
import { createArchiveWriter } from '../archiveWriter.js'

const [directory, mode, id] = process.argv.slice(2)
if (!directory || !['stage', 'recover'].includes(mode)) throw new Error('Invalid test arguments')
let deliveries = 0
const database = { game: { upsert: async () => {
  deliveries++
  if (mode === 'stage') await new Promise(() => {})
} } } as unknown as PrismaClient
const writer = createArchiveWriter('test-only', database, directory)
if (mode === 'stage') {
  const accepted = writer({ id, roomCode: 'TEST01', finishedAt: 1,
    outcome: { stage: 'no-winner', contenderIds: [], winnerId: null }, rounds: [] })
  if (!accepted) throw new Error('Staging failed')
  process.stdout.write('STAGED\n')
  setInterval(() => {}, 1000)
} else {
  await setImmediate()
  writer.stop()
  if (deliveries !== 1 || readdirSync(directory).some(name => name.endsWith('.json'))) {
    throw new Error('Recovery did not complete exactly once')
  }
  process.stdout.write('RECOVERED\n')
}
