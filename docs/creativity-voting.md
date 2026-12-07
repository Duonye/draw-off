# Creativity voting

Current-reference note — December 7, 2026: this feature document preserves its
historical scope and dated verification. Earlier "current", "next", "pending" or
"outside scope" statements are not the overall project status. Use
[product rules](product-rules.md), [current status](project-context.md) and
[verification](verification.md) for reconciled behavior and evidence limits.

Approved and implemented: a 45-second server-controlled window after guessing,
one locked private vote, no self-votes or votes for missing artwork, reconnect
restoration, and a voting-complete stopping point. Host review and score
calculation are outside the voting implementation scope. Host review is now
implemented separately; see [Host review](host-review-scope.md).

## Lifecycle and eligibility

- Use the round's existing frozen gallery roster. Three or more frozen
  participants enable voting. With fewer than three, skip voting and mark it
  complete without a voting deadline. Later departures do not change that choice.
- Each participant can choose one other participant's nonmissing frozen drawing.
  The private snapshot supplies eligible opaque drawing IDs without exposing
  other ownership mappings. A player with no eligible artwork is unavailable.
- Only an authenticated, still-current room member can submit. Disconnected and
  superseded sockets cannot submit; the same logical player can reconnect.
- Preserve the frozen gallery, eligible choices, and accepted votes after later
  departures. Do not reshuffle choices or discard a vote when its artist leaves.
- Open a fresh 45-second deadline when guessing completion actually runs. Early
  votes do not shorten the window; disconnects do not pause it.
- At expiry, pending votes become missing. Accepted and unavailable votes remain
  unchanged. If all artwork is missing, the window still ends on its deadline.
- Once votes lock, open private host review. Two-player rounds skip voting and
  open review when guessing completes. No additional voting deadline is created.

## Privacy and reliability

- Derive voter identity and self-vote exclusions from server membership and
  frozen ownership records, ignoring client-supplied identities.
- Keep original prompts, guesses, evaluation results, other votes and vote totals
  out of voting responses. A player continues to see their own prompt/guess.
- A vote acknowledgement returns only that voter's accepted state. Submission
  does not broadcast votes, counts or completion indicators to other players.
- An identical retry succeeds, including after expiry, without adding a second
  vote. A replacement fails once acceptance locks the original choice.
- Reads and submissions enforce deadlines even when timer callbacks are delayed.
  Room deletion cancels timers; stale callbacks cannot restart a completed phase.
- Refresh/reconnect restores the accepted vote and original deadline. Unsubmitted
  selections stay local to the form. A lost acknowledgement freezes submission
  until a fresh snapshot after refresh/reconnect resolves its acceptance.
- After the host finishes resolved review, the approved scoring step awards +1
  per accepted vote to its artist and reveals counts, without individual choices.

## Verification

Automated tests cover eligibility, authorization, malformed requests, wrong round,
self/missing-artwork rejection, locking, retry idempotency, private snapshots,
reconnection, expiry with delayed callbacks, two-player skipping, early votes,
departure stability, and timer cleanup.

The user reported all five requested browser checks passing: voting opened with
the former 30-second countdown, self-drawings were excluded, accepted votes locked
and survived refresh privately, expiry blocked new votes, and other prompts,
guesses and vote totals remained hidden. The user then approved increasing voting
to 45 seconds and subsequently confirmed that countdown in the browser.

## Progress

Project plan: complete a playable Draw Off! game.
Roadmap: A Lobby → B Drawing → C Guessing → D Voting/scoring → E Persistence →
F Quality/security → G Deployment.
Current task: Phase D creativity-voting prerequisite implemented and the five
reported browser scenarios and updated countdown verified by the user. Phase C
host adjudication passed the reported browser scenarios. Phase D round scoring,
public reveal to current members and the leaderboard are implemented and await
browser verification. Round advancement remains unfinished.
