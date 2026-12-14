# Drawing prompt policy

Current-reference note — December 7, 2026: this feature document preserves its
historical scope and dated verification. Earlier "current", "next", "pending" or
"outside scope" statements are not the overall project status. Use
[product rules](product-rules.md), [current status](project-context.md) and
[verification](verification.md) for reconciled behavior and evidence limits.

Confirmed by the user on November 14, 2026.

- Every player, including the host, receives a different private prompt within a round.
- The server randomly selects prompts from a mixed collection of animals, objects,
  people, activities, and funny scenarios.
- The server stores assignments. Refreshing or reconnecting restores the same
  assignment for the same logical player during the reconnection grace period.
- Public room snapshots and broadcasts never include prompt text or assignments.
  A player receives only their own assignment over their authenticated connection.
- Prompts may repeat across different rounds. Game-wide repetition prevention and
  increasing difficulty have not been approved.
- This policy covers normal rounds. Historical tie-breaker rules require separate
  reconciliation before implementation.

## Current implementation boundary

Starting a game begins round one of five, delivers private prompts, and sets a
shared 90-second server deadline. The canvas provides pencil, colours, eraser,
and immediate clearing while drawing is open.
Drawing is disabled until the private prompt and local room connection are restored.
The bitmap survives temporary disconnection and display resizing while the page
stays mounted. Completed strokes are saved in tab-local session storage under a
room, player, and round key. Refresh recovery waits for the matching private prompt
and image decoding before enabling editing. Clear replaces the saved draft with
a blank image to prevent restoring an older server checkpoint, and
session cleanup removes drawing drafts on intentional departure or expiry.
Storage failures show a warning while leaving drawing usable; cleanup is best
effort when browser storage is unavailable. Unfinished strokes may be lost on
abrupt refresh. This is local recovery, not cross-device or server persistence.
Private, size-limited server checkpoints and explicit locked submissions are now
available; see [Drawing checkpoints and submission](drawing-submission.md).
At the deadline, the server finalizes its latest accepted checkpoints, records
missing drawings, and sends private read-only final states. Refreshing and
disconnecting do not extend the deadline. Finalized images then appear in a
gallery without prompts, with guessing assignments delivered privately.
Private free-text answers and a server-owned 45-second guessing window are
implemented; see [Guessing](guessing.md). [Creativity voting](creativity-voting.md)
follows guessing. Private [host review](host-review-scope.md) follows locked votes;
gameplay currently stops at [scored round results](round-scoring-scope.md).
The server now evaluates complete normalized prompt/alias matches internally;
see [Answer evaluation](answer-evaluation.md). Other submitted answers need review.

## Later decisions

Voting order, review authority, partial-credit criteria and symmetric partial
rewards have been reconciled in the evaluation document. Host adjudication is
verified in the reported browser scenarios. Round scoring and results are now
implemented with selected browser verification recorded in the evidence register.
Tie-breaker rules were subsequently approved and implemented; see
[sudden death](sudden-death.md) for their scope and verification limits.
The current host policy retains ownership during the disconnect grace period and
transfers it after expiry; there are no player Ready toggles, and all remaining
room members must be connected before starting.
