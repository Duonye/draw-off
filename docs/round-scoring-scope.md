# Phase D round scoring and results

Current-reference note — December 7, 2026: this feature document preserves its
historical scope and dated verification. Earlier "current", "next", "pending" or
"outside scope" statements are not the overall project status. Use
[product rules](product-rules.md), [current status](project-context.md) and
[verification](verification.md) for reconciled behavior and evidence limits.

Status: approved, implemented, and verified in a three-player browser round.
See [Round advancement](round-advancement.md) for the observed arithmetic and
refresh/transition evidence.

## Confirmed foundation

The server already stores frozen gallery owners/assignments, accepted guesses,
automatic evaluations, locked host decisions with reviewer IDs, accepted votes,
and names retained after departure. The implementation now adds a room-owned
round ledger, result contracts and a leaderboard. The host's finish-review
operation finalizes scoring after every ambiguous answer is decided.

## Implemented scope

- Finalize one immutable score/result record when the current host finishes
  resolved review. An empty queue follows the same finish operation. Review,
  scoring and result availability transition together on the server.
- Use automatic correct results directly; use the locked host decision for each
  needs-review result. Reject incomplete review rather than treating it as zero.
- For correct guesses, award +2 to the guesser and +2 to the drawing's artist.
  For partial guesses, award +1 to each. Incorrect, missing and unavailable
  guesses award zero to both for that interaction.
- Award +1 to the artist for each accepted creativity vote. Count no vote for
  pending/missing/unavailable/skipped states. Two-player rounds have no voting
  bonus. Equal vote counts receive equal bonuses; there is no extra tie award.
- Resolve identities and drawing targets only from frozen server records. A
  player's absent drawing does not cancel points earned from their own guess.
- Score frozen round participants, including those who departed after the roster
  froze; retain their drawings, names and accepted contributions. Mark departed
  participants in the results instead of silently dropping or redistributing
  their points.
- Retain finalized round records in a room-owned ledger and derive cumulative
  totals from them. Retries, refreshes, host transfers and repeated finish requests
  must not award points twice. No client-supplied score is accepted.
- Show per-player guessing points, drawing points, creativity bonus, round total
  and cumulative total. Rank the cumulative leaderboard by total points, with
  equal totals sharing a rank. A stable display order is not a tie-breaker and
  does not select a game winner.
- After scoring finalizes, reveal each drawing, original prompt, artist, submitted
  guess/guesser, outcome, awarded points and whether it was automatically accepted
  or host-reviewed. Attribute host reviews by the stored reviewer identity/name.
  Show vote counts; do not reveal individual voters' choices.
- Deliver the results only to authenticated current room members. Restore the
  same finalized results after refresh/reconnect. Keep results, prompts and other
  guesses unavailable before finalization; never include session credentials.
- Stop at Round results. No next-round control, round advancement, round-five
  winner, tie-breaker, persistence/database or deployment work is included.

## Implementation and checks

`apps/server/src/scoring.ts` calculates outcomes, reward breakdowns, cumulative
totals and shared ranks. `rooms.ts` commits the calculated record to the room's
ledger before exposing the results phase. Finish retries return the existing
record. The private round snapshot delivers a cloned result only to an
authenticated current member. Existing phase-change and reconnect delivery restore
it; public room/gallery snapshots still contain no result record.

`apps/web/src/components/RoundResultsView.tsx` displays the leaderboard and
drawing/guess breakdowns. Points and revealed content are fixed after finalization;
the Left marker reflects current membership at snapshot delivery. Temporarily
disconnected players in their grace period are not marked Left.

Host decisions remain stored separately from automatic evaluations. The scorer
combines them and records attribution in the immutable result. Accepted votes
contribute artist bonuses, but no result field identifies individual voters.
No score/result request accepts client-supplied points.

Automated checks cover automatic and reviewed rewards, partials, independent guessing/drawing
points, multiple votes, missing submissions, two-player skipping, departed
participants, ties, incomplete-review rejection, exactly-once ledger behavior,
refresh/reconnect and pre-results privacy. Shared/server/web builds, server type
checks, lint and the test suite accompany this step. The agent verified round-one
scoring, attribution, shared ranks and restored results in the browser. Later-round
cumulative arithmetic and all five round cycles are covered by server tests;
browser advancement from round one to two is verified separately.

Storage remains in memory. A server restart loses rooms and their ledgers; this
does not introduce database persistence.

## Progress

Project plan: playable Draw Off! → roadmap A–G → Phase C review objective verified
through automated checks and the reported browser scenarios → Phase D scoring
and results: automated checks and a real three-player browser scenario verified.
At that milestone, five normal rounds and advancement were implemented and
tie-breaker rules were pending. Approved repeated sudden death is now implemented;
see [sudden death](sudden-death.md) and the authoritative product rules.
