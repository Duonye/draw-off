# Gallery and guessing assignments

Current-reference note — December 7, 2026: this feature document preserves its
historical scope and dated verification. Earlier "current", "next", "pending" or
"outside scope" statements are not the overall project status. Use
[product rules](product-rules.md), [current status](project-context.md) and
[verification](verification.md) for reconciled behavior and evidence limits.

Approved scope for the gallery foundation. Private free-text answers and the
45-second guessing window now build on this foundation; see [Guessing](guessing.md).

## Reveal and privacy

- At drawing completion, all finalized drawings in the frozen roster appear
  together as numbered gallery entries. Missing artwork has a placeholder.
- Entries contain only opaque drawing IDs and image data. Prompts, credentials,
  ownership mappings, and guessing assignments are not gallery fields.
- Each authenticated member receives their own assigned drawing ID privately.
  Public room snapshots continue to contain no artwork or prompts.
- Gallery data is not available during drawing or to nonmembers.

## Roster and assignments

- Freeze the current room roster at drawing completion. Include temporarily
  disconnected members still retained by the grace period; exclude members
  already removed through departure or expiry.
- Freeze gallery images and assignments at that point. Later departure or expiry
  does not reshuffle that round's entries or assignments.
- With at least two participants, every player is assigned one other player's
  drawing and every drawing has exactly one assigned guesser.
- Use a cyclic offset based on the round number and stable roster order.
  For an unchanged roster, each player visits every opponent before repeating.
  With two players, their only opponent repeats each round. Changed rosters
  do not carry a cross-roster no-repeat guarantee.
- Missing artwork keeps its slot; its assigned guesser is not redirected.
- With fewer than two participants, show the gallery without assignments and
  explain that there are not enough players. Do not assign a player to themself.

## Restoration and next boundary

- Refresh and authenticated reconnection restore the same drawing IDs, gallery
  snapshot, and private assignment. They do not regenerate assignments.
- Current gameplay stops at scored round results after host review. Later rounds and their roster
  transitions remain unimplemented; rotation is covered by assignment tests.
- Internal answer evaluation and [voting](creativity-voting.md) are implemented;
  [host adjudication](host-review-scope.md) and [round results](round-scoring-scope.md)
  are also implemented. Later rounds and final game results remain future work.
  See [Answer evaluation](answer-evaluation.md).
