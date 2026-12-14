# Draw Off!

A real-time drawing, guessing and creativity-voting game for 2–8 players.
Five normal rounds use 90-second drawing, 45-second guessing and 45-second voting
windows. Approved sudden-death rules resolve tied leaders.

## Local development

Use Node 22.22.0 or a compatible Node 22 release and npm 10. From this directory:

```powershell
npm ci
npm run build
```

Run these in separate terminals:

```powershell
npm run dev:server
```

```powershell
npm run dev:web
```

Open http://localhost:5173. The server uses http://localhost:3001 by default.
Build shared contracts again after editing `packages/shared`.

## Checks

```powershell
npm run build
npm run lint --workspace=web
npm test
npm run smoke:production
npm run test:deployment
```

The build generates Prisma's client before compiling the server. Root tests build
the shared package first. The GitHub Actions workflow runs the same checks after
`npm ci`; see [verification evidence](docs/verification.md) for hosted run results
and their limits. The source repository is public. Source visibility alone does not establish a verified hosted release.
The production smoke command builds and starts an isolated compiled backend,
checks health and both Socket.IO transports, and verifies reconnect/leave behavior.
It does not use the private database or verify browser/hosted behavior.
Before release, `npm run deployment:check` validates the intended settings already
supplied in the environment without printing values or contacting services.
See [deployment preparation](docs/deployment.md) for requirements and limits.

## PostgreSQL setup

Live rooms still use memory. With the private server `DATABASE_URL` configured,
finished games stage to a private local disk spool before asynchronous PostgreSQL
delivery. Pending records replay after server restart. Hosting must preserve the
spool directory (`ARCHIVE_SPOOL_DIR`, default `apps/server/.archive-spool/`). Each participant can copy a private
history link or view saved rounds from the current tab. Anyone with a forwarded
link can view it, so keep links private. Recovery of live rooms after a server
restart is not implemented. See [persistence setup](docs/persistence.md).

## Project status

[Product rules](docs/product-rules.md) is the authoritative editable specification.
[Project specification](docs/project-specification.md) connects intent, architecture,
requirements, roadmap and release boundaries without duplicating gameplay authority.
[Verification](docs/verification.md) distinguishes prior evidence from current
checks. A VPS is provisioned according to reports from Daniel; the app is not yet a
verified production release. Daniel reported a successful VPS build, applied
Prisma migrations, enabled/active backend, and Caddy HTTPS health response from
the VPS. Subsequent manually reported PC/phone checks cover lobby/reconnect, five
rounds, a 15–13 sudden-death win and private history/link refresh. Missing/invalid-token API rejection and saved-history survival across one backend
restart were also reported successful on both devices. Selected port-exposure and three-player voting checks also passed by user report;
both forced HTTPS transports were checked separately. A one-time logical database
restore and encrypted off-server copy/decryption check passed by user report.
Metrics graphs, a disk alert and controlled email delivery have user-reported
evidence. A newer public-key-encrypted database backup was retrieved and decrypted
on the PC using restricted access. Daily/seven-copy policy is approved, but
server/PC schedules, automatic server retention, PC sign-in/four-hour execution,
freshness checks, a controlled visible failure notification and USB private-key
recovery have user-reported evidence. Full VPS recovery, capacity and broader
acceptance remain pending; active games still do not survive restart.

See [project context](docs/project-context.md) and the feature documents under
`docs/` for approved rules, verification evidence and remaining limitations.
