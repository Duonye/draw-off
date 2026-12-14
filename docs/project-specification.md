# Draw Off! project specification

Reconciled December 10, 2026; operational evidence updated December 14, 2026.
Project class: **Collective**. Owner: Duonye.
This document defines project intent, architecture, delivery boundaries and
acceptance. [Product rules](product-rules.md) remains the single authority for
approved gameplay. [Project context](project-context.md) owns the changing task;
[verification](verification.md) owns dated evidence. A Drive export is a dated
explanatory snapshot, not an independent or later gameplay approval.

## Intent and first useful release

Draw Off! is a real-time browser party game: **Draw it. Guess it. Vote. Win.**
Players join from their own devices, draw simultaneously, privately guess an
assigned drawing, vote on creativity, and compare cumulative scores. The host
also plays. The intended value is a shared creative game with little joining
friction. Actual customer demand and commercial success have not been established.

The first useful release connects room creation to a complete game, a valid
winner or explicit no-winner outcome, and private completed-game history. It
must handle the supported small-player cases, temporary disconnects, deadlines,
authorization and repeated requests without changing approved rules. The owner
also wants practical backend, debugging, deployment and operations experience
they can explain accurately in interviews.

This class does not imply a team, public source licensing, organizational users
or a particular scale. The current repository is private. Publishing source,
commercialization, accounts and new infrastructure costs are separate decisions.

## Users and access

- Guest player: create/join a room, receive private state, draw, guess, vote,
  reconnect, leave, see permitted results and retrieve authorized saved history.
- Current host: the same player capabilities plus eligible game start/round
  advance and ambiguous-answer review/finalization. Host authority is server checked.
- History-link holder: read the associated completed archive. A forwarded private
  link grants access; it is not an account and grants no active-room authority.
- Operator: administer deployments and recovery using separate Linux/database
  identities. A gameplay host is not an infrastructure administrator.

There is no player-account system, participant-history revocation/expiry mechanism,
mid-game joining, general public matchmaking or separately submitted ready state.
Do not infer these features from generic product language such as "everyone ready."

## Approved behavior and invariants

Consult [product rules](product-rules.md) for exact limits, durations, scoring,
tie resolution, forfeits, host transfer and privacy. The important invariants are:

- One logical membership survives eligible socket replacement; socket identity
  and player identity are different. Leave and grace-period expiry are different.
- Server deadlines determine acceptance; refresh and a client clock do not extend
  a round. Local connectivity warnings and server membership are separate signals.
- Drawing/guess/vote submissions lock on acceptance. A frozen gallery and its
  assignments do not reshuffle after later departures.
- Creativity votes lock before host review reveals other prompts and guesses.
  Privacy must hold in emitted payloads, not just hidden interface elements.
- Finalization records one immutable round ledger. An authorized retry returns
  the stored result instead of awarding points twice. Live ledgers are in memory.
- A winner cannot be chosen by display sort order. The approved two-player
  extra-round scoring avoids the symmetric artist/guesser deadlock.
- Raw session/history credentials must not enter public room payloads, logs,
  repository examples or operational reports.

## Architecture and data flow

The existing architecture is retained; this specification does not authorize a
rewrite. npm workspaces contain a React/TypeScript browser client, a Node HTTP
and Socket.IO server, and shared contracts. The server is not Express-based.

```text
Browser client (React, canvas, local drafts and private session state)
    HTTPS and Socket.IO (WebSocket or HTTP polling)
Caddy (TLS termination and static frontend)
    private loopback HTTP
Single Node backend (authorization, room state, deadlines and scoring)
    completed archive staging -> private disk spool -> Prisma/pg -> PostgreSQL
    private history reads -------------------------------> PostgreSQL
```

Room creation/join/reconnect validates the request and registers the active
membership before building the fresh public snapshot. Public broadcasts and
player-specific private state are separate contracts. The client restores its
session and uses stale-acknowledgement protection; it cannot receive broadcasts
while offline. Start/advance eligibility is enforced server-side as well as in UI.

Only one continuously available backend currently owns rooms. Multiple independent
instances, scale-to-zero or rolling restarts require further state/routing design.
Do not introduce a load balancer, Redis, containers or active-game persistence
merely to match a generic specification template.

## Data, storage and recovery

| State | Owner/storage | Recovery boundary |
| --- | --- | --- |
| Active room, timer, socket membership, credential and score ledger | Node process memory | Lost on backend restart |
| Local drawing draft and browser access/session state | Browser storage, with defined fallbacks | Subject to browser/storage loss; not a server backup |
| Completed archive awaiting delivery | Private server disk spool | Replay after process restart if the filesystem and staged file survive |
| Completed game/history access hashes | PostgreSQL | Requires tested backup/restore for database or disk loss |
| Source, schema and migrations | Git and private GitHub remote | Independent source retrieval tested; excludes runtime data and secrets |
| Private environment settings, key recovery and host setup | Separate operator-controlled storage/configuration | Not included in a database dump or source clone |

The Prisma schema has Game, GameRound and GameAccess. Game IDs are UUIDs, not room
codes. Completed rounds store their results; GameAccess stores token hashes.
History uses participant bearer capabilities, generic unavailable/invalid-link
responses and no-store headers. Refer to [persistence](persistence.md) for spool
failure modes, replay and the limits of filesystem durability.

Approved operational policy: daily database backups, seven daily recovery points
and the owner's PC as off-server destination. The user reports an enabled server
timer and successful PC sign-in task execution with four-hour repetition configured.
Automatic server execution and the PC four-hour repeat were observed December 14.
A 24-hour
off-server recovery-point target depends on successful creation/retrieval and PC
availability. Retention, freshness and a controlled visible failure notification
have bounded verification; observed runs do not guarantee the target. Recovery-time
and service-availability targets are open.

The one-time logical restore used an isolated database on the existing server,
without restoring production owners/grants; it is not a fresh-machine drill.
A newer public-key-encrypted database backup has reported transfer/checksum and
PC decryption evidence, not a second database restore. The USB-exported private
key independently imported, requested its passphrase and decrypted a backup;
the test keyring was removed and the USB stored separately from its passphrase.

## Interface and dependency references

- `packages/shared/src/index.ts`: authoritative product constants and validation limits.
- `packages/shared/src/socket-events.ts`: typed events, public/private states and replies.
- `apps/server/src/rooms.ts`: membership, lifecycle, deadlines and authorization.
- `apps/server/src/scoring.ts`: ledger calculation and cumulative ranking.
- `apps/server/src/answerEvaluation.ts`, `prompts.ts`, `guessingAssignments.ts`:
  answer matching, private prompts and rotating assignments.
- `apps/server/src/index.ts`: HTTP/Socket.IO composition, membership/broadcast ordering.
- `apps/server/src/history.ts`, `gameArchive.ts`, `archiveSpool.ts`, `archiveWriter.ts`:
  authorized history and archive staging/delivery.
- `apps/server/prisma/schema.prisma` and `prisma/migrations/`: completed-history schema.
- `apps/web/src/App.tsx`, `lib/` and `components/`: transport/session handling,
  canvas synchronization, forms, review, results and departure confirmation.
- `.github/workflows/checks.yml`, root/workspace manifests and lockfile: commands,
  dependency resolution and CI scope.

Inspected local versions are recorded in [context](project-context.md). The
reported VPS uses Node 22.24.0/npm 10.9.9, PostgreSQL 19.0 and Caddy 2.11.9;
these are recorded observations, not promises that installed versions never change.
The web toolchain uses React 19, Vite 8, Tailwind 4 and TypeScript. Prisma/pg
provide database access; versions are locked in the repository.

## User experience and safeguards

The browser flow covers home, create/join, lobby, drawing, gallery/guessing,
voting when eligible, host review, round results, final result and saved history.
Show local connection problems, pending/locked submissions, expired sessions,
unavailable history and storage limitations accurately. Distinguish current-round
points from cumulative totals. Preserve accessible focus and explicit confirmation
for leaving; rapid input must not silently carry into a newly rendered destructive
action. Responsive/mobile behavior needs actual browser/device evidence.

Do not expose original prompts or other guesses early to simplify a screen.
Do not claim semantic answer understanding: normalized complete prompt/alias
matches are automatic; other applicable answers require host adjudication.

## Deployment and operational boundaries

The reported topology is one Toronto Ubuntu VPS: 1 vCPU, 2 GB RAM, 50 GB SSD,
at US$14.40/month before tax including weekly provider backups. Billing is a
reviewed cost observation, not a measured capacity or a future price guarantee.

The static frontend, private runtime configuration, application source and archive
spool live in separate directories. Caddy terminates HTTPS and forwards backend
paths. Only required SSH/web ports are allowed; backend/database ports remain
private. The application runs as a non-login service identity, separate from the
administrator and database role. See [deployment](deployment.md) for release,
migration, private configuration, service and recovery instructions.

Build-time frontend origins and runtime backend settings are different inputs.
Validate configuration without printing secrets, review migrations explicitly,
and deploy during inactive rooms because active-game recovery is absent.
Successful startup is not application readiness; check the actual health path.

Metrics and tested email delivery exist by user report. A disk alert is not an
external availability check or backup-freshness check. Recurring backups and PC
freshness checks have observed evidence; wider operational alert coverage and
full VPS recovery remain separate open work.

## Quality, evidence and acceptance

For each scenario record the observer, date, environment/commit, expected and
actual result, failure evidence and limits. Do not equate approval with execution,
empty tests with correctness, compilation with browser behavior or a later phase
with completion of every prior phase. [Verification](verification.md) is the
evidence register; no application tests were rerun just to write this specification.

| Acceptance area | Existing evidence | Still distinct/unverified |
| --- | --- | --- |
| Core game | Recorded implementation and selected browser checks; user-reported hosted two-player five-round/sudden-death ending | Exhaustive player-count/browser/network matrix |
| Voting/review/scoring | User-reported three-session voting privacy/order and displayed arithmetic | Full hosted three-player five-round lifecycle and independent voter mapping |
| Sessions/access | Selected reconnect, refresh, leave, missing/invalid history-token cases | Comprehensive adversarial security audit |
| Proxy transports | Agent forced WebSocket and polling HTTPS connections | Full gameplay under each forced transport on every device |
| Source/recovery | Private remote retrieval, one-time logical DB restore, encrypted off-server checks, isolated USB-key recovery, observed recurring runs and retention/freshness checks | Fresh-machine recovery and long-term operational reliability |
| Automation | GitHub Actions push run 49371536132 passed for operations baseline 45105aa | Real PostgreSQL, browser and backup-script tests are not part of that workflow |
| Operations/capacity | Reported service/resource snapshots and disk-email test | Measured room capacity, latency/availability objectives and external outage alerting |

An eight-player room limit is a product rule, not deployment load evidence.
One eight-player test room and a 500 ms P95 acknowledgement objective remain
proposed targets, not approved guarantees. New acceptance thresholds require
agreement and measurement before use as completion claims.

### Release-readiness review — December 14, 2026

The private hosted build has selected gameplay/history and operational evidence;
it is not yet certified for a broad public release. Continue proportionally:

1. Complete a hosted three-player five-round lifecycle, checking voter attribution,
   cumulative scores, final results and saved history. Existing two-player endings
   and selected three-player rounds do not establish this complete scenario.
2. Exercise the approved 2–8 player boundary in a disposable test environment
   before claiming eight-player hosted capacity. Agree measurable latency/load
   acceptance before interpreting a load test as release approval.
3. Review the nine moderate development-tool advisory findings separately.
   The current npm production-only audit reports zero findings; neither audit is
   a comprehensive security assessment or evidence about the running VPS tree.
4. Treat external availability monitoring and a fresh-machine recovery rehearsal
   as distinct operational work. Private configuration and pending archive spool
   recovery are not covered by the completed-history database dump.

No dependency, production setting, gameplay rule or acceptance threshold changes
are authorized merely by this review. Repository visibility/licensing is a
separate publication decision. The unexplained PC execution gap remains recorded
despite subsequent successful sign-in and four-hour tests.

## Roadmap and decisions

| Phase | Delivered direction | Current boundary/next work |
| --- | --- | --- |
| A: lobby | Rooms, membership, connection feedback and start eligibility | Specific evidence retained; no independent ready-submission system |
| B: drawing | Private prompts, canvas, checkpoints and server deadlines | Continued regression/device evidence as changes warrant |
| C: guessing | Frozen assignment, locked free-text guesses and evaluation | Host resolves ambiguous cases after voting |
| D: voting/scoring | Private locked voting, review, ledgers, advancement and approved sudden death | Specific hosted coverage, not universal phase certification |
| E: persistence | Completed-game PostgreSQL history, private access and spool replay | Active-game restart recovery is not implemented |
| F: quality/security | Targeted regression/integration checks, smoke/preflight and CI | Triage remaining development advisories; broader load/security work scoped separately |
| G: deployment/operations | HTTPS hosted flow, access hardening, restore drill, metrics/email, restricted scheduled backup retrieval, retention/freshness and key recovery | Broader acceptance, external availability monitoring and full-host restoration |

Follow [current context](project-context.md) for the single current task. Source
specification updates do not themselves deploy changes or alter approved gameplay.
Record consequential new choices with context, approval, tradeoffs and evidence;
label retrospective explanations as reconstructions rather than original minutes.

## Product context and learning

Comparable products checked December 10, 2026: [skribbl.io](https://skribbl.io/)
describes turn-based drawing/guessing, [Gartic Phone](https://garticphone.com/)
describes a sentence/drawing telephone chain, and [Drawize](https://www.drawize.com/)
offers guest drawing/guessing and private rooms. Draw Off's chosen combination is
simultaneous private prompts, assigned guesses, creativity voting and host review.
This comparison is design context, not a novelty, market-demand or superiority claim.

At natural checkpoints, explain the complete browser/proxy/backend/storage flow,
authorization versus authentication, idempotency, timing, state lifetime and
recovery evidence. Quiz one topic at a time and revisit misconceptions without
inventing mastery scores. Describe portfolio contributions using verified work;
Draw Off is a worked example under evaluation, not validation of a commercial
project-management methodology.
