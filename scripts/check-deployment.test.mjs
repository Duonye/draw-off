import assert from 'node:assert/strict'
import { test } from 'node:test'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { deploymentIssues } from './check-deployment.mjs'

const configured = { NODE_ENV: 'production', CLIENT_URL: 'https://play.example.test',
  VITE_SERVER_URL: 'https://api.example.test', PORT: '3001',
  DATABASE_URL: 'postgresql://test:test@db.example.test/draw_off', ARCHIVE_SPOOL_DIR: '/private/archives' }

test('deployment preflight accepts explicit configuration without mutating it', () => {
  assert.deepEqual(deploymentIssues(Object.freeze(configured)), [])
  assert.deepEqual(deploymentIssues({ ...configured, ARCHIVE_SPOOL_DIR: 'C:\\private\\archives' }), [])
})

test('deployment preflight reports every missing setting without values', () => {
  assert.equal(deploymentIssues({}).length, 6)
  const issues = deploymentIssues({ ...configured, CLIENT_URL: 'https://private:secret@example.test/path',
    DATABASE_URL: 'invalid-private-secret' }).join('\n')
  assert.ok(issues.includes('CLIENT_URL') && issues.includes('DATABASE_URL'))
  assert.ok(!issues.includes('private') && !issues.includes('secret') && !issues.includes('example.test'))
})

test('deployment preflight rejects HTTP, credentials and non-origin frontend/backend URLs', () => {
  for (const value of ['http://localhost:5173', 'https://user:password@example.test',
    'https://example.test/app', 'https://example.test?x=1', 'https://example.test/#token']) {
    for (const key of ['CLIENT_URL', 'VITE_SERVER_URL']) {
      assert.ok(deploymentIssues({ ...configured, [key]: value }).some(issue => issue.startsWith(key)))
    }
  }
})

test('deployment preflight rejects invalid ports and accepts assigned bounds', () => {
  for (const PORT of ['0', '-1', '65536', '3e3', '3001suffix', '1.5', '']) {
    assert.ok(deploymentIssues({ ...configured, PORT }).some(issue => issue.startsWith('PORT')))
  }
  for (const PORT of ['1', '65535']) assert.deepEqual(deploymentIssues({ ...configured, PORT }), [])
})

test('deployment preflight requires a database target and explicit absolute spool location', () => {
  for (const DATABASE_URL of ['https://db.example.test/draw_off', 'postgresql://db.example.test/', 'not-a-url']) {
    assert.ok(deploymentIssues({ ...configured, DATABASE_URL }).some(issue => issue.startsWith('DATABASE_URL')))
  }
  for (const ARCHIVE_SPOOL_DIR of ['', './archives', 'archives', 'C:archives']) {
    assert.ok(deploymentIssues({ ...configured, ARCHIVE_SPOOL_DIR }).some(issue => issue.startsWith('ARCHIVE_SPOOL_DIR')))
  }
})

test('deployment command returns a failing exit code for bad configuration and does not echo credentials', () => {
  const run = overrides => spawnSync(process.execPath, [fileURLToPath(new URL('./check-deployment.mjs', import.meta.url))],
    { env: { ...process.env, ...configured, ...overrides }, encoding: 'utf8', timeout: 5000 })
  assert.equal(run({}).status, 0)
  const failed = run({ DATABASE_URL: 'invalid-test-password' })
  assert.equal(failed.status, 1)
  assert.ok(failed.stderr.includes('DATABASE_URL'))
  assert.ok(!(failed.stdout + failed.stderr).includes('invalid-test-password'))
})
