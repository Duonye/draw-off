# Local PostgreSQL persistence

Current-reference note — December 7, 2026: this feature document preserves its
historical scope and dated verification. Earlier "current", "next", "pending" or
"outside scope" statements are not the overall project status. Use
[product rules](product-rules.md), [current status](project-context.md) and
[verification](verification.md) for reconciled behavior and evidence limits.

The user selected a local PostgreSQL database. PostgreSQL 19 is installed as the
running `postgresql-x64-19` Windows service and accepts connections on localhost
port 5432. After the user configured a dedicated role/database and private
connection file, authentication succeeded and the initial migration was applied.
Docker is not required for this setup.

## Initial scope

The initial Prisma schema archives finished games and their scored rounds. A game
has a UUID independent of its reusable room code, finish time and final outcome.
Each round has a composite game/round key and a JSON scoring snapshot. The planned
archive includes revealed drawings and results, not private session tokens.

This does not replace in-memory live rooms, reconnect credentials, timers or game
state. Finished-room broadcasts now queue the frozen archive for PostgreSQL.
Live-room restart recovery, backups, retention and public history sharing remain
separate work. Private history access is described below.

## Configure a dedicated database

Use pgAdmin locally with the administrator password you selected during installation:

1. Create a Login/Group Role named `draw_off`, enable login, and set a local password.
   Leave superuser, create-role and create-database privileges off.
2. Create a database named `draw_off` owned by that role.
3. Copy `apps/server/.env.example` to `apps/server/.env` and replace its placeholder
   password. Percent-encode URL-special password characters. Keep this file private;
   do not paste its contents into chat or commit it.

The example targets `127.0.0.1:5432/draw_off`. Use a dedicated role/database rather
than your PostgreSQL administrator or another application's database.

From the repository root:

```powershell
npm run db:generate --workspace=apps/server
npm run db:validate --workspace=apps/server
```

These commands generate code and validate the schema without applying changes.
The initial SQL migration is included as a repository file and has been applied
to this configured local database. For a new installation, check the connection:

```powershell
npm run db:check --workspace=apps/server
```

This read-only check suppresses driver errors that could contain connection
details. It requires a connection targeting the dedicated `draw_off` database.
After a successful check:

```powershell
npm run db:migrate --workspace=apps/server
```

This explicitly applies committed migrations; application startup does not migrate
automatically. `migrate deploy` avoids granting the application role permission to
create Prisma shadow databases. Do not use reset commands on a database containing
data you want to retain.

## Archive behavior and verification

Rooms receive an internal UUID at creation, independent of their reusable public
code. When a game finishes, its outcome and scored-round ledger are copied into
a stable archive. Getters return copies; later departures and caller mutations
cannot alter the stored snapshot. The internal archive ID and session credentials
are not added to public room payloads.

`gameArchive.ts` writes the game and nested rounds through one Prisma upsert. The
first saved UUID wins: retries do not overwrite completed results or duplicate
rounds. Before completion acknowledgements and broadcasts, `archiveWriter.ts`
stages the frozen archive in a local disk spool. PostgreSQL delivery runs
asynchronously and retries every five seconds. Missing `DATABASE_URL` disables
archiving and leaves the original in-memory development mode usable.

### Durable pending archives — December 4, 2026

The previous 100-game in-memory queue has been replaced with disk-backed pending
records. The default directory is `apps/server/.archive-spool/`; optionally set
`ARCHIVE_SPOOL_DIR` to a private, writable persistent directory. Production hosting
must retain this directory across process/container replacement. An ephemeral
container filesystem does not provide that guarantee.

Each archive is written to a unique temporary file, flushed, then renamed into
place before completion is acknowledged. Startup recovers complete temporary
files and replays pending records without waiting for another game to finish.
Records are removed only after the PostgreSQL upsert commits. Replaying after a
commit but before file removal preserves the first saved result. Delivery reads
batches of 100 filenames; 100 pending games is no longer a rejection limit.
Checksums detect damaged files, which are retained with an `.invalid` suffix for
manual recovery rather than silently discarded.

An unwritable spool prevents configured archive startup. If storage fails later,
the server warns players that history has not been secured on disk and retries
from memory while it remains running. Repair storage before stopping that
process. Completed disk staging protects against a process crash, not disk loss,
all power-loss/filesystem behavior, or concurrent writers sharing one directory.
Live rooms, active timers and reconnect credentials still do not survive restart.
Synchronous staging adds filesystem latency when a game finishes; database work
remains asynchronous, so a history view can still precede its database commit.

Spool records contain private finished-game drawings, results and access-token
hashes, without raw session/history credentials. Keep the directory private:
Git and Docker contexts exclude it, and Vite denies its default path. A custom
directory must remain outside web-served paths or receive equivalent deny rules.
Files request mode 0600 and directories 0700 where supported; Windows permissions
inherit local access-control settings. Records are not encrypted at rest. Backups,
retention and live-room restart recovery remain separate work.

Verification passed: 118 regression tests and two real PostgreSQL integration
tests, plus build and frontend lint. Coverage includes forced process termination
after disk staging followed by a second process recovering the record, startup
replay into PostgreSQL, immutable retries, more than 100 queued games, temporary
storage failure, corrupt-file quarantine and orphan-file recovery. Real Vite HTTP
requests for direct/raw/import access to a synthetic spool file returned 403.
Database integration tests roll back their records. This does not claim a new
browser gameplay run, power-loss test or hosted deployment verification.

On December 3, 2026, builds and frontend lint passed along with 106 regression
tests and one real PostgreSQL integration test. The integration test writes and
reads a synthetic game within a transaction, retries the save, verifies unchanged
round data and rolls back. It confirms no test game remains afterward. The room
test verifies final snapshot isolation and omission of session tokens. Queue
failure/retry and a complete browser-game-to-database flow remain unverified.

## Private participant history

Daniel approved individual private access links for players in each game.
At game start, every participant receives a separate random 256-bit token through
their authenticated private round state. Tokens stay stable across rounds and
reconnections. Only SHA-256 hashes are saved in the new `GameAccess` table with
the final archive. Departed participants retain access using their earlier link.
Session tokens are not used as history credentials, and raw history tokens are
not included in public room broadcasts or database records.

The frontend keeps access in tab session storage with an in-memory fallback.
Gameplay/results screens offer Copy private history link and View saved game;
the home screen lists history access retained in the current tab. A copied link
places its token in the URL fragment, which is not sent as part of an HTTP request.
After opening, the application stores access locally and removes the token from
the visible address. API requests carry it in the Authorization header.

`GET /api/history/:gameId` returns metadata and available round numbers.
`GET /api/history/:gameId/rounds/:number` returns one scored round. Both authorize
the token hash before returning data. Responses disable caching, restrict browser
origins and use a bounded request budget. Invalid or missing credentials do not
reveal whether a game exists. Driver diagnostics are not returned to clients.
One round is loaded at a time to avoid returning every drawing in one response.

These are bearer links: anyone receiving a forwarded link can view the game.
There are no accounts, identity checks beyond possession, expiry, revocation UI
or public discovery. Copy a private link before closing a tab if access must be
retained elsewhere. Games archived before access tokens were introduced have no
participant access rows and are not retroactively exposed.

### Additional verification

Private history verification completed on December 4, 2026.

The additive GameAccess migration was applied to the dedicated local database.
All **109 regression tests and two PostgreSQL integration tests** passed. Queue
tests now cover retry after failure, pending/completed deduplication, disabled
configuration and the former 100-game limit (subsequently removed). HTTP tests cover bearer requirements, CORS,
methods, cache headers and unavailable configuration. Database checks cover wrong
tokens, credential-free responses, an actual five-round engine run and departed
participant access. Database test transactions roll back their records.

An isolated two-player browser game completed five blank rounds, tied, then ended
by contender departure. The guest left and opened its archived game from home;
round-one/round-five retrieval, refresh, copying a private link and opening it in
a separate tab passed. A tab with only the public game UUID showed no results.
The live room was closed, the isolated server was restarted with normal timing,
and the saved history still loaded. No application console errors were captured.
Only the verification server used an external accelerated clock; configured
90/45/45-second durations were not changed or duration-tested by this scenario.
The test archive, room, tabs, servers and clock helper were cleaned up.

The initial browser scenario used missing artwork/zero scores. Mobile layout,
blocked storage and database outages in-browser remain separate checks. The
browser helper needed a reset after a startup WebAssembly failure.

### Archived image verification — December 4, 2026

A separate isolated two-player browser game submitted a real diagonal pencil
stroke in round one. The drawing was checkpointed, manually submitted, locked
and displayed in round results. Five rounds completed, and a contender departure
resolved the tie. Private history loaded the first-round drawing afterward.

The archived image data URL matched the accepted round-result PNG byte for byte,
including after history refresh and round reselection. The browser reported a
fully decoded 800×600 image; visual inspection confirmed the original stroke.
An independent PostgreSQL read matched the same SHA-256 digest and passed the
server's PNG validator. The record contained five rounds and two private access
rows. No application console errors were captured.

No application code changed in this pass, and the preceding automated suite was
not rerun. The disposable archive, room, tabs, servers and external clock helper
were cleaned up. Only the test server's clock was accelerated. One round-phase
wait timed out under that helper; refresh restored review. This run verifies image
preservation/rendering, not real-time countdown accuracy or scheduler behavior.

### Mobile-width verification — December 4, 2026

At a measured 390-pixel browser width, private history rendered a maximum-length
20-character unbroken display name without horizontal page overflow. Round
selection loaded the second-round PNG: its decoded size was 800×600 and displayed
size about 293×220, entirely within the viewport. Leave confirmation fit the
screen, initially focused Stay in room, cancelled without losing membership, and
left successfully after explicit confirmation. No application console errors
were captured.

The first history load reported unavailable results. A subsequent database read
found five rounds and two access records, and Refresh saved results then loaded
the history. This is consistent with the asynchronous archive-save window, but
the original request status/timing was not captured; its exact cause is not
confirmed. No application change was made for this observation.

Attempts to set 320 pixels did not produce a measured 320-pixel page in this
browser session, so that width is not recorded as tested. These are desktop
browser viewport checks, not physical-phone or touch-input verification. The
first drawing attempt missed the accelerated test deadline; a round-two canvas
submission supplied the archived image used for layout measurements. Project
timings were unchanged. The viewport override was reset and the disposable
archive, room, tabs, servers and clock helper were cleaned up. No automated suite
was rerun for this documentation-only verification pass.

### Physical phone report and manual copying

The user confirmed the physical-phone checks passed after pausing the PC's VPN;
the PC and phone could play together. Automatic clipboard copying failed on the
plain HTTP LAN address. These are manually reported device results, distinct from
the agent's browser viewport checks.

`GameHistoryActions.tsx` now offers a read-only, selectable private-link field
when the browser is not a secure context, the Clipboard API is absent, or a copy
request is rejected. It explains press-and-hold/manual Copy and the bearer-link
privacy implications. The link is revealed only after the copy action requires
the fallback; successful automatic copying hides it again. No token is logged.
The frontend build and lint passed. The user subsequently confirmed that the
manual-copy fallback works on the physical phone. This closes the current phone
checklist; it does not establish coverage across all devices or browser versions.

### Isolated database-outage verification

A temporary localhost TCP proxy interrupted only the verification server's
database connection. The installed PostgreSQL service and user dev servers were
not stopped or reconfigured. With the proxy blocked, the isolated game completed
five blank rounds and a contender departure. The health endpoint remained OK,
the history page displayed an unavailable message, and an independent database
query confirmed the final archive was not yet present.

Restoring the proxy let the existing writer retry and save the game without
restarting the game server. Refresh saved results then loaded the five-round
history. The database held five rounds and two participant access rows. This
verified recovery while the process remained alive. The later disk-spool work
above separately verifies recovery after process termination.

### Simulated browser-storage denial

A temporary Vite verification configuration injected a throwing `sessionStorage`
getter before the app loaded. It applied only to the isolated frontend, not the
user's LAN test site or source configuration. Both test browsers showed the
unavailable-storage warning, created/joined the same room and showed Connected.
A brief interruption of the test transport was followed by successful automatic
reconnection with two members and no duplication. Starting the game still
delivered private prompts and showed the drawing-storage warning.

Intentional departure returned home despite failed storage removal/draft cleanup.
The cleanup warning appeared, and a subsequent refresh remained home. No
application console errors were captured for these storage scenarios. This tests
an injected getter failure, not every browser privacy mode, quota condition or
history-link-only storage flow. Quota/malformed-store cases retain their existing
unit coverage.

No application code changed in these verification passes. The temporary proxy,
fault switches, Vite configuration, accelerated clock, test archive, rooms, tabs
and processes were cleaned up. No real-time duration claim or new automated-suite
result is made for the accelerated browser runs.

Run the explicitly database-dependent test from the root:

```powershell
npm run db:test --workspace=apps/server
```

Compatibility overrides update WebSocket and Prisma-tooling transitive packages
to patched versions. The most recent install reported no high/critical advisories
and nine moderate findings; this is not a comprehensive security audit.

## Versions and references

Prisma CLI/client/PostgreSQL adapter are aligned at 7.10.1. The ESM client is
generated under `apps/server/src/generated/prisma` and excluded from Git. Local
environment loading belongs to server-side tooling; frontend variables must never
contain database credentials.

The configuration follows the official [Prisma config reference](https://www.prisma.io/docs/orm/v7/reference/prisma-config-reference)
and [client generator reference](https://www.prisma.io/docs/orm/v7/prisma-schema/overview/generators).
