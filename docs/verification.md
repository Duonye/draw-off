# Verification and traceability

Reconciled December 7, 2026. This file indexes evidence rather than claiming a
new test run. [Product rules](product-rules.md) govern current requirements;
[project context](project-context.md) records current work. Requirement IDs from
the reconstructed Word/PDF remain proposed and are not retroactively adopted.

## Selected requirements

| Requirement / recorded approval source | Implementation | Recorded evidence | Limit / next check |
| --- | --- | --- | --- |
| 2–8 players, 90/45/45 seconds; prompt policy | Shared GAME_CONFIG, server rooms/prompts | Room tests; user-reported countdowns | No production timing/load result |
| Same-player reconnection within 60 seconds; network-reliability.md | rooms.ts; web App.tsx/session store | Room/transport tests; selected browser/phone reports | Process restart is not a reconnectable outage |
| Votes lock before review; host-review-scope.md | finalizeGuessingIfDue/startVoting/finalizeVotingIfDue/openReview | rooms.test.ts review phase/privacy cases; user-reported voting/review scenarios | Reconstructed snapshots have the opposite order; do not follow it |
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
  are user reports, not agent-observed device tests. They do not cover all devices.

The prepared .github/workflows/checks.yml has no verified hosted execution in this
project. No evidence for other projects' CI execution is imported from an inventory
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
