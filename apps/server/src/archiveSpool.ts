import { createHash, randomUUID } from 'node:crypto'
import { closeSync, existsSync, fsyncSync, lstatSync, mkdirSync, openSync,
  readFileSync, readdirSync, renameSync, unlinkSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import type { FinishedGameArchive } from './gameArchive.js'

const UUID = /^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/
const digest = (value: string) => createHash('sha256').update(value).digest('hex')

function valid(value: unknown): value is FinishedGameArchive {
  if (!value || typeof value !== 'object') return false
  const item = value as FinishedGameArchive
  return typeof item.id === 'string' && UUID.test(item.id)
    && typeof item.roomCode === 'string' && /^[A-Z0-9]{6}$/.test(item.roomCode)
    && Number.isSafeInteger(item.finishedAt) && item.finishedAt >= 0
    && !!item.outcome && ['winner', 'no-winner'].includes(item.outcome.stage)
    && Array.isArray(item.outcome.contenderIds)
    && Array.isArray(item.rounds) && item.rounds.every(round => round.roomCode === item.roomCode
      && Number.isSafeInteger(round.roundNumber) && round.roundNumber > 0
      && Array.isArray(round.players) && Array.isArray(round.drawings))
    && new Set(item.rounds.map(round => round.roundNumber)).size === item.rounds.length
    && (item.access === undefined || (Array.isArray(item.access) && item.access.every(access =>
      UUID.test(access.playerId) && /^[a-f0-9]{64}$/.test(access.tokenHash))))
}

export class ArchiveSpool {
  constructor(readonly directory: string) {
    try {
      mkdirSync(directory, { recursive: true, mode: 0o700 })
      const probe = join(directory, `.probe-${randomUUID()}`)
      const descriptor = openSync(probe, 'wx', 0o600)
      try { fsyncSync(descriptor) } finally { closeSync(descriptor); unlinkSync(probe) }
      this.recoverTemporaryFiles()
    } catch { throw new Error('Archive spool unavailable. Configure a writable persistent ARCHIVE_SPOOL_DIR.') }
  }

  private filename(id: string) {
    if (!UUID.test(id)) throw new Error('Invalid archive identifier')
    return join(this.directory, `${id}.json`)
  }

  private syncDirectory() {
    // Directory fsync is supported on Unix; Windows may reject directory handles.
    let descriptor: number | undefined
    try { descriptor = openSync(this.directory, 'r'); fsyncSync(descriptor) }
    catch { /* File data has already been flushed before publication. */ }
    finally { if (descriptor !== undefined) closeSync(descriptor) }
  }

  private decode(filename: string): FinishedGameArchive {
    if (!lstatSync(filename).isFile()) throw new Error('Not a regular archive file')
    const envelope = JSON.parse(readFileSync(filename, 'utf8'))
    if (envelope.version !== 1 || !valid(envelope.archive)
        || envelope.checksum !== digest(JSON.stringify(envelope.archive))) throw new Error('Invalid archive envelope')
    return envelope.archive
  }

  private quarantine(filename: string) {
    renameSync(filename, `${filename}.${randomUUID()}.invalid`)
    console.error('Invalid archive spool record retained for manual recovery; other records will continue.')
  }

  private recoverTemporaryFiles() {
    for (const name of readdirSync(this.directory)) {
      if (!/^[a-f0-9-]{36}\.[a-f0-9-]{36}\.tmp$/.test(name)) continue
      const filename = join(this.directory, name)
      let archive: FinishedGameArchive
      try { archive = this.decode(filename) }
      catch { this.quarantine(filename); continue }
      if (name.slice(0, 36) !== archive.id) { this.quarantine(filename); continue }
      const final = this.filename(archive.id)
      if (this.read(archive.id)) unlinkSync(filename)
      else renameSync(filename, final)
    }
    this.syncDirectory()
  }

  pendingIds(limit = 100): string[] {
    return readdirSync(this.directory).filter(name => name.endsWith('.json') && UUID.test(name.slice(0, -5)))
      .sort().slice(0, limit).map(name => name.slice(0, -5))
  }

  read(id: string): FinishedGameArchive | null {
    const filename = this.filename(id)
    if (!existsSync(filename)) return null
    try {
      const archive = this.decode(filename)
      if (archive.id !== id) throw new Error('Mismatched archive identifier')
      return archive
    } catch { this.quarantine(filename); return null }
  }

  put(archive: FinishedGameArchive) {
    if (!valid(archive)) throw new Error('Invalid completed game archive')
    if (this.read(archive.id)) return
    // Project the top-level fields: connection credentials are never spool metadata.
    const record: FinishedGameArchive = { id: archive.id, roomCode: archive.roomCode,
      finishedAt: archive.finishedAt, outcome: { stage: archive.outcome.stage,
        contenderIds: [...archive.outcome.contenderIds], winnerId: archive.outcome.winnerId }, rounds: archive.rounds,
      access: archive.access?.map(({ playerId, tokenHash }) => ({ playerId, tokenHash })) }
    const payload = JSON.stringify(record)
    const temporary = join(this.directory, `${archive.id}.${randomUUID()}.tmp`)
    const descriptor = openSync(temporary, 'wx', 0o600)
    let flushed = false
    try { writeFileSync(descriptor, JSON.stringify({ version: 1, checksum: digest(payload), archive: record })); fsyncSync(descriptor); flushed = true }
    finally {
      closeSync(descriptor)
      if (!flushed) { try { unlinkSync(temporary) } catch { /* Retain an inaccessible partial file for recovery. */ } }
    }
    renameSync(temporary, this.filename(archive.id))
    this.syncDirectory()
  }

  remove(id: string) {
    const filename = this.filename(id)
    if (existsSync(filename)) unlinkSync(filename)
    this.syncDirectory()
  }
}
