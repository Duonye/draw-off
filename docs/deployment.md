# Deployment preparation

Status — December 14, 2026: user-reported initial deployment now has a running
Node backend, migrated PostgreSQL schema, staged frontend and Caddy HTTPS proxy.
The selected VPS remains Toronto Ubuntu 24.04 LTS, 1 vCPU / 2 GB / 50 GB SSD at
US$14.40/month before tax including weekly backups. This does not establish
capacity or a tested provider-snapshot restore. The logical database restore
drill has separate bounded evidence below. See [current status](project-context.md).

**Current checkpoint:** follow [project context](project-context.md), the single
current task record, and [verification](verification.md) for dated evidence.
User-reported checks include selected PC/phone gameplay/history, missing/invalid
API credentials, history survival after a backend restart, firewall policy,
external private-port rejection and a three-player voting/scoring scenario.
The agent separately verified forced WebSocket/polling HTTPS connectivity using
temporary clients without room/game events. This is not full release certification.
Do not restart with active games; live state remains volatile. The one-time logical database backup/restore drill is recorded below; whole-VPS
restoration, external availability monitoring and capacity remain distinct
operational checks. Scheduled backup/retention now has the bounded evidence below.
Node 22.24.0/npm 10.9.9, PostgreSQL 19.0 and Caddy 2.11.9 are installed. The clean
VPS source checkout was 75e2161; later local commits update documentation only.

Verified by user reports: root SSH rejection, administrator access, localhost-only
PostgreSQL, dedicated draw_off TCP login, production build and preflight, applied
migrations and table ownership. The systemd draw-off service is enabled/active.
Private server.env is root-owned 600; service EnvironmentFile injection avoids
copying secrets into the checkout. The Linux service account is non-login and
separate from its database role. Persist archives under /var/lib/draw-off/archives;
keep private runtime configuration in /etc/draw-off, source in /srv/draw-off and
only built frontend files in /var/www/draw-off. The latter is root-owned/caddy-
readable; Caddy cannot serve the source/private configuration through that root.

Caddy proxies /socket.io and descendants, /api and descendants, and /health to
127.0.0.1:3001 without prefix stripping. Other requests use file_server on the
frontend directory; hash-based application navigation needs no path rewrite.
Caddy configuration validated and the user formatted/reloaded it after allowing
TCP 80/443. Do not open backend 3001 or PostgreSQL 5432. Selected two-player gameplay/history checks now have user-reported evidence.
Firewall/off-server port rejection, selected three-player voting and one logical
database restore now have user-reported evidence. Forced HTTPS transports have
agent protocol evidence. Metrics graphs and a disk-rule email test passed by
user report; this is not external outage detection. This records user output,
not a remote audit, and contains no private credentials, keys or live server IP.

## Backup automation maintenance

The user verified automatic server backup/retention and PC sign-in/four-hour
retrieval on December 14. This is observed execution, not a future reliability
guarantee. Source helpers live under `scripts/`:

- `Receive-DrawOffBackups.ps1`: encrypted SFTP retrieval and checksum verification.
- `Preview-DrawOffBackupRetention.ps1`: checksum-verified retention plan.
- `Invoke-DrawOffBackupRetention.ps1`: preview by default; `-Apply` prunes pairs.
- `Invoke-DrawOffBackupJob.ps1`: retrieval, freshness, then retention with persistent
  status and best-effort Windows notification. `-TestFailure` and
  `-TestStaleBackup` use separate test status files and do not retrieve/prune.
- `draw-off-backup-retention.py`: Linux root CLI, preview by default, `--apply`
  for deletion; installed as `/usr/local/sbin/draw-off-backup-retention`.

The server service appends retention through ExecStartPost after successful
backup creation. Its helper and the creation script share
`/run/lock/draw-off-backup.lock`. The PC scripts coordinate on `.retrieval.lock`.
Both keep the latest verified pair for each of the seven newest available UTC
days; initial/unpaired archives remain untouched. This is not seven consecutive
days if creation is interrupted. Checksum validation does not replace decryption
and restoration drills or authenticate against a compromised backup server.

PC scripts are installed outside source under the current user's
`%LOCALAPPDATA%\DrawOff\Automation`; encrypted copies are in sibling
`PrivateBackups`. The limited, interactive scheduled task requires that user
to be signed in. Inspect task history and `retrieval-status.json` without manually
starting the task when establishing automatic execution. The last stored success
describes its execution time, not present freshness. A backup age over 26 hours
or a future timestamp fails freshness and skips pruning. No task execution means
no notification; this mechanism cannot detect its own complete absence.

Run the PowerShell `*.test.ps1` scripts explicitly in Windows PowerShell 5.1 and
the Python tests with `py -3 -B scripts/test_server_backup_retention.py` on Windows
or the appropriate Python 3 interpreter elsewhere. Fixtures do not require real
keys, database contents or network access. The integration fixture creates a
temporary script; obey local execution policy rather than bypassing it.

## Runtime requirements

- Serve the built frontend from `apps/web/dist` over HTTPS.
- Run one continuously available Node backend with WebSocket and HTTP support.
  Room membership, timers and disconnect grace periods live in that process.
  Multiple independent instances or automatic scale-to-zero are unsuitable for
  the current live-room architecture. A restart interrupts active games.
- Provide PostgreSQL reachable privately by the backend and a persistent private
  filesystem directory for `ARCHIVE_SPOOL_DIR`. Preserve both across releases.
- Keep the spool outside the static site's document root. Never publish server
  environment files, spool contents or database connection details.

These requirements describe the current implementation, not a verified hosting
provider configuration. Backups and retention need an operational policy before
relying on hosted history as a permanent record.

## Configuration and release order

1. Configure backend `DATABASE_URL`, `ARCHIVE_SPOOL_DIR`, `PORT` and `CLIENT_URL`.
   `CLIENT_URL` must match the frontend HTTPS origin exactly. Supply secrets
   through the host's private environment facility.
2. Set frontend `VITE_SERVER_URL` to the backend HTTPS origin **before building**.
   This public value is compiled into the frontend; never put secrets in Vite
   variables. HTTPS avoids mixed-content failures and supports clipboard access.
   `apps/web/.env.example` documents the local default; production must supply
   its actual backend origin through the build environment.
3. Run `npm ci`, `npm run build`, `npm run lint --workspace=web` and `npm test`
   from the repository root. Retain generated Prisma output and workspace links
   in the backend runtime artifact.
4. Apply migrations explicitly with
   `npm run db:migrate --workspace=apps/server` against the intended database.
   Application startup does not apply migrations.
5. Start the backend with `npm run start --workspace=apps/server` and serve the
   frontend build. Configure the proxy to preserve Socket.IO WebSocket upgrades
   and HTTP polling requests, and route history API requests to the backend.

## Compiled-runtime smoke check

Before release, supply the intended settings in the shell or release environment
and run `npm run deployment:check`. This read-only command checks `NODE_ENV`,
`CLIENT_URL`, `VITE_SERVER_URL`, `PORT`, `DATABASE_URL` and `ARCHIVE_SPOOL_DIR`.
It requires production mode, HTTPS origins, a valid port, a PostgreSQL database
target and an explicit absolute spool directory. Errors name settings without
echoing their values. It does not load `.env` files, so it will not silently use
the developer's private local database configuration. Never paste secrets into
chat or commit them to run this check.

This validates syntax only: the host must still demonstrate private persistent
storage, database connectivity, correct frontend build-time URL embedding,
HTTPS and backups. It does not change normal local-development defaults or prove
that a given filesystem path is mounted persistently. The directory path must
be valid on the actual hosting OS. Six focused tests, including command exit
codes and redacted diagnostics, passed locally on December 5, 2026. CI runs
these tests without production secrets; the actual preflight runs in the release
environment, not against fake CI settings.

Run `npm run smoke:production` from the root. It builds all workspaces, then
starts the compiled backend on an OS-assigned port from an isolated temporary
working directory. Database archiving is explicitly disabled and the private
server environment file is not loaded. It does not stop existing development
servers or modify their rooms.

The check exercises health, a WebSocket host, an HTTP-polling guest, immediate
connection status, disconnect broadcasts, same-player reconnection without
duplication, and intentional departure. It closes its clients/process and removes
its own temporary directory. Child output and credentials are not forwarded.
The CI workflow runs the smoke script after its existing build.

The full build and compiled-runtime smoke check passed locally on December 4,
2026. This is a local protocol check, not a browser, PostgreSQL, TLS, reverse-proxy
or hosted deployment test. That December 4 check did not run on GitHub; subsequent hosted CI evidence is
recorded in verification.md.

## Hosted acceptance checks

Before public release, verify `/health`, creation/join from two devices, private
prompts, disconnect/reconnect without duplication, a full game and private saved
history. Test valid and invalid history access, refresh, HTTPS clipboard copying
and the manual fallback. Health is a process check, not proof of database or
archive delivery health.

Use disposable data to verify database outage recovery and pending spool replay
after backend replacement on the selected persistent volume. Confirm private
files cannot be fetched by HTTP. Verify backups can be restored separately.
Observe connection failures and generic archive warnings without logging access
tokens, database URLs, game contents or private links.

A backend deployment interrupts live rooms. Until live-room recovery exists,
schedule releases when games are inactive and make that operating limitation
clear. The user selected and provisioned the server; application publication and
deployment continuation still need authorization. Future cost changes are
separate decisions. This runbook does not itself perform remote operations.

## Source recovery baseline

The December 7 user approval covers reviewed documentation and a local initial
source commit. It does not authorize pushing, publication, remote backups or
continuing deployment. A later December 9 approval authorized the private GitHub
source backup; it did not authorize public publication or deployment continuation.
A commit is evidence only after `git log -1` shows it.

Include intended source/tests, workspace manifests and the root lockfile, Prisma
schema/migrations/tooling, reviewed documentation, credential-free environment
examples, scripts and CI configuration. Review staged content for secrets before
committing. Keep private `.env` files, keys, runtime spool/history, database dumps,
dependencies, generated clients, build output, logs and private operational
records out. `.gitignore` is a safeguard, not proof files contain no secrets.

The initial inspection found no commits but did find repository-shaped unreferenced
Git trees. Preserve them; do not run pruning/cleanup as part of establishing the
baseline. They are not an independent backup, and their full contents have not
been approved for publication merely because selected current files are committed.

### Source-restoration check

After a successful reviewed commit, clone the local repository into an isolated
temporary directory with `git clone --no-local`. This transfers committed reachable
history instead of hardlinking the original object store. Verify the checkout's
HEAD, tracked-file paths and content hashes against the committed source; verify
that secrets/generated outputs are absent and Git status is clean. Do not load
private environment files, run migrations or connect to a live service in that
check. Preserve a result outside the source checkout and record its limitations.

This establishes local source restoration only. It does not reinstall dependencies,
prove a build in a fresh environment, restore PostgreSQL, recover a lost disk or
reconstruct a working VPS. A later dependency/build check may download packages
and execute install scripts; explain and authorize those impacts first.

Subsequent sections record the independent private source retrieval and one-time
logical database restore drill. Recurring backup/off-server retention now has
the December 14 evidence above. Remaining milestones include private configuration and pending spool coverage,
and a fresh-machine/service recovery exercise. Choose recovery point/time and
retention targets explicitly. A weekly VPS snapshot is not source backup evidence or proof that the
database can be restored. Never copy production data or secrets into source Git.

### Private remote source copy — December 9, 2026

`origin` is https://github.com/Duonye/draw-off.git; the repository is private and
main tracks origin/main. The two reviewed commits were pushed, and an isolated
clone from GitHub verified the 113 source files and their content hashes. This
is now independent of the development disk, but is not a backup of PostgreSQL,
private environment settings or the VPS. The subsequent documentation commit
records this result and is pushed too. Public visibility is a separate decision.

For future approved releases, review `git status`, commit focused verified changes,
then use a normal `git push`. Check `git ls-remote origin refs/heads/main` against
`git rev-parse HEAD` and check CI for that exact commit. Do not force-push or upload
private files as a backup shortcut. Repeat isolated retrieval/restoration as
needed; do not call an untested database snapshot a verified service backup.

## Logical database backup and restore drill — December 9, 2026

The user reported a protected custom-format archive of the dedicated draw_off
PostgreSQL 19 database. The backup directory is /var/backups/draw-off, root-owned
with drawadmin group read/traverse only; dump files are root:drawadmin 640.
Creation uses a new .partial file, checks command success and archive index,
then renames it to the final name without overwriting an existing backup. Never
write the dump or private runtime configuration into the source checkout/web root.

The disposable target draw_off_restore_check was created from template0 with
postgres ownership; CONNECT was revoked from PUBLIC before restoring. A root shell
opened the protected dump and supplied it on standard input to pg_restore running
as postgres. Options were --exit-on-error --single-transaction --no-owner
--no-privileges --dbname=draw_off_restore_check. The live database was not a restore
target. Those options intentionally do not demonstrate application ownership or
restoration of production grants. Always review the exact target before a restore;
never use a reset/clean operation against the live database for a drill.

Read-only comparison of Game, GameRound, GameAccess and _prisma_migrations showed
matching counts and ordered content fingerprints with timezone UTC. Counts were
2 / 12 / 4 / 2 respectively. This validates that snapshot's restored data/schema
on the existing PostgreSQL server, not recovery of an entire missing machine.
If live writes occur after a dump, equality against the later live database is
not required; investigate snapshot timing rather than overwriting production.

The dump was symmetrically encrypted with GnuPG AES256, using a separate private
passphrase entered interactively and symmetric caching disabled. An encrypted
copy was transferred with strict SSH host verification to a PC backup directory
outside source; SHA-256 matched the VPS encrypted file. A subsequent passphrase-
based decryption streamed into SHA-256 and matched the already-restored plaintext
archive. No additional plaintext file was created. Record private copy locations,
checksums and passphrase-recovery arrangements outside publishable source. Never
put the passphrase in CLI arguments, logs, Git or the same backup folder.

After successful verification, only the disposable database was dropped. The user
verified that live draw_off remained and retained both protected backup files.
This drill was manual and one-time: it does not create backup automation, retention,
alerts or a measured recovery guarantee. The dump excludes global roles, private
server.env, infrastructure setup and uncommitted spool records. Future full recovery
needs source/runtime installation, reviewed roles/permissions, secret regeneration
or recovery, database restore and application/history acceptance. Active games are
not recoverable. A weekly provider snapshot is a separate, untested restore path.
