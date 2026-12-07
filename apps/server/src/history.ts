import { createHash } from 'node:crypto'
import type { IncomingMessage, ServerResponse } from 'node:http'
import type { PrismaClient } from './generated/prisma/client.js'
import { createRequestRateLimit } from './requestRateLimit.js'

export async function readGameHistory(database: Pick<PrismaClient, 'game' | 'gameRound'>, gameId: string, token: string, roundNumber?: number) {
  const game = await database.game.findFirst({
    where: { id: gameId, access: { some: { tokenHash: createHash('sha256').update(token).digest('hex') } } },
    select: { id: true, roomCode: true, finishedAt: true, outcome: true,
      rounds: { select: { roundNumber: true }, orderBy: { roundNumber: 'asc' } } },
  })
  if (!game) return null
  if (roundNumber === undefined) return game
  const round = await database.gameRound.findUnique({
    where: { gameId_roundNumber: { gameId, roundNumber } }, select: { results: true },
  })
  return round ? { results: round.results } : null
}

export function createHistoryHandler(database: PrismaClient | null, origin: string) {
  const allow = createRequestRateLimit()
  return async (request: IncomingMessage, response: ServerResponse): Promise<boolean> => {
    if (!request.url?.startsWith('/api/history/')) return false
    response.setHeader('Cache-Control', 'no-store')
    response.setHeader('Referrer-Policy', 'no-referrer')
    response.setHeader('Content-Type', 'application/json')
    const reply = (status: number, error: string) => { response.writeHead(status); response.end(JSON.stringify({ error })) }
    if (request.headers.origin && request.headers.origin !== origin) { reply(403, 'Origin not allowed.'); return true }
    if (request.headers.origin === origin) {
      response.setHeader('Access-Control-Allow-Origin', origin)
      response.setHeader('Vary', 'Origin')
    }
    if (!allow()) { reply(429, 'Too many history requests. Try again shortly.'); return true }
    if (request.method === 'OPTIONS') {
      response.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS')
      response.setHeader('Access-Control-Allow-Headers', 'Authorization')
      response.writeHead(204); response.end(); return true
    }
    if (request.method !== 'GET') { reply(405, 'Method not allowed.'); return true }
    const match = /^\/api\/history\/([a-f0-9-]{36})(?:\/rounds\/([1-9][0-9]{0,5}))?$/.exec(request.url)
    const token = /^Bearer ([a-f0-9]{64})$/.exec(request.headers.authorization ?? '')?.[1]
    if (!match || !/^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(match[1]) || !token) {
      reply(404, 'Saved game unavailable or private link invalid.'); return true
    }
    if (!database) { reply(503, 'Game history is not configured on this server.'); return true }
    try {
      const history = await readGameHistory(database, match[1], token, match[2] ? Number(match[2]) : undefined)
      if (!history) reply(404, 'Saved game unavailable or private link invalid.')
      else { response.writeHead(200); response.end(JSON.stringify(history)) }
    } catch {
      reply(503, 'Game history is temporarily unavailable. Please try again.')
    }
    return true
  }
}
