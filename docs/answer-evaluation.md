# Phase C: internal answer evaluation

Current-reference note — December 7, 2026: this feature document preserves its
historical scope and dated verification. Earlier "current", "next", "pending" or
"outside scope" statements are not the overall project status. Use
[product rules](product-rules.md), [current status](project-context.md) and
[verification](verification.md) for reconciled behavior and evidence limits.

Status: approved and implemented on November 15, 2026.

## Existing requirements and evidence

The supplied historical rules call for automatic evaluation of clearly equivalent
free-text answers, partial credit, and host review of ambiguous answers. Current
code stores prompts and accepted guesses privately. The server prompt collection
in `apps/server/src/prompts.ts` now defines canonical text and explicit aliases.
Gameplay still stops at guessing complete; evaluations remain internal.

The historical specification also conflicts on whether prompts appear before
creativity voting. Its detailed voting mechanics explicitly keep prompts hidden
until votes lock. A review screen revealing prompts now would make that ordering
impossible to preserve, especially for the participating host.

## Implemented scope

The server-only, deterministic evaluation foundation operates without revealing answers,
awarding points, adding a review screen, or advancing gameplay.

- Store explicit equivalent-answer aliases in prompt definitions while
  preserving the current prompt-selection and private-delivery behavior.
- Compare the whole answer after Unicode NFC normalization, lowercase conversion,
  trimming and collapsing whitespace. Ignore terminal sentence punctuation only;
  preserve internal punctuation, word order, negation and extra words.
- A normalized match to the complete prompt or one of its explicit aliases is
  `correct`. A nonmatching submitted answer is `needs-review`, not automatically
  incorrect or partially correct.
- Keep `missing` (no accepted guess) and `unavailable` (no assigned artwork)
  distinct from submitted answers needing review. Neither can be auto-correct.
- Evaluate against the frozen assigned drawing's actual owner and prompt using
  server records. Never trust a client-selected prompt, artist or target.
- Keep evaluations internal. Tests cover exact matches, aliases, negation, incomplete
  descriptions, empty/missing submissions and unavailable artwork with tests.

For example, `A DINOSAUR RIDING A BICYCLE!` matches that complete prompt.
`A dinosaur riding a bike` matches only if that explicit equivalent alias is
registered. `A dinosaur` and `A dinosaur not riding a bicycle` need review.
Conservative matching avoids guessing what a player meant; it leaves more work
for human review but avoids silently awarding correctness to keyword matches.

The initial aliases are deliberately limited to five complete equivalents:
dinosaur riding a bicycle/bike, octopus playing the drums/drums,
sailboat/sailing boat, musician playing a guitar/guitar, and robot walking a
tiny/very small dog. Other reasonable paraphrases remain eligible for review.

Evaluations are created once when guessing completes, after pending answers become
missing, and before the completion notification. Frozen drawing owners and their
prompts remain available even after departure. With no guessing assignment, the
stored evaluation is unavailable. Results contain the assigned drawing ID, owner
ID and category; no points are awarded. A server-only inspection helper returns
copies for internal checks; it has no socket event or HTTP endpoint.

## Approved round order

The user approved this sequence on November 15, 2026: drawing → locked guesses →
creativity voting with other players' prompts hidden → locked votes → host review
of ambiguous guesses → reveal and scoring. In two-player games, skip creativity
voting and proceed directly to review. This approval establishes sequence only;
the sequence decision alone did not authorize voting or review implementation.
The user subsequently approved the [voting scope](creativity-voting.md), which is
implemented. The user subsequently approved the
[host-review scope](host-review-scope.md), which is now implemented.

## Approved guess and artist rewards

The user approved symmetric rewards for partial guesses:

| Outcome | Guesser | Artist |
| --- | ---: | ---: |
| Correct | +2 | +2 |
| Partially correct | +1 | +1 |
| Incorrect, missing or unavailable | 0 | 0 |

Creativity votes remain a separate bonus. This decision approves the reward rule;
it does not implement score calculation or authorize unrelated scoring changes.

## Approved host-review authority

The user approved a trusted-host model on November 15, 2026:

- The current host reviews all ambiguous guesses, including their own and guesses
  about their drawing. Automatic correct matches remain unchanged.
- During temporary host disconnection, review waits for reconnection. Intentional
  departure or grace-period expiry transfers unresolved reviews to the new host,
  following the existing room ownership lifecycle.
- Completed review decisions survive host transfer.
- Final results identify host-reviewed decisions so participants can see them.

This model relies on host honesty and permits self-favouring decisions. It supports
two-player games without a separate reviewer. Approval establishes this policy;
review implementation is documented separately in the approved host-review scope.

## Approved partial-credit rubric

The user approved these categories on November 15, 2026, for host review of
answers marked needs-review:

- Correct: captures the complete essential meaning; equivalent wording and
  harmless spelling errors are acceptable. For "A dinosaur riding a bicycle,"
  "A dinosaur riding a bike" is correct.
- Partially correct: identifies a main subject or action but misses an essential
  detail without contradicting the prompt. "A dinosaur" is partially correct.
- Incorrect: misses the essential meaning or explicitly contradicts it.
  "A dinosaur driving a bus" is incorrect for the bicycle prompt.
- For simple prompts such as "A teapot," partial credit should be uncommon;
  "a pot" is too broad.
- Missing answers and unavailable drawings stay separate and receive no
  partial-credit classification.

The rubric approval defines review categories only. It does not change automatic
matching. The subsequent artist-reward decision is recorded separately above;
review implementation was authorized through its separate scope approval.

## Implementation files

- `apps/server/src/prompts.ts`: server-only prompt/alias definitions.
- `apps/server/src/answerEvaluation.ts` and focused tests.
- `apps/server/src/rooms.ts`: internal evaluation at guessing completion.
- Server test script includes the new evaluation test file.

No client or shared public-contract changes are needed for this foundation.

## Verification and next action

Automated tests cover normalization, explicit aliases, incomplete and negated
answers, Unicode equivalence, missing/unavailable artwork, forged target fields,
deadline finalization, departed artists, restoration, stable evaluation snapshots,
and exclusion from client responses. No new browser behavior was introduced.
The round order, trusted-host authority, review rubric and partial-guess rewards
are approved. The separately approved voting prerequisite is implemented and
passed the five user-reported browser scenarios. Voting now uses an approved
45-second window, confirmed by the user. The separately approved host-review flow
passed all reported browser scenarios. Guests receive no review queue or other
prompts/answers during guessing, voting or review. The subsequently approved
[round-scoring step](round-scoring-scope.md) now reveals finalized round results
to current members after the host finishes review. Selected browser and hosted
results scenarios are recorded in [verification](verification.md); those checks
do not establish exhaustive player-count or network coverage.
