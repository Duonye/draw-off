import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { once } from 'node:events'
import { test } from 'node:test'
import { createHistoryHandler } from './history.js'

test('history HTTP boundary requires a bearer token, restricts origins and disables caching', async t => {
  const handler = createHistoryHandler(null, 'http://localhost:5173')
  const server = createServer((request, response) => {
    void handler(request, response).then(handled => { if (!handled) { response.writeHead(404); response.end() } })
  })
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  t.after(() => new Promise<void>(resolve => server.close(() => resolve())))
  const address = server.address()
  assert.ok(address && typeof address !== 'string')
  const url = `http://127.0.0.1:${address.port}/api/history/00000000-0000-0000-0000-000000000000`
  const missing = await fetch(url)
  assert.equal(missing.status, 404)
  assert.equal(missing.headers.get('cache-control'), 'no-store')
  assert.equal(missing.headers.get('referrer-policy'), 'no-referrer')
  const preflight = await fetch(url, { method: 'OPTIONS', headers: { Origin: 'http://localhost:5173' } })
  assert.equal(preflight.status, 204)
  assert.equal(preflight.headers.get('access-control-allow-origin'), 'http://localhost:5173')
  const foreign = await fetch(url, { headers: { Origin: 'http://other.invalid' } })
  assert.equal(foreign.status, 403)
  assert.equal(foreign.headers.has('access-control-allow-origin'), false)
  assert.equal((await fetch(url, { method: 'POST' })).status, 405)
  assert.equal((await fetch(`${url}?token=invalid`)).status, 404)
  assert.equal((await fetch(url, { headers: { Authorization: `Bearer ${'0'.repeat(64)}` } })).status, 503)
})
