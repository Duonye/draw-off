import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { once } from 'node:events'
import { existsSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { test } from 'node:test'

test('a forced process termination retains its archive and another process replays it', { timeout: 20_000 }, async t => {
  const directory = mkdtempSync(join(tmpdir(), 'draw-off-crash-'))
  const id = randomUUID()
  const fixture = fileURLToPath(new URL('./testFixtures/archiveCrashWorker.ts', import.meta.url))
  const cwd = fileURLToPath(new URL('../', import.meta.url))
  const workers: ReturnType<typeof spawn>[] = []
  t.after(async () => {
    for (const worker of workers) if (worker.pid && worker.exitCode === null && worker.signalCode === null) {
      const exited = once(worker, 'exit'); worker.kill('SIGKILL'); await exited
    }
    assert.ok(resolve(directory).startsWith(resolve(tmpdir()) + sep))
    rmSync(directory, { recursive: true, force: true })
  })
  function start(mode: string) {
    const child = spawn(process.execPath, ['--import', 'tsx', fixture, directory, mode, id], {
      cwd, stdio: ['ignore', 'pipe', 'ignore'], windowsHide: true,
    })
    workers.push(child)
    return child
  }
  const first = start('stage')
  await new Promise<void>((resolve, reject) => {
    let output = ''
    first.stdout!.on('data', data => { output += data.toString(); if (output.includes('STAGED')) resolve() })
    first.once('error', reject)
    first.once('exit', () => reject(new Error('Worker exited before durable staging')))
  })
  assert.equal(existsSync(join(directory, `${id}.json`)), true)
  const terminated = once(first, 'exit')
  first.kill('SIGKILL')
  await terminated
  const second = start('recover')
  let output = ''
  second.stdout!.on('data', data => { output += data.toString() })
  const [code] = await once(second, 'exit')
  assert.equal(code, 0)
  assert.equal(output.includes('RECOVERED'), true)
  assert.equal(existsSync(join(directory, `${id}.json`)), false)
})
