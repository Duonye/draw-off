# Deployment preparation

Status — December 9, 2026: VPS provisioning and initial OS/security setup were
reported by the user; see [current status](project-context.md). The DigitalOcean
server is in Toronto, Ubuntu 24.04 LTS, 1 vCPU / 2 GB / 50 GB SSD, at a reviewed
US$14.40/month before tax including weekly backups. This does not establish
capacity or a working backup. The user has since verified PostgreSQL installation
and dedicated-role TCP login; application schema migrations, deployment, HTTPS
and hosted gameplay remain unverified.

**Current stopping point: Step 32 — select the production domain/subdomain before
final origin configuration.** The user reported fresh administrator SSH/firewall
checks, validated/reloaded PermitRootLogin no and a successful negative root-login
test. Node 22.24.0/npm 10.9.9 and PostgreSQL 19.0 are installed. PostgreSQL listens
on localhost; dedicated draw_off TCP login succeeds. No application migration or
persistence test has run on the VPS.

The Linux draw-off service account has a nologin shell and no extra groups.
Verified directory ownership/modes: /var/lib/draw-off/archives draw-off:draw-off 750;
/etc/draw-off root:draw-off 750; /srv/draw-off drawadmin:draw-off 2750. Final runtime
configuration, service/proxy, domain and HTTPS remain to be set up. These are
user-reported results, not a remote audit. This runbook contains no live server IP,
SSH fingerprint, credentials or private keys. Keep database port 5432 private.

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

Next recovery milestones require separate scope: an independent private source
backup with verified retrieval, database-native backups with a disposable restore,
and a service recovery exercise. Choose recovery point/time and retention targets
explicitly. A weekly VPS snapshot is not source backup evidence or proof that the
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
