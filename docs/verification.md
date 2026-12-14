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

## User-reported monitoring and email delivery — December 9, 2026

Steps 84–90: backend, Caddy and PostgreSQL were active/running, each with
NRestarts=0 at inspection. Available memory was about 1.4 GiB, disk usage 8%,
and swap absent. These are snapshots, not measured capacity or crash history.
The missing DigitalOcean metrics agent was installed and reported enabled/active;
the user then observed recent dashboard graphs.

The enabled disk-utilization rule targets draw-off-01 only, above 80% for five
minutes, with four-hour re-notification through a verified email channel. A
separate temporary above-1%/one-minute rule with no re-notification delivered
email. The user confirmed the test rule was disabled and the real rule remained
enabled. No disk filling or service interruption was requested for this test.
This verifies the reported metrics-to-email path for that test; it does not
establish external HTTP availability monitoring, every rule's firing behavior,
ongoing delivery reliability, recurring backups or production capacity.

## User-reported backup encryption and restricted retrieval — Steps 91–119

Approved policy: daily backups, seven daily recovery points, existing PC as the
off-server destination. These are requirements, not installed automation or a
verified 24-hour off-server recovery guarantee. PC availability affects retrieval.

User reports GnuPG 2.5.24/libgcrypt 1.12.4 on Windows. A dedicated encrypted
private key remains on the PC; its public fingerprint matched after VPS transfer
and isolated root-owned import. VPS public-key encryption of harmless test text
was retrieved and decrypted on the PC. This is not a new database restore test
or verification that the private key itself has an independent recovery copy.

A separate retrieval SSH key was created without a passphrase. The drawbackup
system account has only its own group, with a root-owned chroot export directory
and a root:drawbackup 750 backups subdirectory. Effective sshd settings show
public-key-only authentication, internal-sftp -R -d /backups, no forwarding,
terminal, tunnel, X11 or user rc. Configuration syntax passed before reload;
fresh administrator login and sudo subsequently succeeded.

The first unattended connection failed: sshd logged inability to read the
root:root 600 public authorization file. Changing it to root:drawbackup 640
allowed unattended SFTP with the dedicated key. The user observed /backups as
working directory; mkdir was denied, / listed only backups, and /etc was absent.
This confirms those tested read-only/chroot boundaries, not every SSH restriction
or future job behavior. Daily database creation, automated retrieval, retention,
missed-run handling and backup-failure notification remain unimplemented.

## User-reported fresh encrypted database retrieval — Steps 120–123

VPS prerequisites included pg_dump, pg_restore, gpg, flock and python3; timezone
was UTC. A fresh database custom dump passed pg_restore archive-index inspection,
then public-key encryption and publication in the restricted export directory.
The PC retrieved it using the dedicated unattended key; the encrypted SHA-256
matched the supplied server value. No private contents are recorded here.

The proposed GnuPG --output NUL command failed to rename NUL.part to Windows NUL.
A separately pasted success string after an exception did not verify anything.
The corrected command used explicit stdout discarded by PowerShell and tested
the captured native exit code; the user reported successful decryption. No
NUL.part listing appeared for the checked working directory. This is encrypted
transfer/integrity/decryption evidence, not a new database restore or proof that
every possible temporary-file location is clean. Independent private-key recovery
awaits the user's ordered USB drives; scheduled jobs/retention remain unverified.

## Specification and reference reconciliation — December 10, 2026

Documentation-only work inspected product constants/contracts, HTTP composition,
scoring, schema, workspace scripts and recorded deployment evidence. Added
project-specification.md as the project-level intent/architecture/acceptance
overview while retaining product-rules.md as gameplay authority. Updated stale
summary statements and approved backup-policy references. Relative specification
links resolved and git diff --check passed. No new application build, test suite,
browser gameplay, database query or infrastructure operation occurred in this pass.

The user-authorized Drive task created a dated specification snapshot, organized
Failure Logs as a folder with the preserved original document as index/template,
and added ten retrospective records with explicit evidence limits. Relevant
repository-maintenance, Git, licensing, resource and business-plan references were
corrected and read back; coursework material and application behavior were kept
outside that edit scope. Native document headings/lists and folder parents were
checked through connector readback, not a new rendered-layout certification.

## User-reported recovery and retrieval automation — Steps 124–157

USB secret-key export was imported into an isolated keyring with matching
fingerprint. Decryption of an encrypted backup requested its passphrase and
succeeded. The temporary keyring was removed; USB safely ejected/stored and
passphrase kept separately. This tests that key/backup, not a fresh-machine restore.

The user installed the reviewed VPS backup script and tested it directly and as
a systemd oneshot. Result success/exit 0 and published archive/checksum messages
were supplied. Transfer/checksum and PC decryption passed. The daily timer was
reported enabled/active, with first next-run December 11 at 03:04:04 UTC and no
last-run entry. First automatic execution remains pending observation.

The PC retrieval script passed live retrieval (two verified pairs, one new),
repeat retrieval (two verified, zero new), scheduled-context exit 0 and actual
sign-out/sign-in execution at 16:53:21 local. Effective task settings showed
enabled logon trigger, PT4H, InteractiveToken and Limited privilege; four-hour
execution remains unobserved. Operational history was initially disabled; an
access-denied attempt was corrected using an elevated window. Subsequent user
events showed launch/action start, action return 0 and task completion. A queue
warning followed by successful completion is not recorded as a retrieval failure.

## Failure-status wrapper preparation — December 10, 2026

Added Invoke-DrawOffBackupJob.ps1 and its simulated test script. Eleven checks
passed in the actual Windows PowerShell 5.1 executable: success without alert,
failure retaining last success/time, notification request state, redacted errors,
notification failure preserving retrieval failure, recovery after retry, isolated
controlled-test state without retrieval, overlap rejection, corrupt prior-state
flagging, no leftover status staging files and refusing an unusable status target.
The first test exposed null-string handling in File.Replace; the corrected call
uses PowerShell's explicit NullString value. This was corrected before installation.

No real notification, network transfer or scheduled-task modification occurred
in those simulations. The wrapper is prepared locally, not yet installed/tested
through the user's task. Notification API acceptance is not proof of display;
Windows notification policy or Do Not Disturb can affect visibility. Persistent
status detects attempts that run, not missed schedules or stale server backups.

Step 159 follow-up: the installed wrapper's controlled failure produced exit 1,
failure/test status and notification unavailable. User read-only diagnostics found
the expected app identity and non-null ToastNotifier; Setting was null despite
exposed metadata and explicit enum loading. An initial supplied diagnostic split
a WinRT type literal across lines and failed parsing; the corrected diagnostic
supplied the above observations. An agent-side isolated runtime probe encountered
a different package-identity error and did not reproduce the user's context.

The targeted correction treats null Setting as unknown, attempts Show and still
rejects a known-disabled setting. Fourteen simulated Windows PowerShell 5.1 checks
passed, including null/enabled/disabled cases, alongside existing status/recovery
cases. This does not establish why the property is null or prove visible delivery.
Installing the corrected wrapper and repeating the controlled test are pending.

## User-reported wrapper integration and retention preparation — Steps 159–164

After installing the null-setting correction, the user reported controlled-test
exit 1 with notification requested and explicitly confirmed visible delivery.
Normal wrapper execution returned 0 with success status and no notification.
The task action was changed to the wrapper after saving its prior definition;
manual scheduled execution returned 0 with fresh success status. These do not
establish automatic repetition of the updated action or scheduled failure display.

Inventory showed two complete archive/checksum pairs from December 10 UTC, an
unpaired earlier archive, the protected initial restore archive and the lock file.
Prepared Preview-DrawOffBackupRetention.ps1, which contains no backup deletion.
Nine simulated checks passed in Windows PowerShell 5.1: newest pair per UTC day,
protected initial archive, unpaired preservation, seven dates rather than runs,
unchanged backup inventory/content, checksum mismatch, orphan manifest, invalid
date and overlap-lock rejection. Live preview and actual retention are pending.
Server/PC recurring-run evidence and source-retention coordination remain open.

Step 164 live preview matched the reported inventory: one daily point (the later
complete pair), one candidate pair, one unpaired preserved archive and protected
initial restore archive. No deletion occurred. Step 165 preparation updates the
retriever to select the latest manifest per UTC day for seven available days
before archive downloads, preventing later local pruning from causing redundant
re-downloads. Twelve simulated retrieval checks passed in Windows PowerShell 5.1,
including same-day selection, seven dates, no outside-window re-download, no
pruning/overwrite, pair repair, binary integrity, invalid date/path input, failure
cleanup and overlap. Fourteen wrapper regression checks also passed. No updated
live retrieval, server retention or actual deletion is established by these runs.

Steps 165–166 user reports: updated daily-selection retrieval installed with a
previous-version backup; live execution verified one daily point, downloaded zero
and exited 0. Step 167 preparation adds opt-in Invoke-DrawOffBackupRetention.ps1;
its default is preview. Plan verification and deletion share the retrieval lock.
Checksum-file deletion precedes archive deletion so interruption preserves an
unmanaged archive rather than leaving an orphan manifest. This is not a filesystem
transaction or protection against uncooperative local file changes.

Seven simulated enforcement checks passed under Windows PowerShell 5.1: default
no-deletion, seven-day pair pruning, post-apply plan, initial/unpaired protection,
repeat no-op, invalid checksum preventing deletion and overlap rejection. Nine
preview regression checks also passed after extracting a lock-held plan helper.
All deletion tests used disposable byte fixtures, not actual backups. Installing,
live preview and explicitly applying local retention remain pending; no server
retention or scheduled local pruning was changed in this preparation.

## Local retention and job integration — December 11, 2026

Steps 167–170 user reports: installed enforcement preview matched the prior plan.
Explicit Apply exited 0 and removed one older archive/checksum pair. Subsequent
preview showed one daily point and zero candidates; inventory retained the newer
pair, unpaired earlier archive and initial restore archive. Retrieval then verified
one daily point with zero downloads, and both removed-path existence checks were
False. This verifies that reported local cleanup, not server retention.

Step 171 preparation integrates local enforcement after successful retrieval in
the wrapper. Status identifies retrieval/retention/complete, preserves overall
last-success on failure, records last verified retrieval and successful retention
counts. Eighteen simulated wrapper checks, seven enforcement checks and five
integration fixture checks passed under Windows PowerShell 5.1. Integration used
real status/retention code and disposable byte fixtures with a fake retriever;
no network or actual notification. The generated fixture script was blocked by
execution policy in sandbox temp; the same test passed outside the sandbox without
changing policy. Installation and actual scheduled integrated execution remain
pending, alongside server pruning/freshness and recurring-trigger observations.

## Integrated local job and server retention preparation — December 11, 2026

Step 172 user reports: scheduled manual invocation returned 0 with fresh complete
status, LastVerifiedRetrievalUtc, two retained daily points and zero removals.
Steps 173–174: timer LAST showed December 11 03:04:11 UTC, and matching logs showed
successful archive/checksum publication and service completion. This supplies the
previously missing automatic server-run evidence, not PC four-hour-repeat evidence.

Prepared draw-off-backup-retention.py with fixed server export path, shared Linux
flock, checksum verification, seven newest available UTC days, protected/unmanaged
preservation, preview default and explicit --apply. Ten Python fixture tests passed
on Windows for selection, no-write preview, pruning/repeat behavior, protected
files, corrupt/empty archives, invalid dates, orphan manifests and invalid record
paths. No Linux CLI/lock or actual server pruning was exercised in those tests.
Transfer, source-hash verification, server preview and application were pending at
that preparation checkpoint; subsequent user-reported evidence follows.

### December 11, 2026 — backup retention and freshness follow-through

User verified the Linux retention helper's transferred hash, installed it,
applied its previewed plan and confirmed zero remaining candidates. A manual
backup service run at 13:39:17–18 UTC published a new encrypted archive and then
successfully ran its appended retention hook. The PC retrieved that archive and
removed its superseded daily pair. Unmanaged copies remained preserved.

Freshness-aware wrapper: 25 simulated wrapper checks and five disposable-file
integration checks passed in Windows PowerShell 5.1. The integration fixture
needed execution outside the sandbox; execution policy was unchanged.
User installed the wrapper and verified a real fresh run, then a synthetic
27-hour stale test with exit 1, separate IsTest status and a visible TEST toast.
This proves controlled warning delivery, not an actual stale production incident.
The manually invoked scheduled task completed at 19:35:22 UTC with result 0,
complete/non-test/fresh status, age 5.93 hours, two retained points and no pruning.
At that checkpoint, automatic four-hour PC execution and automatic execution of
the new server hook remained unobserved. Freshness alerts require the PC job to run; they cannot alert
while the PC is off or the task is not executing. No guaranteed recovery interval
is established by the 26-hour threshold.

### December 14, 2026 — automatic execution evidence (user-reported)

Initial PC inspection still showed the December 11 manual run; enabled trigger
settings alone did not explain that gap. Its cause remains unresolved. A
controlled sign-out/sign-in produced LastRunTime 09:33:53 Toronto, result 0,
and complete/non-test/fresh status at 14:34:27 UTC. It retained five daily points;
newest backup was December 14 03:01:27 UTC, age 11.55 hours. The subsequent
automatic four-hour repeat showed LastRunTime 13:33:54 Toronto and result 0.
Its detailed wrapper JSON was not separately supplied for that repeat.

Server journal for 02:55–03:15 UTC shows the automatic backup service starting
at 03:01:27 and successfully finishing at 03:01:28: encrypted archive/checksum
published, retention kept December 10–14 daily points, removed zero pairs and
preserved the unpaired archive. Result success and ExecMainStatus 0 corroborate
the journal. The timer table was truncated, so exact NEXT/LAST timestamps are
not inferred from that table. No manual service start was requested for this check.
This verifies observed automatic paths, not future reliability, fresh-machine
restoration, or recovery of in-memory active games.

### December 14, 2026 — documentation reconciliation and release review

GitHub Actions push run 49371536132 completed successfully for commit 45105aa
(operations baseline). Its application workflow does not run the new PowerShell
or Python backup suites. Those separately passed 58 PowerShell checks and 10
Python tests before that commit. The worktree was clean after pushing it.

Current versus historical statements were reconciled across context, deployment,
drawing, evaluation, prompts and scoring documentation without changing gameplay.
Local Node 22.22.0/npm 10.9.4: production build and compiled-server smoke passed.
The workspace test command, web lint and all six deployment-preflight tests also
passed in this review. PostgreSQL integration tests and browser/device checks
were not rerun; no live database or production environment file was loaded.
The smoke checks startup, health, forced WebSocket/polling, membership, reconnect
and leave, not PostgreSQL, browser UI, hosted HTTPS or proxy behavior.
Read-only npm audit reported nine moderate development-tool dependency findings,
zero high/critical; production-only audit reported zero findings. A registry DNS
failure inside the sandbox required an authorized network retry. No dependency
updates or production changes were made. Broader hosted acceptance, measured
capacity, external availability monitoring and fresh-machine recovery remain
distinct. See the project specification's ordered release-readiness checks.
