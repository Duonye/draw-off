# Private guessing

Current-reference note — December 7, 2026: this feature document preserves its
historical scope and dated verification. Earlier "current", "next", "pending" or
"outside scope" statements are not the overall project status. Use
[product rules](product-rules.md), [current status](project-context.md) and
[verification](verification.md) for reconciled behavior and evidence limits.

Approved implementation scope: one private free-text guess per player for their
frozen assigned drawing, followed by a locked guessing-complete state.

- The server opens a 45-second window when it finalizes drawing and prepares the
  gallery. The absolute guessing deadline is separate from the drawing deadline.
  If drawing finalization is delayed, the window starts when finalization runs.
- At least two frozen participants are required. Missing assigned artwork is
  unavailable for guessing; assignments are never redirected.
- Authenticated socket membership determines the player, round and assignment.
  Client-supplied player or drawing IDs do not select the recipient.
- Answers are trimmed, nonempty and limited to 200 Unicode code points. A
  successful answer locks immediately. Identical normalized retries succeed;
  replacements fail, including after expiry.
- Only the submitter receives the accepted answer. Public room snapshots and
  galleries contain no answers. Submitting an answer does not broadcast it.
- Refresh and reconnect restore accepted answers, assignments and the remaining
  deadline. Unsubmitted text stays local to the mounted form and is not submitted
  automatically. Lost acknowledgements freeze the form until refresh/reconnect
  resolves the accepted state.
- Early answers do not shorten the window. Disconnects do not pause it. Server
  reads and submissions enforce expiry even if a scheduled callback is delayed.
- Expiry changes pending answers to missing, evaluates them internally, and opens
  creativity voting (or skips it for two-player rounds). Submitted and unavailable
  states remain unchanged. Room deletion cancels timers.
- Internal answer evaluation runs at guessing completion; see
  [Answer evaluation](answer-evaluation.md). [Creativity voting](creativity-voting.md)
  is implemented. The subsequently approved [round-results step](round-scoring-scope.md)
  calculates scores and reveals other prompts/answers to current members only
  after host review finishes. Round advancement and final game results remain
  unimplemented.

## Verification status

Automated room-state tests cover privacy, authorization, locked retries,
restoration, deadline boundaries, missing artwork and insufficient participants.
On November 15, 2026, Daniel reported successful browser checks for countdown
opening, accepted-answer locking and refresh restoration, privacy from the other
player, and expiry blocking unsubmitted answers. Those checks used the former
60-second drawing and 30-second guessing defaults.

The user then approved 90-second drawing and 45-second guessing windows to allow
better expression. Shared settings, interface copy and deadline tests now use
the updated values. The independent 60-second reconnection grace period is
unchanged. The user subsequently confirmed both updated countdowns in the browser.
Existing in-memory rounds retain their already assigned deadlines until the
server restarts or those rooms end.

## Progress

Project plan: complete a playable Draw Off! game.
Roadmap: A Lobby → B Drawing → C Guessing → D Voting/scoring → E Persistence →
F Quality/security → G Deployment.
Current position: Phase C, private guessing and timed completion implemented and
the four reported browser scenarios and updated countdowns verified by the user.
The approved [internal answer evaluation](answer-evaluation.md) is implemented.
The voting-before-review sequence is approved; see the evaluation document.
The trusted-host review policy is also approved, including self-review and review
continuity after host transfer. The partial-credit review rubric is approved.
Partial guesses now have approved +1 rewards for both guesser and artist.
The Phase D voting prerequisite passed all five manually reported browser scenarios.
The user confirmed the updated 45-second voting window. Phase C host adjudication
passed the reported browser scenarios; see [Host review](host-review-scope.md).
Phase D scoring and round results are implemented and await browser verification.
