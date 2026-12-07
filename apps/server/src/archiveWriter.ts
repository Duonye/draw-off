import { fileURLToPath } from 'node:url'
import { PrismaPg } from '@prisma/adapter-pg'
import { PrismaClient } from './generated/prisma/client.js'
import { ArchiveSpool } from './archiveSpool.js'
import { saveGameArchive, type FinishedGameArchive } from './gameArchive.js'

export function createArchiveWriter(connectionString: string | undefined, sharedDatabase?: PrismaClient,
  directory = process.env.ARCHIVE_SPOOL_DIR ?? fileURLToPath(new URL('../.archive-spool/', import.meta.url))) {
  if (!connectionString) return Object.assign((_archive: FinishedGameArchive) => true, { stop() {} })
  const spool = new ArchiveSpool(directory)
  const database = sharedDatabase ?? new PrismaClient({ adapter: new PrismaPg({ connectionString,
    connectionTimeoutMillis: 5000, query_timeout: 10_000 }) })
  const notYetStaged = new Map<string, FinishedGameArchive>()
  const completed = new Set<string>()
  let running = false
  let retry: ReturnType<typeof setTimeout> | null = null
  let stopped = false

  async function drain() {
    if (running || stopped) return
    running = true
    try {
      for (const [id, archive] of notYetStaged) {
        try { spool.put(archive); notYetStaged.delete(id) }
        catch { console.error('Archive could not be secured on disk; keep this server running while storage is repaired.') }
      }
      let batch: string[]
      while ((batch = spool.pendingIds()).length) {
        for (const id of batch) {
          if (stopped) return
          const archive = spool.read(id)
          if (!archive) continue
          try {
            await saveGameArchive(database, archive)
            if (stopped) return
            // A crash after commit and before removal safely replays the same upsert.
            spool.remove(id)
            completed.add(id)
            if (completed.size > 1000) completed.delete(completed.values().next().value!)
          } catch {
            console.error('Game archive delivery failed; its disk record will be retried after recovery or restart.')
            return
          }
        }
      }
    } catch {
      console.error('Archive spool could not be processed; retained records will be retried.')
    } finally {
      running = false
      let needsRetry = notYetStaged.size > 0
      try { needsRetry ||= spool.pendingIds(1).length > 0 } catch { needsRetry = true }
      if (!stopped && needsRetry && retry === null) {
        retry = setTimeout(() => { retry = null; void drain() }, 5000)
        retry.unref()
      }
    }
  }

  void drain()
  const enqueue = (archive: FinishedGameArchive): boolean => {
    if (stopped) return false
    if (completed.has(archive.id)) return true
    let staged = true
    try { spool.put(archive) }
    catch {
      notYetStaged.set(archive.id, archive)
      staged = false
      console.error('Archive could not be secured on disk; keep this server running while storage is repaired.')
    }
    void drain()
    return staged
  }
  return Object.assign(enqueue, { stop() {
    stopped = true
    if (retry) clearTimeout(retry)
    if (!sharedDatabase) void database.$disconnect()
  } })
}
