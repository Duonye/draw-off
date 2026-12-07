import { isAbsolute, win32 } from 'node:path'
import { pathToFileURL } from 'node:url'

function httpsOrigin(value) {
  try {
    const url = new URL(value)
    return url.protocol === 'https:' && !url.username && !url.password
      && url.pathname === '/' && !url.search && !url.hash
  } catch { return false }
}

// Return fixed messages only: malformed URLs can contain credentials.
export function deploymentIssues(env) {
  const issues = []
  if (env.NODE_ENV !== 'production') issues.push('NODE_ENV must be production.')
  for (const key of ['CLIENT_URL', 'VITE_SERVER_URL']) {
    if (!httpsOrigin(env[key])) issues.push(`${key} must be an HTTPS origin without credentials, a path, query or fragment.`)
  }
  if (!/^\d+$/.test(env.PORT ?? '') || Number(env.PORT) < 1 || Number(env.PORT) > 65535) {
    issues.push('PORT must be an integer from 1 through 65535.')
  }
  try {
    const url = new URL(env.DATABASE_URL)
    if (!['postgres:', 'postgresql:'].includes(url.protocol) || !url.hostname || url.pathname.length < 2
        || url.hash) throw new Error('Invalid database URL')
  } catch { issues.push('DATABASE_URL must identify a PostgreSQL host and database.') }
  if (!env.ARCHIVE_SPOOL_DIR || !(isAbsolute(env.ARCHIVE_SPOOL_DIR) || win32.isAbsolute(env.ARCHIVE_SPOOL_DIR))) {
    issues.push('ARCHIVE_SPOOL_DIR must explicitly name an absolute private persistent-storage directory.')
  }
  return issues
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const issues = deploymentIssues(process.env)
  if (issues.length) {
    for (const issue of issues) console.error(issue)
    process.exitCode = 1
  } else console.log('Deployment configuration syntax passed. Values were not displayed.')
  console.log('This read-only check does not load .env files or contact services. It does not verify database access,')
  console.log('DNS/TLS, build-time URL embedding, storage permissions/persistence, backups or hosting behavior.')
}
