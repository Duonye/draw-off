import assert from 'node:assert/strict'
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { join, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { test } from 'node:test'
import { createServer } from 'vite'

test('Vite refuses private archive files through direct, raw and import requests', { timeout: 20_000 }, async t => {
  const spoolRoot = fileURLToPath(new URL('../../server/.archive-spool/', import.meta.url))
  mkdirSync(spoolRoot, { recursive: true })
  const directory = mkdtempSync(join(spoolRoot, 'privacy-probe-'))
  const filename = join(directory, 'probe.json')
  const sentinel = 'PRIVATE_ARCHIVE_VERIFICATION_SENTINEL'
  writeFileSync(filename, JSON.stringify({ test: sentinel }), { mode: 0o600 })
  t.after(() => {
    assert.ok(resolve(directory).startsWith(resolve(spoolRoot) + sep))
    rmSync(directory, { recursive: true, force: true })
  })
  const server = await createServer({
    root: fileURLToPath(new URL('../', import.meta.url)),
    configFile: fileURLToPath(new URL('../vite.config.ts', import.meta.url)),
    logLevel: 'silent', server: { host: '127.0.0.1', port: 0 },
  })
  t.after(() => server.close())
  await server.listen()
  const address = server.httpServer!.address()
  assert.ok(address && typeof address !== 'string')
  const url = `http://127.0.0.1:${address.port}/@fs/${filename.replaceAll('\\', '/')}`
  for (const suffix of ['', '?raw', '?import']) {
    const response = await fetch(url + suffix)
    assert.equal(response.status, 403)
    assert.equal((await response.text()).includes(sentinel), false)
  }
})
