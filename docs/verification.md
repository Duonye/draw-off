# Verification and traceability

Reconciled December 7, 2026. This file indexes evidence rather than claiming a
new test run. [Product rules](product-rules.md) govern current requirements;
[project context](project-context.md) records current work. Requirement IDs from
the reconstructed Word/PDF remain proposed and are not retroactively adopted.

## Selected requirements

| Requirement / recorded approval source | Implementation | Recorded evidence | Limit / next check |
| --- | --- | --- | --- |
| 2–8 players, 90/45/45 seconds; prompt policy | Shared GAME_CONFIG, server rooms/prompts | Room tests; manually reported countdowns | No production timing/load result |
| Same-player reconnection within 60 seconds; network-reliability.md | rooms.ts; web App.tsx/session store | Room/transport tests; selected browser/phone reports | Process restart is not a reconnectable outage |
| Votes lock before review; host-review-scope.md | finalizeGuessingIfDue/startVoting/finalizeVotingIfDue/openReview | rooms.test.ts review phase/privacy cases; manually reported voting/review scenarios | Reconstructed snapshots have the opposite order; do not follow it |
| Locked host decisions and immutable scoring; round-scoring-scope.md | rooms.ts; scoring.ts | Scoring/room tests; November 30 real-time three-player round | Not exhaustive browser coverage of every round/roster |
| Repeated ties and two-player guessing-only exception; sudden-death.md | settleGameOutcome/nextRound; scoring.ts | Room tests; November 30 accelerated two-/three-player endings | No production capacity or real-time duration claim |
| Completed-history durability and private access; persistence.md | Prisma schema; archiveSpool/archiveWriter/gameArchive/history | December 4 local regression and real PostgreSQL integration results | Not active-room recovery, disk-loss recovery or tested disaster restoration |
| Secret-free production preflight; deployment.md | scripts/check-deployment.mjs | Six preflight tests recorded December 5 | Syntax only; no connectivity/persistence verification |

## Recorded execution, not a combined fresh total

- November 30: one real-time three-player browser round checked scoring, review
  attribution, shared ranks and round-two restoration. Separate accelerated-clock
  scenarios checked repeated sudden death, a two-player win, contender forfeit and
  no-winner ending. See round-advancement.md and sudden-death.md for limits.
- December 4: 118 regression tests (98 server + 20 web), two PostgreSQL integration
  tests, build and frontend lint recorded passed. Includes forced process
  termination with replay in a second process, temporary disk failures, more than
  100 pending archives, quarantine/recovery and Vite private-spool denial.
- Database tests use the dedicated local database and transactional writes that
  roll back. The crash worker uses a fake database; do not conflate the two.
- December 4: compiled-runtime smoke check recorded passed after build. It starts
  an isolated backend with database disabled and tests health, WebSocket/polling,
  disconnect, identity-preserving reconnect and leave. It is not a browser test.
- December 5: six deployment-preflight tests passed, including CLI exit codes and
  diagnostics that omit values. Tests do not establish actual hosting settings.
- Additional dated history/image, storage-fault and database-outage browser
  scenarios are recorded in persistence.md. Physical-phone and manual-copy results
  are reports from Daniel, not agent-observed device tests. They do not cover all devices.

At the December 7 reconciliation, .github/workflows/checks.yml had no verified
hosted execution. Later hosted run evidence is recorded below. No evidence for other projects' CI execution is imported from an inventory
or spreadsheet. Production gameplay, HTTPS, representative load, backup restoration
and end-to-end disaster recovery remain unverified. Learning quizzes assess user
understanding separately from program correctness.

## Rerun impact and next verification

- `npm run build`: generates Prisma client and shared/server/frontend output.
- `npm run lint --workspace=web`: static checks; no browser evidence.
- `npm test`: builds shared/generated dependencies, uses simulated clocks and
  temporary files/processes, and starts isolated HTTP/Socket.IO/Vite services.
- `npm run test:deployment`: local configuration tests and isolated CLI processes.
- `npm run smoke:production`: rebuilds and starts the isolated compiled backend.
- `npm run db:test --workspace=apps/server`: connects to the configured local
  database and writes inside rolled-back transactions. Use only the intended
  disposable/dedicated database; rollback is not absence of database activity.

Rerun approved checks after source restoration or meaningful changes, then record
date, environment, exact commands, result and exclusions. Do not run against the
production service just to reproduce a historical count. Hosted acceptance and
restoration require separate evidence; see deployment.md.

## Source-restoration evidence — December 7, 2026

Initial local commit: `9dadb46078cad0f6f1b4cce75caecd5a65fcb730` (113 files).
A non-hardlinked isolated local clone matched the commit ID, all 113 working-file
Git blob hashes and clean status. Private server `.env`, dependencies, generated
Prisma output and runtime spool files were absent. Six dependency-free deployment
preflight tests passed from that restored checkout. No installation, database
access, application build or full regression/browser execution occurred.

The initial sandbox clone failed; the retry succeeded outside it. Cleanup needed
native Windows removal for read-only Git pack files and then completed. The
verification checkout is not retained as a purported independent backup. This
checks local committed-source restoration, not lost-disk, database or VPS recovery.
The subsequent documentation-only commit records this result; it must not be
misrepresented as another full application validation run. Existing application
whitespace findings were retained rather than mixing formatting into the baseline.

## Private GitHub source retrieval — December 9, 2026

Private repository: https://github.com/Duonye/draw-off. Authenticated metadata
confirmed private visibility. The initial two commits were pushed and remote main
matched local commit `8694ac1d4dcd91b147762d02cb9801ecb43de0c1`. An isolated clone
from GitHub verified both commits, all 113 source-file Git hashes, clean status
and absence of private/generated/runtime files. The checkout was removed.
No dependency installation or application/database operation ran in that clone.

This verifies off-machine source retrieval. It does not recover active games,
private runtime configuration, completed database history or a working VPS. The
following documentation-only commit records this result and is pushed separately.
First hosted workflow: https://github.com/Duonye/draw-off/actions/runs/48303469817.
A started workflow is not a successful run; its observed outcome is recorded below.

The first hosted run completed successfully on December 9, 2026 for commit
`8694ac1d4dcd91b147762d02cb9801ecb43de0c1`, using the workflow's Ubuntu runner and
Node 22.22.0. It executed npm ci, Prisma schema validation, shared/server/web build,
compiled-runtime smoke, frontend lint, workspace tests and deployment-preflight
tests. This is the first verified GitHub CI execution for Draw Off; it supersedes
prior "not run" status only for that commit. The workflow does not run the
explicit real-PostgreSQL integration command, browser gameplay, hosted app
acceptance, load testing or disaster restoration. A passing source CI run does
not deploy or prove the VPS installation. Subsequent pushes have separate runs.

## Manually reported host access checks — December 9, 2026

Step 16: fresh non-root administrator SSH succeeded after firewall activation.
Reported verbose host-firewall output: active, low logging, default deny incoming,
allow outgoing, routed disabled; TCP 22 allowed from anywhere for IPv4 and IPv6.
This does not inspect cloud firewall rules or constrain SSH to a particular client.

Steps 17–19: sshd -T reported public-key authentication enabled and password/
keyboard-interactive disabled. The user set PermitRootLogin no in an SSH drop-in,
sshd -t returned no errors, effective output reported no and service reload
completed. After the fresh administrator login instruction, the user returned
root from sudo whoami and permitrootlogin no from sshd -T. A direct root rejection
attempt remains the next check. No agent SSH connection or network audit occurred;
these reports do not verify application installation or production security.

## Manually reported runtime/database preparation — December 9, 2026

Step 20 direct root SSH returned Permission denied (publickey). Inspection showed
Ubuntu 24.04.5 LTS x86_64, 1.9 GiB total/1.6 GiB available memory and no swap,
with roughly 46 GB disk free. These are one-time observations, not capacity tests.
The user installed Node 22.24.0/npm 10.9.9 from NodeSource and PostgreSQL
19.0 (Ubuntu 19.0-2.pgdg24.04+1) from the official PostgreSQL Apt repository.
pg_lsclusters showed 19/main online on 5432, and listen_addresses was localhost.
Dedicated draw_off role/database creation succeeded; psql over 127.0.0.1 with a
password returned draw_off as both current_user and current_database. This does
not verify migration privileges, applied schema, archive delivery or history API.

The existing draw-off Linux user has /usr/sbin/nologin, only its own group and
home mode 750. stat output confirmed the archive directory owner/group draw-off
with 750, config directory root:draw-off 750, release directory drawadmin:draw-off
2750. These are reported ownership/mode checks, not an application runtime test.
No agent remote command, database operation or software installation was performed.
The next manual step is domain selection before writing production origins.

## Manually reported initial HTTPS deployment — December 9, 2026

Steps 32–53: selected Duck DNS hostname resolved to the expected VPS address.
server.env stat returned root:root 600. A repository-specific deploy key was added
without write access, authenticated to GitHub and cloned main cleanly at 75e2161.
`npm ci --include=dev` succeeded (nine moderate advisories); the production-only
audit reported zero vulnerabilities. Those are separate scopes, not a complete
security audit or resolution of the development-inclusive advisories.

The HTTPS-origin build generated Prisma 7.10.1 and compiled shared/server/web
successfully under VPS Node 22.24.0/npm 10.9.9. Transient systemd checks as draw-off
reported preflight success and database login success. migrate deploy reported
both checked-in migrations applied; pg_tables showed Game, GameRound, GameAccess
and _prisma_migrations owned by draw_off. These are actual reported production
schema writes, not the local transactional integration-test results.

The permanent backend unit validated, reported enabled/active, and local health
returned status ok. Caddy 2.11.9 reported active. Built static files were staged
outside source/private configuration and the caddy user could read index.html.
The site configuration validated; a formatting warning was addressed with fmt.
After allowing TCP 80/443 and reloading, curl over the public HTTPS hostname from
the VPS returned backend health JSON with certificate checking enabled. No
external-client browser test, live Socket.IO flow or history archive write is
established by that health response. Backend/database port closure still needs
final firewall/off-server review. The next check is the home page from the user's
PC; gameplay/history, alerts, load and restoration remain pending. All results
here were supplied by the user; no agent remote operation or browser test ran.

## Manually reported hosted game/history checks — December 9, 2026

Steps 54–56: PC frontend/images/styling loaded without certificate warning; host
creation and guest phone joining showed two Connected members. Airplane-mode
interruption produced the local phone warning, host Reconnecting indicator and
start disablement. Restoration returned both Connected with two players and start
enabled. Phone mobile-data use and explicit transport selection were not confirmed.

Steps 57–59: first-round prompts/drawing/guessing/timers/submission/review behavior
was confirmed; first scoring/device agreement and phone refresh were confirmed
without exact initial scores. A later concern that scores did not accumulate was
investigated without changing source/server: the round-two row was Guess 0, Draw 1,
Votes 0, Round 1, Total 4, with previous Total 3. It supports correct addition for
that observation. Thirteen name-filtered local scoring/advancement tests passed:
`node --import tsx --test --test-name-pattern='cumulative|scoring|score|round advancement|new round|five|review.*finish' src/scoring.test.ts src/rooms.test.ts`
from apps/server. They use in-memory/simulated fixtures, not the VPS/database.
The user then confirmed both devices offered sudden death after round five;
intermediate per-round values were not independently captured.

Step 60 exact supplied extra-round table: Tester Guess 2 / Draw 0 / Votes 0 /
Round 2 / Total 15; Guest all current-round values 0 / Total 13. Winner Tester;
phone refresh retained state. Steps 61–62: host/guest saved history matched 15–13;
round one and the extra round displayed drawings/prompts/guesses/points; refresh
preserved access. The guest opened a copied private link in another tab and
refreshed successfully; the user clarified direct clipboard copying succeeded.
No private URLs/tokens were copied into this record.

All hosted observations here are reports from Daniel. No new agent browser/production
query was performed. This does not establish unauthenticated API rejection,
three-player voting, forced transport coverage, active-game restart recovery,
backup restoration, load or a complete security audit. Next verify token-free
browser history gating, then API authorization and safely scoped recovery checks.

## Manually reported history authorization and backend restart — December 9, 2026

Step 63: a token-free history address in a fresh private context showed the access
prompt. Steps 64–65: both /api/history/:id and /api/history/:id/rounds/1 returned
HTTP 404 with Cache-Control no-store, Referrer-Policy no-referrer and the generic
unavailable/invalid-link error without authorization. Both also returned that
response with a deliberately synthetic invalid token. An initial duplicate pasted
metadata request did not verify the round endpoint; a subsequent explicit round
request supplied that missing evidence. No real token is recorded in source.

Steps 66–68: user confirmed the test game finished, no other active testers/games,
and a saved private link before restarting draw-off.service. Service active and
initial public HTTPS health 502 were reported; a later retry returned status ok.
No timing or underlying readiness cause was measured. PostgreSQL/Caddy were not
part of the instructed restart. The user explicitly confirmed PC and phone both
retained Tester 15–13 saved history, round-one/extra-round artwork/results and
refresh access afterward. This tests already-completed database history after
one backend-process restart; it does not exercise a pending archive during outage,
full-machine restart, active-room recovery, database restore or disk-loss recovery.
No new agent browser, HTTP or database check was run for these reported results.
Next: host firewall/external port exposure review, then remaining scoped acceptance.

## Hosted exposure, three-player voting and forced transports — December 9, 2026

Manually reported Steps 69–70: UFW active with default deny incoming/allow outgoing,
only TCP 22/80/443 allowed inbound on IPv4/IPv6. PC Test-NetConnection returned
False for public ports 3001 and 5432. An initial Linux-shell attempt did not test
reachability; an initial duplicated 3001 report did not cover 5432. The subsequent
explicit Windows PowerShell results supply both checks. Scope: that external PC
path, alongside reported firewall policy; not an exhaustive network scan.

Steps 71–73: three separate sessions synchronized. User confirmed a 45-second
voting window, no self-votes, vote locks, and no premature other prompts/guesses/
vote totals. Host review followed voting and all sessions agreed on results.
For the user-clarified second round: Guest 1 1 guess + 1 draw + 1 vote = 3 round,
5 total; Guest 2 1 + 2 + 1 = 4 round, 5 total; Tester 2 + 1 + 1 = 4 round, 4 total.
Two partial decisions were attributed to host review; one correct guess was
automatic. Three displayed +1 creativity rewards sum to three. Ranks 1/1/3 are
consistent with totals 5/5/4. These imply earlier 2/1/0 but those earlier values
were not separately captured. Original private voter-to-target notes were not
supplied, so the recorded check is displayed arithmetic and device agreement.

Step 74 agent check: a Node Socket.IO client from the local PC connected to the
public HTTPS hostname first with transports=[websocket], then [polling], upgrade
false/reconnection false, valid Origin and ordinary certificate verification.
Each connected engine transport matched the requested transport; both clients
were disconnected. No rooms or game events were created and no service restarted.
The sandbox attempt failed, and the network-enabled retry outside it succeeded.
This demonstrates both proxy transport paths from that PC, not application actions
under each transport, a phone/browser matrix, load or a comprehensive audit.
Database backup/restore and monitoring remain separate pending acceptance work.

## Manually reported logical backup/restore and off-server copy — December 9, 2026

Steps 75–83: pg_dump 19.0 matched the installed server; size query returned 9375 kB
and filesystem inspection about 44 GB free. A protected custom dump was 958239
bytes, root:drawadmin 640; archive index listing succeeded. A template0 database
named draw_off_restore_check, owned by postgres with PUBLIC CONNECT revoked, was
restored with exit-on-error/single-transaction/no-owner/no-privileges options.
Both databases returned identical ordered table fingerprints and counts:
Game 2, GameRound 12, GameAccess 4, _prisma_migrations 2. The query set UTC and
hashed canonical row JSON then aggregated row hashes in primary-key order. This
is a content-comparison check, not an adversarial cryptographic signature test.

GnuPG AES256 encryption used an interactively entered separate passphrase with
symmetric caching disabled. A PC SCP download into a local backup folder outside
Git matched the encrypted file's SHA-256. Fresh decryption through a checksum
pipeline reproduced the original dump checksum without displaying/saving another
plaintext copy. The PC file was not itself restored into a PC database; byte-
identity of the encrypted files links the transfer and VPS decryption checks.
The disposable restore DB was dropped and a follow-up query returned only live
draw_off. Both backup files were retained. No private data, tokens, dump bytes,
passphrase or private backup inventory is included in the repository.

These are reports from Daniel, not agent remote execution. Scope: one-time snapshot,
existing server/roles and a separate PC copy. No full VPS rebuild, global-role or
configuration restore, pending-spool disaster recovery, scheduled backup/retention,
measured recovery objectives or live-game recovery is established. Next capture
service/resource baseline and decide operational upkeep with explicit targets.
