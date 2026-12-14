# Draw Off! project context

## Classification and location

The user classifies projects as Personal, Collective, or Industry. Draw Off! is
classified as **Collective**, as explicitly requested by the user. This is the
user's organizational framework; it does not imply additional collaborators,
permissions, or changes to the approved architecture and product rules.

Requested repository location:
`C:\Users\Owner\Documents\Project Tracker\Collective\draw-off`

Previous location:
`C:\Users\Owner\Documents\Project Tracker\Personal\draw-off`

The relocation includes the existing Git metadata, untracked working files,
dependencies and project documentation. npm workspace junctions need to resolve
within the relocated repository. Open editors, terminals and development
processes must use the new root after the move.

## Current roadmap checkpoint — December 14, 2026

The latest operations baseline is committed and pushed as `45105aa`; its GitHub
Actions push run 49371536132 passed. Backup scripts separately passed 58
PowerShell checks and 10 Python tests locally. The application workflow does not
run those script suites. Automatic server backup/retention, PC sign-in/four-hour
retrieval, freshness checks, a controlled visible warning and USB key recovery
have bounded evidence. The December 11–14 PC execution gap remains unexplained.

Current task: documentation reconciliation and release-readiness review. Open
areas include broader hosted multiplayer acceptance, measured capacity, external
availability monitoring and fresh-machine recovery. Active games remain volatile;
do not restart active rooms. Older "pending" or "current" statements below are
dated history and do not override this checkpoint.

[Product rules](product-rules.md) is the authoritative editable specification;
[verification](verification.md) separates approvals, code and dated evidence.
[Project specification](project-specification.md) connects intent, architecture,
access, storage, roadmap and acceptance without replacing gameplay authority.
External Word/PDF documents are reconstructed snapshots, not later approvals.
The Coherence business plan and private standing audit are background, not this
project's backlog or publishable repository material.

- A–D: lobby, drawing, guessing, voting, host review, scoring, normal-round
  advancement and repeated sudden death are implemented. Specific real-time and
  accelerated browser checks are recorded; Phase G does not prove complete browser
  verification or production readiness of earlier phases.
- E: local PostgreSQL 19 and Prisma history integration, hashed private history
  access and disk-spooled completed archives are implemented. Pending archives can
  replay after process restart. Active rooms, timers and credentials remain in
  memory and do not survive restart. A logical database restore has bounded
  evidence; whole-host/disk-loss recovery is not established.
- F: targeted reliability/security checks and CI configuration exist. Previously
  recorded passes: 118 regression tests and two PostgreSQL integration tests on
  December 4; six deployment-preflight tests on December 5; build/lint and compiled
  smoke results have separate scope. These are not fresh runs or production proof.
  GitHub-hosted CI was first triggered December 9; see verification.md for its
  observed outcome and limits.
- G: the user selected the VPS learning route and reported a DigitalOcean server
  running in Toronto: Ubuntu 24.04 LTS, 1 vCPU, 2 GB RAM, 50 GB SSD. Reviewed cost
  is US$14.40/month before tax including weekly backups. Provisioning and weekly
  backup selection are user reports; the one-time logical database restore has
  bounded evidence below, while provider-snapshot restoration is untested.

User-reported deployment evidence through December 9: server SSH identity,
non-root administrator login/sudo, updates and reboot passed. Step 16 now passed:
a fresh SSH login after firewall activation succeeded; the reported firewall is
active with incoming denied, outgoing allowed and only TCP 22 allowed inbound
for IPv4/IPv6. This is reported host-firewall output, not a cloud/network audit.

Steps 17–19: public-key authentication is enabled; password and keyboard-interactive
authentication are disabled. The user created an SSH drop-in to set PermitRootLogin
no, validated with sshd -t, confirmed the effective setting and reloaded ssh
without errors. A subsequent administrator session returned root from sudo whoami
and permitrootlogin no from sshd -T. These are user-reported results, not agent
remote execution. Step 20 subsequently passed: a direct root SSH attempt was
reported rejected with Permission denied (publickey).

Steps 21–29: the user reported Ubuntu 24.04.5 LTS x86_64, roughly 1.6 GiB available
memory, 46 GB free disk and no swap at inspection. NodeSource Node 22 repository
setup completed; Node 22.24.0/npm 10.9.9 are installed under /usr/bin. PostgreSQL's
official Ubuntu repository provided 19.0-2.pgdg24.04+1; cluster 19/main is online
on port 5432 and listen_addresses is localhost. Dedicated draw_off role/database
creation succeeded and a password-authenticated TCP query returned draw_off for
both current_user/current_database. This verifies login, not migrations or app
persistence. Runtime patch versions differ from the locally tested environment.

Steps 30–31: the existing Linux draw-off service account has nologin shell, only
its own group and home /var/lib/draw-off owned draw-off:draw-off with mode 750.
The user verified /var/lib/draw-off/archives as draw-off:draw-off 750,
/etc/draw-off as root:draw-off 750 and /srv/draw-off as drawadmin:draw-off 2750.
These identities are separate from the PostgreSQL draw_off role. No credentials
are recorded here. All server findings are user reports, not agent remote checks.

Steps 32–53 (user-reported, December 9): a Duck DNS hostname resolves to the VPS.
Private /etc/draw-off/server.env is root:root 600; its service-context preflight
and read-only database connection check passed without displaying values. A
repository-specific read-only GitHub deploy key authenticated. The VPS cloned
main at 75e2161 cleanly, installed locked dependencies, and built shared/server/web
with the selected HTTPS origin. Both reviewed Prisma migrations applied; Game,
GameRound, GameAccess and _prisma_migrations are owned by draw_off.

The systemd backend service validates, is enabled/active and responds to local
HTTP health. It runs as draw-off, reads the private EnvironmentFile and permits
persistent writes under /var/lib/draw-off with read-only system/home protections.
The installation reported nine moderate development-inclusive advisories;
`npm audit --omit=dev` reported zero known production-dependency vulnerabilities.
The nine remaining advisories have not been individually resolved or fully assessed.

Caddy 2.11.9 was installed from its official stable repository and reported active.
The built frontend alone was copied to /var/www/draw-off, owned root:caddy and
readable by Caddy. Validated routing proxies /socket.io, /api and /health without
stripping paths, with remaining requests served from the static directory. TCP
80/443 were allowed, Caddy was reloaded, and the user reported successful HTTPS
health JSON from the VPS using normal certificate verification. This is initial
public-facing infrastructure, not a verified multiplayer release or external-
client browser result. No backend/database firewall ports were deliberately opened;
actual firewall review and off-server port checks remain acceptance work.

Steps 54–62 (user-reported, December 9): the HTTPS frontend loaded on the PC
without certificate warnings and with images/styling. PC/phone room creation and
joining showed both players Connected and enabled host start. During phone
network loss the local warning appeared, the host showed Reconnecting and disabled
start; restoration returned exactly two Connected players and re-enabled start.
The user did not explicitly confirm which phone network was used, and no transport-
forcing check or exhaustive network/browser matrix is established.

The first hosted drawing/guessing/review/results flow was reported successful,
including distinct prompts, 90/45-second windows, two-player vote skipping, matched
results and phone refresh. During later rounds a non-accumulation concern was
reported. The supplied round-two row showed prior Total 3, current Draw/Round 1,
and Total 4; this demonstrates correct accumulation for that example, not a defect.
Thirteen focused local scoring/advancement tests passed without database/live
service access. No scoring fix was made. The user then confirmed both devices
showed sudden death after five rounds; exact intermediate arithmetic was not supplied.

The controlled two-player extra round showed Tester guessing +2, drawing/votes 0,
round +2, cumulative 15; Guest round 0 and cumulative 13. Tester was announced
winner and phone refresh retained state. Host saved history showed the same 15–13
outcome and round-one/extra-round drawings, prompts, guesses and awarded points;
history refresh preserved access. Guest history and a separately opened copied
private link also matched and survived refresh. The user explicitly confirmed
direct clipboard copying, not the manual fallback. These are user-observed browser
results, not new agent browser execution or a comprehensive release audit.

Steps 63–68 (user-reported, December 9): a token-free history URL in a fresh
private browser context showed the private-link prompt. From PC PowerShell, both
metadata and round-one history endpoints rejected missing credentials with 404,
no-store and the generic unavailable/invalid-link message. Both endpoints also
rejected a synthetic invalid bearer token with the same response. Valid participant
links had already succeeded; no private tokens or history URLs are stored here.

After confirming a saved private link and no active games/other testers, the user
restarted only the backend. It reported active; the immediate HTTPS health request
returned 502, then a retry returned status ok. This is consistent with startup
readiness delay; its timing/cause were not independently measured. PostgreSQL and
Caddy were not instructed to restart. The user explicitly confirmed both PC and
phone could reopen the saved 15–13 game, view round one/extra-round drawings and
results and refresh successfully after the backend restart. This verifies completed
history survival across that process restart, not active-game recovery, database
restore, disk-loss recovery or a boot/dependency readiness guarantee.

Steps 69–73 (user-reported, December 9): firewall active, default deny incoming,
allow outgoing, and only TCP 22/80/443 inbound for IPv4/IPv6. PC PowerShell tests
could not connect to backend 3001 or PostgreSQL 5432 at the public hostname. Both
ports have explicit results after correcting an initial shell mismatch and a
repeated 3001 request; this covers that PC/network path, not every network.

Three-player hosted voting checks passed by user report: 45-second window, no
self-selection, locked votes and no premature other-player prompts/guesses/totals.
Review followed voting and all sessions agreed. Supplied round-two results showed
Guest 1 Guess/Draw/Votes = 1/1/1 (Round 3, Total 5), Guest 2 = 1/2/1 (Round 4,
Total 5), Tester = 2/1/1 (Round 4, Total 4). Drawing breakdowns matched two reviewed
partials and one automatic correct guess; displayed vote bonuses were one each,
summing to three. Ranks 1/1/3 match cumulative totals. The user clarified this was
round two; prior-round totals were not separately supplied, so this establishes
consistent displayed arithmetic rather than an independent cross-round ledger
comparison. This was one three-player voting/scoring scenario, not a full
three-player five-round lifecycle.

Step 74: the agent's temporary Socket.IO client checks from the local PC forced
WebSocket and HTTP polling separately through the public HTTPS proxy with upgrades
disabled and expected Origin. Both connected using the requested transport and
were closed; no rooms/game events were created. The sandbox attempt failed;
the retry with network access outside the sandbox succeeded. This is protocol
connectivity, not a browser/phone transport matrix or live gameplay test.

Steps 75–83 (user-reported, December 9): PostgreSQL 19 pg_dump matched the server;
initial database size was 9375 kB and backup storage had about 44 GB available.
A custom-format dump was created outside source with owner root:drawadmin/mode
640, 958239 bytes, and a readable archive index. An isolated template0 database
owned by postgres had PUBLIC connection access revoked, then pg_restore completed
with exit-on-error/single-transaction/no-owner/no-privileges options.

The live and restored databases matched row counts and ordered content fingerprints
for Game (2), GameRound (12), GameAccess (4) and _prisma_migrations (2). Fingerprints
were computed without printing game records. This checks that snapshot on the same
PostgreSQL installation; it does not establish application ownership/grants on a
new server, whole-VPS recovery, or active-game recovery.

The archive was encrypted with AES256 using a separately entered backup passphrase.
An encrypted copy was transferred over SSH to a PC folder outside Git and its
SHA-256 matched the VPS encrypted file. A fresh passphrase/decryption check with
symmetric caching disabled reproduced the plaintext archive checksum without
saving/displaying another plaintext copy. The transfer and decryption checks were
separate: no restore ran directly on the PC. The disposable test database was
removed; the subsequent query showed only live draw_off. Both backup files were
retained, and no backup/passphrase/private data was added to source.

Steps 84–90 (user-reported, December 9): backend, Caddy and PostgreSQL were
active/running with NRestarts=0 at inspection; available memory was about 1.4 GiB,
disk usage 8%, and swap absent. The initially missing DigitalOcean metrics agent
was installed and reported enabled/active; dashboard graphs then showed recent
data. A disk-utilization alert targets only draw-off-01, above 80% for five minutes,
with four-hour re-notification and a verified email channel. A separate temporary
above-1%/one-minute rule delivered email. The user confirmed that temporary rule
was disabled and the real disk alert remained enabled. This tests that notification
path, not web availability, every threshold or ongoing monitoring reliability.

Steps 91–119: the user approved daily backups, seven daily recovery points and
the existing PC as the off-server destination. The off-server target depends on
the PC being awake/connected and successful retrieval; scheduling and missed-run
handling are not implemented. A dedicated passphrase-protected GnuPG encryption
key was created on the PC, its public fingerprint checked across transfer and
imported into /etc/draw-off/backup-gnupg on the VPS. Harmless text encrypted there
was retrieved and decrypted successfully on the PC. Private-key recovery still
needs a separate protected copy; no private key is stored in source or on the VPS.

A separate unattended SSH key authenticates drawbackup, confined to
/var/lib/draw-off-backup-export using internal-sftp -R -d /backups, public-key-only
authentication, no terminal/forwarding, and no directory write access. The
root-owned authorization file requires group drawbackup read access (640): the
initial root-only 600 caused a logged permission-denied failure and was corrected.
After validation/reload, fresh drawadmin login/sudo passed. Backup SFTP connected
without prompting, started at /backups, denied mkdir, exposed only backups at /
and could not access /etc. These are user-reported checks, not an exhaustive
account isolation audit. No daily database job or PC retrieval schedule exists yet.

Steps 120–123 (user-reported): VPS backup tools were available and its timezone
was UTC. A fresh custom-format database dump passed archive-index inspection,
was public-key encrypted and published for read-only retrieval. The PC downloaded
it with the dedicated account and matched its encrypted SHA-256. GnuPG decryption
to Windows NUL failed during its temporary-file rename; the initial independently
pasted success string was not evidence. Explicit stdout discarded by PowerShell
then returned success, with no NUL.part listing in the checked current directory.
This verifies transfer/decryption, not another database restore or all possible
temporary-file locations. Daily schedules and seven-copy retention remain pending.

Steps 124–157 (user reports): USB key export imported into an isolated keyring,
requested the passphrase and decrypted a saved backup. The temporary keyring was
removed; the USB was safely ejected/stored with the passphrase separately.
The VPS backup script passed manual and systemd-context execution; encrypted
backup/checksum retrieval and decryption passed. Its 03:00 UTC daily timer with
random delay is enabled/active but its first scheduled run has not been observed.
PowerShell 5.1 retrieval passed live and repeat checks (two pairs, then zero new
downloads). A least-privileged InteractiveToken task uses a sign-in trigger with
PT4H repetition. Manual scheduled-context and actual sign-out/sign-in executions
returned 0; four-hour automatic execution remains unobserved. Task Scheduler
history was enabled after correcting a non-elevated access-denied attempt;
recorded events showed successful action exit 0 and task completion.

The user approved local Windows notifications and persistent failure status.
Step 158 installation/checksum was confirmed. Step 159's controlled test recorded
failure/exit 1 correctly but notification was unavailable. User diagnostics showed
a non-null ToastNotifier with Show/Setting metadata, while Setting returned null
even after explicit enum loading. The source now handles unknown settings without
dereferencing null, still rejects known-disabled settings and attempts Show.
Fourteen simulated checks passed under Windows PowerShell 5.1.
The corrected wrapper was installed. User reported a requested notification and
confirmed visible test delivery; normal wrapper retrieval then returned 0 with
fresh success status. The task action was backed up and changed to the wrapper;
manual scheduled execution returned 0 and fresh success status at 00:49:33 UTC
December 11 (December 10 local). This is not automatic-trigger evidence for the
updated action or proof of failure delivery through the scheduler. The property's
underlying null/projection cause has not been established.

Step 164 live preview passed by user report: latest December 10 pair KeepDaily,
earlier complete pair Candidate, unpaired archive PreserveUnmanaged and initial
restore archive Protected. Nothing was deleted.
Steps 165–166: updated daily-selection retriever installed with its previous
version preserved; live result was one daily point, zero downloads and exit 0.
Steps 167–170: user installed the enforcement scripts, confirmed preview, applied
local retention (one older pair removed, exit 0), verified one daily point/zero
candidates with initial/unpaired archives preserved, then verified retrieval did
not restore the removed archive or checksum.
Steps 171–174: integrated wrapper installed and manually invoked through Task
Scheduler; result 0, complete status and two daily points retained, zero pairs
removed. The server timer LAST row confirmed December 11 03:04:11 UTC and matching
successful logs published the overnight backup. Export inventory contains three
complete pairs (one redundant December 10 run) plus the preserved unpaired copy.
Steps 175–185: user verified/installed the Linux helper, applied retention and
verified the fresh preview. The appended systemd ExecStartPost hook completed in
a manual service run, publishing the December 11 13:39:17 UTC backup before pruning.
The PC then retrieved it and pruned its superseded pair: complete success, two
daily points, one removed pair. Its checksum-verified newest backup age was 0.07h.
User approved a warning when that age exceeds 26 hours.
Steps 186–189: user installed the freshness-aware wrapper after correcting the
terminal working directory. Normal execution succeeded. The synthetic 27-hour
test returned exit 1, freshness/stale-backup failure and IsTest true in its separate
status file; the user confirmed the Windows TEST notification appeared.
The manually started scheduled task then completed December 11 at 19:35:22 UTC,
LastTaskResult 0, complete/non-test/fresh status, backup age 5.93 hours,
two daily points and zero removed pairs.
Steps 190–196 (December 14): initial PC inspection still showed the December 11
manual run; that gap's cause remains unresolved. Controlled sign-out/sign-in
triggered a successful run at 09:33:53 Toronto time; real status completed at
14:34:27 UTC, five daily points and newest verified backup age 11.55 hours.
An automatic repeat at 13:33:54 Toronto returned 0, verifying the four-hour
trigger in that awake, signed-in session. Server journal evidence shows the
automatic December 14 03:01:27–28 UTC run published its encrypted backup and
executed retention: five daily points, zero removed pairs, unmanaged archive
preserved, service result success/exit 0.
Current checkpoint: Step 196 passed — automatic server backup/retention and PC
sign-in/four-hour execution observed. Long-term reliability is not established.
It checks verified daily points after retrieval and before pruning; stale or
future-dated timestamps fail the job and skip pruning. A controlled stale test
uses synthetic time and a separate status file. Twenty-five wrapper checks and
five integration checks passed in Windows PowerShell 5.1. Installation and the
controlled visible warning are user-verified. Automatic server-hook execution
and the PC four-hour repeat are now user-verified as recorded above.
The source runs local retention only after successful retrieval and reports
retention failure distinctly. Eighteen simulated wrapper checks, seven retention
checks and five wrapper/real-retention fixture checks passed in PowerShell 5.1.
The integrated test's generated script was blocked in sandbox temp; the same test
passed outside the sandbox without policy changes. Local scheduled retention now
also has the later automatic-repeat evidence recorded in Steps 190–196.
Twelve earlier simulated retrieval checks and
fourteen wrapper checks passed in Windows PowerShell 5.1. Nine earlier simulated
preview checks passed. The policy keeps the latest
verified pair for each of the seven newest available UTC days, protects the
initial restore backup and leaves unpaired/unmanaged files untouched. Local
enforcement has been applied and integrated. Coordinate server/local retention before
pruning so local deletion does not cause repeated re-downloads. The prepared
retriever selects seven daily points from remote manifests before downloading
archives; this selection update now has the live verification above.
At the earlier preparation checkpoint, retention, freshness and recurring
execution were pending. Steps 167–196 supersede that status with bounded
implementation and user-reported execution evidence.

Earlier documentation interlude: the user requested an intervening update to
the Drive specification framework and review of its sibling references. That Word
file was updated in place and read back after a ten-page layout check.
The December 10 documentation task additionally created a reconciled repository
specification and dated Drive snapshot, corrected relevant reference files and
organized the former empty Failure Log as an index within a Failure Logs folder
with retrospective Draw Off entries. It did not change application code or deploy
anything. Repository documentation changes are local and uncommitted at this point.
This was a one-time drill, not scheduled backups/retention, measured recovery
point/time, independent fresh-machine recovery, or a full security audit. Private
configuration and pending spool need a separate recovery policy; completed-history
backup and GitHub source retrieval do not cover those assets. Preserve live rooms;
no new agent remote command, database query, service restart or dump occurred in
this documentation update. Do not repeat completed setup steps.

### Recovery and authorized current work

December 7 inspection: one Collective worktree on unborn main, zero tracked files,
111 nonignored untracked files and no Git remote. Git contains 7,101 blobs and 32
trees, including repository-shaped trees with 110/108 paths. These may support
partial recovery; no commit or tested independent source backup existed at that
inspection. Limited searches found no other checkout or named source archive;
that is not proof no backup exists elsewhere. Preserve unreachable objects.

The user approved the recovery/documentation proposals. Local initial commit
`9dadb46078cad0f6f1b4cce75caecd5a65fcb730` now contains 113 reviewed files. The
staged path/content review excluded private runtime material; URL matches were a
placeholder and a synthetic test fixture. This is a focused review, not proof
that all possible secret formats or security defects have been eliminated.

On December 7 an isolated `git clone --no-local` restored that commit, verified
all 113 checkout files against Git blob hashes, confirmed clean status and absent
private/generated runtime files, and passed six dependency-free preflight tests.
The temporary checkout was removed. No dependency install, application build,
browser run, database access or remote administration was performed. The first
sandboxed clone failed; the successful retry ran outside the sandbox. Windows
read-only Git pack files required explicit temporary-directory cleanup, which
completed. No original Git objects were pruned.

The user authorized a private GitHub source backup on December 9. The repository
https://github.com/Duonye/draw-off was created and its private visibility verified
through authenticated metadata. `origin` uses its HTTPS Git URL and main tracks
origin/main. The two reviewed commits were pushed without public publication.

An isolated clone from GitHub retrieved commit
`8694ac1d4dcd91b147762d02cb9801ecb43de0c1` and both commits. All 113 source files
matched their Git blob hashes; checkout status was clean and private/runtime files
were absent. The disposable checkout was removed. This establishes an independent
remote source copy and tested source retrieval, not database/VPS restoration,
production deployment or a guarantee that the current unpushed working tree is
backed up. Push verified milestones to keep the remote current. Protect account
access and maintain recovery options; private visibility does not permit secrets.

The first push triggered Project checks on GitHub, which completed successfully
for commit 8694ac1 on December 9. Consult
[verification](verification.md) for observed run evidence rather than treating a
prepared workflow or an in-progress run as success. The following documentation
commit records remote setup/retrieval and is pushed separately.

The remote-backup work did not change application behavior, firewall, SSH or VPS
services. The subsequently resumed manual deployment checkpoint is recorded above. Public source publication and database/VPS
restoration remain separate decisions/evidence. Downloads source documents remain
historical snapshots, with the December 7 correction/handoff companion. Do not
import private Coherence standing details or business-plan tasks into source.

### Local inspected versions

Node 22.22.0, npm 10.9.4, React 19.3.1, Vite 8.3.6, Tailwind 4.3.5, Socket.IO
4.8.4, Prisma/client/PostgreSQL adapter 7.10.1 and pg 8.23.1. TypeScript is 6.0.3
for web and 7.0.2 for server/shared. These were read from the local installed/locked
packages on December 7, not from the VPS. The backend uses Node HTTP, not Express.

## Historical development evidence

The dated narrative below preserves prior scope and evidence; its historical
"next" or "current" statements do not override the checkpoint above.

Project plan: complete a playable Draw Off! game.
Roadmap: A Lobby → B Drawing → C Guessing → D Voting/scoring → E Persistence →
F Quality/security → G Deployment.

The relocation is a maintenance task interrupting Phase D's creativity-voting
prerequisite. Voting implementation and automated checks passed before the move;
the requested three-player browser verification subsequently passed all five
user-reported checks. Voting was then increased to 45 seconds. Current work returns
to Phase C host adjudication, which passed the reported browser scenarios. The
user confirmed the 45-second voting countdown. The agent verified round scoring,
refresh recovery and synchronized advancement to round two in a three-player
browser session on November 30, 2026. Five normal rounds, cumulative scores and
finished-room restoration are covered by server tests. The user subsequently
approved repeated sudden death for ties, including a guessing-only exception for
two-player extra rounds. That implementation passes 94 tests and build/static
checks. Browser tooling subsequently recovered, and an accelerated two-player
browser run verified five normal rounds, repeated sudden death, a 2–0 guessing-only
win and finished-game refresh restoration. Two subsequent three-player browser
games verified active-round contender forfeiture and a no-eligible-contender
ending, including refresh recovery. See the documented scenario and timing limits.
See [Sudden death](sudden-death.md).
See [Round advancement](round-advancement.md) for verification limits and next work.
The next hardening step fixed missing acknowledgement callbacks on room events
and added a real Socket.IO transport regression. All 95 tests, builds, type checks
and lint passed; see [Network reliability](network-reliability.md). One damaged
installed compiler declaration was restored from the exact lockfile-verified
package, without changing dependency versions.
The subsequent Phase F reliability step guards browser session-storage failures,
keeps the active session in memory when persistence fails, and displays a storage
warning across screens. Clearing a session invalidates memory even if storage or
draft cleanup fails. All 102 tests and the same build/static checks passed on
December 1, 2026. Storage faults were simulated in unit tests; the warning's actual
browser rendering remains unverified. See [Network reliability](network-reliability.md).
The following Phase F step adds per-connection Socket.IO request budgets before
application handlers: a 40-request burst with 20 requests replenished per second.
Excess acknowledged requests receive a fixed retry error without mutation or
disconnection. Unit and real-transport regression checks bring the passing suite
to 105 tests; builds, server type checking and frontend lint also passed. This is
not a substitute for connection-level or distributed production abuse protection.
The next Phase F step makes acknowledged Leave Room retries succeed after an
already-completed departure, allowing existing client cleanup to recover from a
lost success acknowledgement. The real transport regression verifies repeated
departures and rejection of departed credentials. All 105 tests and server
type/build checks passed. Actual packet loss and browser navigation were not
tested in this step.
Identical create/join retries on the same live connection now recover the original
credentials and player with fresh room/private state. Changed requests remain
rejected and leaving clears the retry record. All 105 tests and server type/build
checks passed. Recovery after losing the initial connection before receiving any
credentials remains separate work. Client entry pending/navigation guards were
subsequently added: forms disable inputs, submission and Back until success,
rejection or timeout; a synchronous guard prevents duplicate emissions before
rerender. The web build and lint passed. Browser interaction and timeout behavior
were not exercised in this frontend step.
The following verification pass expanded real Socket.IO coverage for public
credential privacy, all eight game-action authorization boundaries, invalid
reconnection and unchanged room membership/state after rejection. All 19 web
tests, the web build and lint passed. No application behavior changed and no
browser interaction was tested in this pass.
Repository sharing hygiene was then corrected by adding a root `.gitignore`.
Dependencies, workspace build output, coverage, TypeScript build metadata, logs
and local `.env` configuration are excluded; environment examples remain eligible
for version control. Git checks verified ten ignored paths and six retained
source/config/example paths. No files were deleted, staged or committed. These
patterns prevent common accidental additions; they are not a credential audit.
On December 3, 2026, root build ordering was corrected to shared → server → web.
Both apps consume the shared package's generated JavaScript/declarations, so npm's
previous workspace enumeration could build apps against missing or stale output.
Root `npm test` now builds shared contracts through `pretest`; direct workspace
commands still require shared output to exist. Verification temporarily backed up
the two shared entry files: shared output regenerated and the server built, then
the web compiler exited with Windows process code `3221225477` without a source
diagnostic. An unchanged full root build retry passed, followed by all 105 tests.
Probe backups were cleaned up. This checks dependency ordering, not a fresh npm
installation or a fully empty build tree. The native process crash remains
unexplained; the same code was previously observed during lint.

On December 3, 2026, isolated browser verification on ports 3011/5181 confirmed
single-click room creation, a recoverable "Room not found" join error followed by
successful entry, two Connected players without duplication, guest refresh
restoration, intentional guest departure updating the host back to one player
with Start disabled, and both players remaining home after leave plus refresh.
The disposable room was closed and verification tabs/servers were cleaned up.
An initial native double-click creation attempt unexpectedly returned to home;
its cause was not established and it is not recorded as a passing duplicate-click
test. Pending-state appearance, timeout behavior, storage failures and actual
lost acknowledgements were not verified in this browser run. No application code
changed. The browser helper required an empty placeholder at the obsolete
Personal workspace path; the repository remains in Collective.

Focused reproduction subsequently confirmed the creation double-click issue via
both native and DOM-targeted input. At 1280×720, Create Room's centre (about
640,561) overlapped the newly rendered lobby's Leave Room button. Server logs
showed creation immediately followed by intentional departure; a single-click
control remained in the lobby.

The approved fix adds `LeaveRoomButton.tsx`, a shared native modal dialog used by
lobby, gameplay and results. Leave Room now requests confirmation; only Confirm
leave invokes the existing departure callback. Stay in room receives initial
focus, Enter on that default keeps membership, Escape cancels, and native dialog
behavior contains focus and restores it after closing. Button's props now support
React 19's ref forwarding to focus the safe action.

The web build and lint passed. Browser verification confirmed that a DOM-targeted
Create Room double-click opens confirmation without leaving, Stay and refresh
retain the same room, Escape/Enter cancel, a Leave Room double-click does not
depart, and explicit confirmation returns home and remains home after refresh.
No browser console errors were captured. A native double-click automation attempt
encountered a target-check error, so the successful regression uses the DOM-targeted
method that reproduced the original defect. The reusable component's gameplay and
results placements were built/type-checked but not separately exercised in-browser.
Disposable room, tab and verification servers were cleaned up. No backend or
gameplay rules changed. These checks resolve the previously unexplained observation
at the tested viewport; responsive sizes have not been exhaustively tested.
Classification does not change this
sequence or authorize unrelated implementation.

Relocation completed: repository contents and Git metadata are at the Collective
location. All three npm workspace junctions were recreated against this root.
Reopen the repository in Codex and terminals at the new location before resuming.

