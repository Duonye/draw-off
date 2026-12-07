# Network and session boundary hardening

Current-reference note — December 7, 2026: this feature document preserves its
historical scope and dated verification. Earlier "current", "next", "pending" or
"outside scope" statements are not the overall project status. Use
[product rules](product-rules.md), [current status](project-context.md) and
[verification](verification.md) for reconciled behavior and evidence limits.

## Missing room acknowledgements

The create, join, reconnect and leave handlers previously invoked their callback
without checking whether a client supplied an acknowledgement function. Missing
callbacks could cause an exception; the create/join/reconnect catch paths then
attempted to invoke the same missing callback again. Leave had no catch boundary.
These paths could also mutate membership before failing.

All four handlers now return before validation or mutation when the callback is
not a function, matching the existing drawing, guessing, voting and review event
boundaries. Properly acknowledged requests keep their existing behavior and error
responses. This does not add an acknowledgement-free room protocol.

## Real transport regression

`apps/web/test/serverTransport.test.ts` starts a disposable backend on an
OS-selected local port and connects real Socket.IO clients using the frontend's
existing dependency. It is included in the web workspace's test command.

The test verifies:

- Missing create/join acknowledgements create no phantom room/player.
- Missing leave acknowledgement does not remove membership.
- Missing reconnect acknowledgement does not supersede the active connection.
- Valid reconnect replaces the old socket while preserving logical identity and
  player count. Valid leave removes membership.
- Malformed requests with valid acknowledgements receive errors, and the health
  endpoint remains available afterward.

Before the fix, the test failed when the first malformed create disconnected the
socket. After the guards were added, the real transport sequence passed. Child
server output is not printed, and assertions avoid exposing session credentials.
All test sockets and the disposable server are cleaned up.

## Verification and environment repair

The full suite passed **95 tests**: 83 server state/calculation tests and 12 web
tests, including the new transport check. Shared/server/web builds, server type
checking and frontend lint passed. No browser UI behavior changed in this step.

During verification, the installed TypeScript 7.0.2 platform package had a damaged
character in `lib.dom.d.ts`. Its archive was retrieved using the exact lockfile
URL and checked against the lockfile integrity. Hash comparison identified one
differing installed file, which was restored. Compiler checks then passed. No
dependency version or lockfile changes were required. The cause of the local
file damage was not determined.

## Progress and limits

Project plan: playable Draw Off! → roadmap A–G → Phase F reliability/hardening
applied to the existing game loop. This closes one confirmed transport-boundary
defect; it is not a claim of comprehensive security or production readiness.
Broader abuse protection, payload/error boundaries,
persistence and deployment remain separate work.

## Browser session-storage failures

Session reads previously accessed storage outside a catch boundary. Writes and
removal could also throw inside successful room callbacks, interrupting client
navigation even though the server had already changed membership.

`apps/web/src/lib/guestSessionStore.ts` now maintains an authoritative in-memory
session for the lifetime of this tab's application runtime. Storage access is
guarded, including the browser storage getter. Failed writes preserve credentials
in memory for reconnects and private-event identity checks. Clearing invalidates
memory before attempting persisted-session and drawing-draft cleanup, so failed
cleanup cannot revive the session in the same runtime. Returned copies prevent
callers from accidentally changing the cached credentials.

The existing `guestSession.ts` API delegates to this store. Saved data contains
only room code, player ID and session token; restored records are validated.
`SessionStorageNotice.tsx`, mounted above the game in `App.tsx`, subscribes to
storage warnings across all screens. Warning text contains no credentials.

Blocked storage cannot provide durable refresh recovery. If removal fails, stale
data may remain on disk and be retried after a full reload; the server still
validates credentials and membership. The in-memory fallback does not change the
60-second server grace period or provide persistence across reloads.

Seven new store tests cover normal refresh restoration, credential-only storage,
blocked access, quota failure over older credentials, failed removal, malformed
records, draft-cleanup failures, and warning recovery/subscriptions. On December 1,
2026, all **102 tests** passed (83 server, 19 web), along with shared/server/web
builds, server type checking and frontend lint. Browser storage failures were
simulated at the storage boundary; the rendered warning and actual browser fault
modes have not been manually verified in this step.

## Per-connection request budget

Socket.IO packet middleware now checks a per-connection token bucket before
dispatching application handlers. Previously, room requests and rejected drawing
requests had no general frequency limit; the existing checkpoint interval only
limited updates following accepted artwork. Content validation remains necessary
and is unchanged.

The server allows 40 immediately available requests and replenishes 20 per second,
capped at 40. These are infrastructure defaults, not gameplay timing rules. The
normal UI sends checkpoints roughly once per second and disables duplicate
submissions, leaving room for reconnect and acknowledgement retries. The limiter
uses a monotonic clock and allocates no cleanup timers or global client map.

Excess packets do not reach game handlers. A supplied acknowledgement receives
`success: false`, `code: rate_limited` and a fixed retry message. Packets without an
acknowledgement are dropped. Existing form error handling displays the error;
drawing uploads already recognize the rate-limited response. The shared guess,
vote and review response unions now include this code. No player credentials or
request payloads are logged by the limiter.

Three deterministic tests cover burst limits, fractional refill, idle caps,
connection independence and clock rollback. The real Socket.IO regression also
sends a 100-request burst, checks explicit rejection without disconnection,
verifies a separate client remains functional, then verifies recovery after
refill. All **105 tests** passed (86 server, 19 web), along with shared/server/web
builds, server type checking and frontend lint on December 1, 2026.

This bounds application-handler work per active socket. It does not prevent
connection churn, coordinate limits across servers, limit HTTP connections, or
avoid the cost of parsing packets before middleware. Distributed abuse controls
and production traffic tuning remain future work. No browser UI behavior was
tested in this step; verification used real Socket.IO clients and unit tests.

## Leave acknowledgement recovery

Previously, a successful `room:leave` removed server membership before replying.
If that acknowledgement did not reach the client, the client retained its lobby
and credentials. Retrying returned an error because membership was already gone,
preventing the normal successful-response cleanup from running.

The transport handler now acknowledges success when the socket has no membership.
An existing membership still follows the normal leave path and broadcasts its
removal once. The acknowledgement-function guard and request budget remain in
front of this check. Unacknowledged requests still do nothing. The underlying
`leaveRoom` function retains its existing validation behavior.

The real Socket.IO regression verifies repeated acknowledged departures, including
the last departure closing a room. It also verifies that departed credentials
cannot reconnect and the remaining host sees only its own membership. This tests
retry semantics; it does not inject actual packet loss or verify browser navigation.
All **105 tests**, server type checking and the server build passed on December 1,
2026. No frontend or shared-contract code changed in this step.

## Create/join acknowledgement retries

An entry operation could also succeed on the server while its acknowledgement
failed to reach the client. An identical retry on the same socket previously
returned "You are already in a room," leaving the client without its credentials.

Each connected socket now retains its last successful entry operation, normalized
name, room code and private credentials. An acknowledged retry of the same kind
and inputs recovers that result only while the socket still has membership and
the player is present in the room. It returns a fresh public snapshot, then sends
current private round/gallery state if a game has already started. It creates no
new player or room and does not repeat membership broadcasts. A different name,
room code or operation follows the existing already-in-room rejection. Leaving
clears the record; disconnected sockets do not share it with new connections.

The real transport regression covers repeated create/join, normalized inputs,
stable credentials and identity, updated player counts, changed-request rejection,
and a fresh identity after leaving and creating again. Assertions compare private
credentials as booleans rather than printing credential values. All **105 tests**,
server type checking and the server build passed on December 1, 2026. This checks
retry semantics, not injected packet loss or browser navigation.

This deliberately covers the same live connection. If the connection disappears
before the initial credentials reach the client, the client cannot yet identify
the earlier successful operation on a new socket. Recovery across that boundary
requires a separate bounded, authenticated request-identity design. Client entry
pending/navigation guards are described below.

## Client entry pending controls

Create Room and Join Room now receive a pending flag owned by `App.tsx`. Both
forms disable inputs, submit and Back while awaiting an acknowledgement, display
the operation in the submit label, and expose `aria-busy` on the form. The submit
handlers also reject keyboard resubmission while pending. App uses a synchronous
ref guard in addition to render state to reject duplicate calls before rerender,
and guards Back navigation at the callback boundary.

The guard starts only after checking that the socket is connected. Both entry
acknowledgement callbacks release it before handling success, rejection or the
existing ten-second timeout. This prevents a pending response from taking the user
back into a lobby after they use the form's Back action. Browser refresh/closing
and connection loss before initial credentials remain outside this guarantee.

The web production build and frontend lint passed on December 1, 2026. React
review checked hook placement, synchronous duplicate prevention, callback release
paths, native disabled controls and propagation through the existing Input/Button
components. No browser interaction or timeout simulation was performed in this
step; the prior 105-test result belongs to the preceding server change.

## Transport authorization and public privacy checks

The real Socket.IO regression now captures the host's actual membership broadcast
when a guest joins and verifies that neither session token nor a `sessionToken`
field appears in that public payload. Credential assertions use booleans so a
failure does not print private values.

A separate unauthenticated socket then attempts start, next round, checkpoint,
drawing submission, guess, vote, review decision and review completion. Forged
room/player identifiers do not confer authority: all requests are rejected. A
reconnection attempt using the host's public player ID and an invalid token is
also rejected. The outsider receives no private round or gallery messages, the
host stays connected, and the room remains in the lobby with two members.

All **19 web tests** (including the expanded real-transport sequence), the web
production build and frontend lint passed on December 1, 2026. No application
behavior changed. Server unit tests were not rerun in this test-only step; their
previous 86-test result remains separate. This is targeted protocol coverage,
not a browser check or a comprehensive security audit.
The first lint invocation exited with Windows process code `3221225477` without
a source diagnostic; an unchanged retry passed. The cause was not established.
