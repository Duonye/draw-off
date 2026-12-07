# Five normal rounds and host advancement

Current-reference note — December 7, 2026: this feature document preserves its
historical scope and dated verification. Earlier "current", "next", "pending" or
"outside scope" statements are not the overall project status. Use
[product rules](product-rules.md), [current status](project-context.md) and
[verification](verification.md) for reconciled behavior and evidence limits.

The user authorized continued development with minimal routine approval pauses.
The user initially deferred tie-breaker rules rather than declare joint winners,
then approved the separately implemented [sudden-death rules](sudden-death.md).

## Behavior

- The current host can start the next round from finalized round results.
- Require at least two connected members and all remaining members connected,
  following the existing lobby connection rule. Departed/expired members do not
  enter the next roster; new midgame joins remain prohibited.
- The request includes the results round number. An identical retry returns the
  current round without skipping ahead. Requests for stale rounds cannot mutate
  drawing, guesses, votes, review or the score ledger in the next round.
- Each round receives fresh prompt assignments, blank drawing/checkpoint state,
  guessing/voting/review state and its own 90/45/45-second deadlines.
- Retain the room ledger and historical player names. Cumulative totals include
  all scored rounds, and departed participants retain previously earned points.
- With an unchanged roster, cyclic guess assignments rotate between opponents.
  With a changed roster, rotation uses the new roster and current round number;
  no cross-roster no-repeat guarantee is claimed. Prompt text can repeat across
  rounds, consistent with the existing prompt policy.
- After scoring round five, a unique top scorer wins. Tied leaders enter the
  separately approved sudden-death flow; extra rounds are explicitly labelled
  sudden death and only the original contenders remain eligible to win.
- Reconnect/refresh can restore round five's results in a finished room. There
  is no automatic restart, rematch or database persistence yet.

## Verification

State tests execute all five complete drawing → guessing → voting → review →
scoring cycles, verify cumulative totals and assignments, retry safety, stale
writes, final status/restoration, connectivity gating and changed rosters with
host succession. The full suite currently has 87 passing tests; shared/server/web
builds, server type checking and web lint passed.

On November 30, 2026, the agent completed one real-time three-player browser round:
automatic correct guess, reviewed partial and incorrect guesses, three locked
votes, host review and result reveal. The leaderboard matched the planned totals:
Loop Host 4 (2 guessing + 0 drawing + 2 votes), Loop Guest 4 (1 + 2 + 1),
Loop Third 1 (0 + 1 + 0), with ranks 1, 1 and 3. Results restored unchanged after
refresh. Only the host had the next-round control; guests waited.

Starting round two synchronized all three browsers to fresh prompts and blank
drawing state with a 90-second deadline. Refresh preserved round two and its
remaining time. No console errors were captured in the three verification tabs.
At that point, five complete rounds and finished-room restoration were covered
only by server-time simulations. A subsequent accelerated two-player browser run
verified five normal rounds, repeated sudden death, a unique winner and refreshed
final standings; see [Sudden death](sudden-death.md) for limits and evidence.
Test players left and temporary verification tabs closed.

## Environment continuity

Browser tooling initially referenced the removed Personal workspace directory.
An empty directory placeholder was recreated there solely to let the tooling
start. The repository and all code remain at the Collective location; no source,
Git metadata or dependency copy was recreated under Personal.

## Next

Tie-breaker rules are now approved and implemented. Verify the new sudden-death
browser flow; broader full-game browser coverage and final-game
highlights/history can follow without changing the approved normal-round rules.
