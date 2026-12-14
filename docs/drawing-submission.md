# Drawing checkpoints and submission

Current-reference note — December 7, 2026: this feature document preserves its
historical scope and dated verification. Earlier "current", "next", "pending" or
"outside scope" statements are not the overall project status. Use
[product rules](product-rules.md), [current status](project-context.md) and
[verification](verification.md) for reconciled behavior and evidence limits.

The drawing stage has one server-owned 90-second deadline. At this document's
initial milestone, gallery, guessing, advancement and scoring were outside scope;
they are now implemented separately. See product rules for the complete flow.

## Ownership and privacy

- The server derives the player and room from authenticated socket membership.
- Each request names the round and a positive drawing revision, not its owner.
- Artwork is stored in the existing in-memory room, separately from public
  room snapshots. During drawing, only its owner receives artwork and submission
  status in acknowledgements and private round restoration. At completion,
  authenticated room members receive the frozen gallery described below.
- A server restart still removes rooms, assignments, and server checkpoints.

## Checkpoints

- Completed strokes and Clear save a local draft and queue a server checkpoint.
- The client keeps only the newest queued snapshot and one upload in flight.
- Checkpoints are throttled; the server independently enforces a 750-millisecond
  minimum interval between accepted checkpoints for each player.
- Images must be valid non-interlaced, 8-bit RGB or RGBA PNGs at 800 by 600 pixels,
  with a data URL of at most 700,000 characters. Server validation checks PNG
  structure, checksums, dimensions, and bounded decompression.
- Revisions increase. Identical checkpoint retries succeed without rewriting;
  conflicting or older revisions are rejected with the owner's current state.
- Server receipt is acknowledged separately from local saving. A failed upload
  keeps the local draft and displays a warning.
- Clear saves a blank local image, rather than deleting local recovery, so a
  refresh before its upload cannot restore an older server checkpoint.

## Submission and recovery

- Submit Drawing sends the current image and locks it only after server acceptance.
- Submission bypasses checkpoint throttling so it can commit the latest image.
- Identical submission retries succeed; later modifications are rejected.
- Submitted server artwork takes precedence over local drafts during restoration.
  Unsubmitted local drafts take precedence over older server checkpoints.
- Editing pauses while restoring, disconnected, submitting, or submitted.
- If submission acknowledgement is lost, editing stays paused until refresh or
  reconnection retrieves authoritative status. No automatic success is assumed.
- Local drafts are tab-scoped; server checkpoints restore for the same authenticated
  player during the existing grace period. There is no cross-device login flow.

## Deadline and finalization

- The host's successful start request assigns prompts and starts round one's
  90-second deadline. Every member receives the same deadline.
- The client estimates remaining time from a server timestamp and monotonic
  elapsed time. A changed client wall clock cannot restart the countdown.
  Display timing is an estimate; network latency can introduce a small delay.
- Refresh and disconnection do not pause or extend the server deadline.
- Early submission locks the image but does not shorten the round, even if all
  players submit early.
- At expiry, the server preserves manual submissions and locks each remaining
  player's latest accepted checkpoint. With no accepted image, it records
  `missing` and presents "No drawing received".
- Requests check the deadline before validation and again before committing
  artwork. A delayed timer callback cannot admit a late image.
- Public reads and authenticated restoration also enforce overdue finalization.
  The completion notification occurs once, with private final artwork sent only
  to its owner.
- Unsent local strokes cannot be submitted retroactively. Final server artwork
  overrides local drafts in the read-only completion view.
- Deleting a room cancels its drawing timer. Timer callbacks also verify that
  they still refer to the same room and round.

## Next boundary

Drawing completion now reveals a frozen gallery and private rotating guessing
assignments. See [Gallery and guessing assignments](gallery-and-assignments.md).
Free-text answers and the guessing timer were not implemented at that milestone;
see [guessing](guessing.md) for their subsequent implementation.
