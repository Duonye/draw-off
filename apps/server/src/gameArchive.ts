import type { GameOutcome, RoundResults } from '@draw-off/shared'
import type { PrismaClient, Prisma } from './generated/prisma/client.js'

export interface FinishedGameArchive {
  id: string
  roomCode: string
  finishedAt: number
  outcome: GameOutcome
  rounds: RoundResults[]
  access?: Array<{ playerId: string; tokenHash: string }>
}

export async function saveGameArchive(database: Pick<PrismaClient, 'game'>, archive: FinishedGameArchive) {
  // The first successful write wins; retries never rewrite completed results.
  await database.game.upsert({
    where: { id: archive.id },
    update: {},
    create: {
      id: archive.id,
      roomCode: archive.roomCode,
      finishedAt: new Date(archive.finishedAt),
      outcome: JSON.parse(JSON.stringify(archive.outcome)) as Prisma.InputJsonValue,
      access: { create: archive.access ?? [] },
      rounds: { create: archive.rounds.map(round => ({
        roundNumber: round.roundNumber,
        results: JSON.parse(JSON.stringify(round)) as Prisma.InputJsonValue,
      })) },
    },
  })
}
