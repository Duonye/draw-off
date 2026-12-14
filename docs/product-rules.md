# Draw Off! product rules

Authoritative editable product specification, gameplay reconciled December 7,
2026; operational-policy references updated December 10, 2026.
Current user approvals govern intended behavior; code establishes implemented
behavior, and verification establishes only the scenarios actually checked.
Do not silently change a rule to match an exported specification or vice versa.
See [verification](verification.md) and [current status](project-context.md).

## Participation and rounds

- 2–8 guest players; the host also plays. Six-character room codes locate rooms;
  they are not authorization credentials. Names are 2–20 characters and unique
  within the room ignoring case. New participants join only while in the lobby.
- Five normal rounds. The host can start or advance only with at least two
  connected members and no retained disconnected member. This is connection
  eligibility, not a separate player-ready submission system.
- Distinct mixed prompts are privately selected for each round. Prompts may
  repeat across rounds; increasing difficulty is not an approved requirement.
- Drawing lasts 90 seconds, free-text guessing 45 seconds, and voting 45 seconds
  when eligible. Server deadlines govern accepted actions; early submissions do
  not shorten these windows. Refresh/reconnect does not extend them.

## Round lifecycle and privacy

Private prompts → simultaneous drawing → frozen gallery/guess assignments →
private guessing → creativity votes lock → host review → scored results.

Two-player rounds skip voting and enter review after guessing. Review has no
countdown; even an empty queue requires the host to finish it. The host advances
after results. Five normal rounds allocate 15 minutes to timed phases when
voting runs, or 11 minutes 15 seconds for two players, excluding review, waiting,
results and sudden death.

- Drawing tools include pencil, colours, eraser and clear. Explicit submission
  locks accepted artwork; the drawing deadline finalizes the latest accepted
  checkpoint or records a missing drawing. Unsent local strokes are not guaranteed.
- Gallery roster and assignments freeze at drawing completion. Retained grace-
  period members are included; earlier departures/expiry are excluded. Later
  departures do not reshuffle the frozen gallery or its assignments.
- Each participant guesses one other drawing, and each drawing has one assigned
  guesser. Cyclic offsets visit opponents before repeating for an unchanged
  roster; changing rosters have no cross-roster no-repeat guarantee.
- During drawing, artwork remains private. The gallery reveals opaque drawing
  IDs and images without prompt/owner/assignment mappings. Each player receives
  only their own guessing assignment and accepted guess/vote privately.
- One locked creativity vote per eligible player, excluding their own or missing
  artwork. Fewer than three frozen participants skip voting entirely. Other
  prompts, guesses, decisions and vote totals are withheld during voting.
- Automatic normalized complete prompt/alias matches count as correct. Other
  submitted guesses need host review; missing/unavailable answers do not.
- Only the authenticated current host receives the ambiguous-answer review queue
  after votes lock. Self-review is permitted. Correct/partial/incorrect decisions
  lock once accepted; all ambiguous answers must be decided before finalization.
- Results reveal drawings, prompts, artists, guesses, outcomes, reviewer attribution
  and vote counts, but not individual voters' choices. No public payload includes
  raw session/history credentials. A player's own prompt remains in their private
  state; the privacy rule concerns disclosure of other players' content.

## Scoring and endings

| Outcome | Guesser | Artist |
| --- | ---: | ---: |
| Correct | +2 | +2 |
| Partially correct, host-reviewed | +1 | +1 |
| Incorrect, missing or unavailable | 0 | 0 |

Each accepted creativity vote adds +1 to its artist. Equal vote counts earn equal
bonuses; there is no separate tied-vote award. Missing artwork does not cancel
points from the artist's own valid guess. Score frozen gallery participants,
including later departures, and retain earlier players in cumulative standings.

The server finalizes one immutable ledger entry per round; retries cannot score
twice. Cumulative equal scores share a rank. Stable display order is not a winner
selection rule. After round five, a unique leader wins; tied leaders become the
original sudden-death contenders.

All remaining members participate in repeated normal-style extra rounds, but only
eligible original contenders can win. Compare their cumulative totals after each
completed extra round. Continue if tied; no maximum extra-round count is approved.
Two-player extra rounds use guessing points only: correct +2, partial +1, otherwise
0; artist/vote rewards are 0. The frozen extra-round roster determines this mode.

Contender departure/expiry forfeits eligibility; a temporary disconnect does not.
One eligible contender remaining wins by forfeit; none produces no winner. Forfeit
resolution can interrupt an extra round: cancel its timer and retain the last
completed score record without inventing points for unfinished work. See
[sudden death](sudden-death.md) for recorded approvals and scenario evidence.

## Sessions, ownership and persistence boundaries

Logical player ID, private credential, room membership and socket ID are distinct.
Eligible reconnects restore the same member, supersede old socket access and
cancel pending removal. Disconnect grace is 60 seconds. Intentional departure
removes membership immediately and clears the local session. Temporary host
disconnect retains ownership; host departure/expiry transfers to the first
remaining member, who may itself be disconnected. Local transport warnings are
separate from the server-provided per-player connection status.

Active rooms, timers, credentials and ledgers are in process memory. A backend
restart loses active games. Only completed-history archives have database/spool
durability; review [persistence](persistence.md) for supported recovery scenarios.
Individual participant history links are bearer capabilities: forwarding a link
grants access. Only token hashes are persisted; accounts, revocation and expiry
are not implemented. History access does not authorize active-room actions.

## Authoritative implementation references

- `packages/shared/src/index.ts`: product limits/timers; 800×600 PNG drawings,
  maximum data-URL length 700,000 characters, guess length 200 characters and
  checkpoint interval 750 ms. These are not capacity measurements.
- `packages/shared/src/socket-events.ts`: typed event and public/private contracts.
- `apps/server/src/rooms.ts`: state machine, authorization, lifecycle and deadlines.
- `apps/server/src/prompts.ts`, `guessingAssignments.ts`, `answerEvaluation.ts` and
  `scoring.ts`: prompt selection, assignment, evaluation and rewards.
- `apps/web/src/App.tsx`: session/transport restoration and client event handling.

## Provenance and unresolved targets

The December 6 Word specification and longer PDF are explanatory snapshots
reconstructed in another chat from earlier context and this project's status
report. Their review-before-voting lifecycle conflicts with the approved order
above. They are not later approvals. The reusable framework is optional guidance;
small projects may combine documents. DeepSeek's analysis is another interpretation,
not independent verification. Proposed FR/NFR identifiers remain proposed labels.
Retrospective architectural rationales must not be presented as verbatim original
decision records. No source document becomes authoritative merely by being longer.

Daily database backups, seven daily recovery points and PC off-server retrieval
are approved policy; scheduling, retention enforcement and independent key recovery
have bounded user-reported verification. The approximate 24-hour off-server recovery-point target depends
on successful backups/retrieval and PC availability. See the
[project specification](project-specification.md) and current checkpoint.
Release targets for concurrent rooms, latency, availability, operational budget
and recovery time still need explicit agreement and measurement.
The eight-player room limit and chosen VPS size do not establish deployment
capacity. Proposed starting workload: one eight-player room; proposed P95 event
acknowledgement target: 500 ms. Neither is an approved or demonstrated service
guarantee. Set backup/recovery targets with a tested restoration procedure.
