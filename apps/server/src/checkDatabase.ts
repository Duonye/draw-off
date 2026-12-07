import 'dotenv/config'
import { Client } from 'pg'

async function checkDatabase() {
  const connectionString = process.env.DATABASE_URL
  if (!connectionString) throw new Error('missing configuration')
  const url = new URL(connectionString)
  if (!['postgresql:', 'postgres:'].includes(url.protocol) || url.pathname !== '/draw_off') {
    throw new Error('Use the dedicated draw_off database')
  }
  const client = new Client({ connectionString, connectionTimeoutMillis: 5000,
    query_timeout: 5000, application_name: 'draw-off-connection-check' })
  try {
    await client.connect()
    const result = await client.query("SELECT to_regclass('public.\"Game\"') IS NOT NULL AS ready")
    console.log(result.rows[0]?.ready
      ? 'Database connection verified; the game archive table exists.'
      : 'Database connection verified; the initial migration is still required.')
  } finally {
    await client.end()
  }
}

checkDatabase().catch(() => {
  // Driver errors can contain connection details; keep the CLI diagnostic fixed.
  console.error('Database check failed. Verify the private server .env, dedicated draw_off database, role, password and PostgreSQL service.')
  process.exitCode = 1
})
