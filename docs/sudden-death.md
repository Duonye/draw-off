# Sudden death and game outcome

Current-reference note — December 7, 2026: this feature document preserves its
historical scope and dated verification. Earlier "current", "next", "pending" or
"outside scope" statements are not the overall project status. Use
[product rules](product-rules.md), [current status](project-context.md) and
[verification](verification.md) for reconciled behavior and evidence limits.

The user approved repeated normal-style sudden-death rounds after a tied fifth
round. All remaining players participate; only the original round-five leaders
can win. A unique cumulative leader among those contenders wins after an extra
round. If contenders remain tied, continue. Departure or session expiry forfeits
eligibility; a temporary disconnect within the grace period does not.

## Two-player correction

During implementation, the equal guesser/artist rewards were shown to produce
identical gains for both players in every two-player round. With voting disabled,
the originally approved sudden-death rules could never break that tie.

The user explicitly approved **guessing points only for two-player sudden death**:
correct +2, partial +1, incorrect/missing/unavailable 0. Drawing rewards are 0 and
voting remains skipped. Normal rounds keep their existing symmetric rewards.
The exception uses the frozen roster for that extra round; a departure after
roster freezing does not retroactively change its scoring mode.

## Implementation

- The server owns a public outcome containing stage, eligible contender IDs and
  winner ID. Clients display that winner instead of inferring it from global rank.
  A non-contender can earn the highest overall score without becoming the winner.
- Preserve the original contender list in room memory. Never replace it with
  later global leaders or admit a new candidate during sudden death.
- All active room members must be connected, with at least two players, before
  the host can start an extra round. Reuse authenticated round-number requests,
  retry protection, frozen assignments, 90/45/45-second windows and host review.
- Extra rounds have explicit sudden-death labels. The results announce contender
  eligibility and identify guessing-only scoring when that exception applies.
- One remaining eligible contender wins by forfeit. No eligible contenders means
  no winner. Contenders who had already departed before round-five results were
  finalized cannot enter sudden death. Completed game outcomes remain final.
- If forfeits resolve the game during an active extra round, cancel its timer,
  stop accepting submissions and show the last completed score record. Do not
  score unfinished artwork or invent zero-score rounds. The current phase can
  refer to an interrupted extra round while the results identify the last scored
  round; the ledger remains authoritative.
- Refresh/reconnect restores the outcome and finalized results. Completed scores
  and contender identities are retained through host transfer. No database or
  rematch implementation is added here.

## Verification

All 94 tests pass, along with shared/server/web builds, server type checking and
frontend lint. Regression cases cover unique normal winners, original contenders,
repeated ties, a higher-scoring non-contender, eventual resolution, two-player
guessing-only scoring, departure/expiry forfeits, no eligible contender, host
succession, replay safety, restoration and cancellation of an unscored extra round.

On November 30, 2026, resetting the browser runtime restored automation. The agent
then verified a complete two-player lifecycle using isolated servers and a 10x
accelerated server clock. Five normal rounds intentionally had no received artwork
or guesses and scored 0–0, exercising missing submissions and advancing all five
rounds. Both clients then showed the original contenders and the host-only
sudden-death start control.

The first extra round also tied, leaving another extra round available. In the
second extra round, the guest submitted artwork for "A teapot" and the host
submitted that exact guess. The other drawing was missing. Finishing review
produced a 2–0 win: +2 guessing points, +0 artist points and no voting bonus.
Both clients showed the same named winner and no next-round control. Refreshing
both clients restored the same finished game and totals. No console errors were
captured in the two verification tabs. Test players left and their tabs closed.

Evidence: `sudden-death-winner-verified.jpg` in this chat's visualization folder.
This verifies the two-player ending UI and lifecycle under accelerated time;
it does not establish real-time duration accuracy. A subsequent browser run covered
the multiplayer cases below. Higher-scoring non-contender and grace-expiry ending
behavior remain covered by server tests, without new browser coverage here.
Prior real-time scoring and deadline
evidence remains separate. Temporary servers and clock overrides are removed;
production timers and npm scripts are unchanged.

### Multiplayer ending checks

On November 30, 2026, two additional three-player games were verified in isolated
servers with the same 10x accelerated test clock. Four empty rounds scored zero;
in round five, one submitted drawing and one exact correct guess established two
leaders at 2 points each, ahead of an observer at 0. Votes were left unsubmitted
so the intended tie was preserved.

- **Active-round forfeit:** after starting sudden death, the original host/contender
  intentionally left. Both remaining clients immediately showed the other
  contender as winner with 2 points. The left participant stayed in the standings,
  the observer was not promoted, and no points were awarded for the interrupted
  extra round. Refresh preserved the winner and fifth-round score record.
- **No eligible contender:** in a separate game, both prospective tied leaders
  left after fifth-round submissions locked but before the host finished review.
  Host authority transferred twice, letting the remaining observer finish the
  empty review queue. Final standings explicitly declared no winner, retained the
  departed leaders' 2-point totals and left the observer at 0. Refresh restored
  the same no-winner outcome, with no next-round control.
- All three tabs reported zero captured console errors. Test players left, tabs
  closed, and temporary servers/clock overrides were removed. No production code
  changes were required by these checks.

Evidence: `contender-forfeit-verified.jpg` and `no-winner-verified.jpg` in this
chat's visualization folder. These remain scenario-specific accelerated-clock
checks, not a claim of exhaustive multiplayer reliability or production timing.

## Progress

Project plan: playable Draw Off! → roadmap A–G → Phase D five-round scoring and
tie resolution implemented, with two-player resolution, a three-player contender
forfeit and a no-winner ending verified in the browser under accelerated time.
Next: broader network/session and full-game reliability coverage. Persistence and
deployment remain future phases.
