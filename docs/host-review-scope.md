# Phase C host-review implementation

Current-reference note — December 7, 2026: this feature document preserves its
historical scope and dated verification. Earlier "current", "next", "pending" or
"outside scope" statements are not the overall project status. Use
[product rules](product-rules.md), [current status](project-context.md) and
[verification](verification.md) for reconciled behavior and evidence limits.

Status: approved and implemented after the user confirmed all five voting browser
checks and the updated 45-second countdown. The user subsequently confirmed all
five initial host-review browser checks: review opens after voting, only the host
sees the queue, finishing is blocked while decisions remain, a locked decision
survives refresh, and finishing resolved review shows Review complete to everyone.
The user also confirmed the intentional host-departure scenario: the new host
receives the queue, the completed decision stays locked, the remaining guest sees
only the waiting message, remaining answers can be resolved and review finished,
and the departed host returns home.
The user subsequently confirmed all five temporary-disconnect/recovery checks
and all five grace-expiry checks: review waits during the grace period, restores
to the same host within it, transfers after expiry, preserves locked decisions,
keeps the remaining guest's queue private, rejects the former host's expired
session, and lets the new host finish.

## Implemented behavior

- After voting locks, open host review. Two-player rounds skip voting and open
  review when guessing ends. No prompt or answer review is available beforehand.
- Only the authenticated current host receives the review queue: frozen drawing,
  original prompt, submitted guess, and artist/guesser names needed to judge it.
  Include only answers whose automatic evaluation is needs-review.
- The host selects correct, partially correct, or incorrect using the approved
  rubric. The host may review their own guess and guesses about their drawing.
- Accept one locked decision per ambiguous answer. Identical retries succeed;
  replacements fail. Store the reviewer identity for later result attribution.
- Automatic correct, missing, and unavailable outcomes cannot be changed through
  review. Review decisions do not modify accepted guesses or votes.
- Guests see a waiting message without receiving the queue, prompts, other
  answers, or decisions. Individual decisions do not broadcast review progress.
- Refresh and reconnect restore the queue and completed decisions. During a
  temporary host disconnect, review waits. Follow existing host ownership on
  intentional departure or expiry, preserving completed decisions and delivering
  unresolved work only to the new current host.
- Let the current host finish review only when every ambiguous answer is decided.
  If the queue is empty, finishing is immediately available. No review countdown
  or automatic decision on absent-host timeout is introduced.
- The original review scope stopped at Review complete. The subsequently approved
  [scoring/results step](round-scoring-scope.md) now finalizes scores and reveals
  round results when the host finishes. Before that operation, other prompts and
  answers remain unavailable to guests. Next rounds and final game results remain
  outside the implementation.

## Implementation and verification

Implementation extends shared private round contracts, server review state and membership checks,
phase-change/host-transfer delivery, and the game screen with a private host panel
and guest waiting state. Use frozen ownership/assignment records to identify the
answer; never trust client-supplied reviewers, prompts or outcomes for other items.

Automated tests cover phase gating, current-host authorization, self-review, locked
retries, automatic-outcome protection, completion gating, host transfer,
restoration, frozen departed participants and exclusion of review content from
nonhost responses. Server state tests do not establish live browser delivery of
the queue after a host transfer; the user subsequently verified that delivery in
the intentional-departure and grace-expiry browser scenarios.

## Storage and restoration

- Keep original automatic evaluations intact. Store human decisions separately
  with the ambiguous answer ID and actual reviewer player ID. Scoring will need
  to combine those sources in a separately approved step.
- Snapshot player names when the round starts so departures cannot erase names
  needed to review the frozen drawings and guesses.
- Return copied queue items only in the current host's private round snapshot and
  successful review acknowledgements. A guest's review field is null, including
  after review completion. No public room/gallery field contains the queue.
- Leave and grace-expiry broadcasts refresh private review snapshots so the new
  host receives the queue. Other phases retain their existing membership-update
  behavior, preserving unsubmitted local form state.
- Lost decision/completion acknowledgements freeze the host panel until a fresh
  snapshot on refresh or reconnect resolves the accepted state.
- Completed decisions stay available to the current host during review. Once
  scoring finalizes, all current members receive the separately approved results
  snapshot, with host-review attribution. The private review queue is no longer
  included in that phase.

## Current progress

Project plan: complete a playable Draw Off! game → roadmap A–G → Phase C host
adjudication: implemented, covered by automated checks, and the five initial browser
scenarios and intentional host-departure transfer verified by the user.
Temporary host recovery and grace-expiry transfer were also verified by the user.
The current Phase C host-review objective is complete. Next: the Phase D
round-scoring and results proposal.
Voting remains 45 seconds. Phase D reveal, scoring and leaderboard are now
implemented and await browser verification. Round advancement remains unfinished.
