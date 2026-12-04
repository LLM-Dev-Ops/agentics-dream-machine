# Developer Experience SOTA Report — 2026

## TL;DR

The Dream Machine's own CLI (`ledger signals`) and TUI dashboard (`tui`) compute
a `zeroMergeStreak` warning that was **structurally unfalsifiable**: whenever no
merge data was supplied — which was *always*, since neither surface had a way to
supply it — the signal defaulted to `true`. The "⚠ zero merges in N nights"
banner could never read anything else via these entrypoints, even though two
real PRs in this repo's own history (#8, #9) *did* merge. A prior dream-cycle
report (2026-09-08) cited this permanently-true signal as a decision input,
treating an artifact of missing wiring as evidence. Fixed tonight: a new
`mergeStatusKnown` field distinguishes "confirmed zero merges" from "merge
status not checked," and a `--merged <PRs>` flag lets a caller (human or CI)
supply ground truth to both `ledger signals` and `tui`.

## What's new

- `learningSignals()` in `@dream-machine/ledger` now returns `mergeStatusKnown:
  boolean`. `zeroMergeStreak` is `true` only when `opts.mergedPrNumbers` was
  actually supplied *and* nothing in the window is in it — never as a default
  guess.
- `dream-machine ledger signals` and `dream-machine tui` both gained a
  `--merged #8,#9` flag (comma/space separated, `#` optional) to feed that real
  data in, e.g. from `gh pr list --state merged --json number`.
- The TUI footer now renders `· merge status unknown — pass --merged to check`
  instead of silently calling the state "nominal" or falsely warning "zero
  merges" when it has no idea.

## Why this generalizes a precedent already in this repo

ADR-0002 (2026-08-13) established that an evaluator entrypoint must be
classified `live | blocked | suspicious-silent` — never allowed to silently
collapse "didn't run" into either "passed" or "failed." Tonight's finding is
the same bug class in a second subsystem: `zeroMergeStreak` silently collapsed
"don't know" into "definitely zero," which is the false-negative-prone sibling
of the false-positive bug ADR-0002 fixed. No new ADR is warranted — this is the
*same* decision, mechanically applied to a second code path — but it is worth
recording as precedent-following, not precedent-setting.

## Competitors / prior art (graded)

| System | Pattern | How it treats missing/ambiguous evaluation signal | Grade |
|---|---|---|---|
| SWE-Touch (benchmark harness, arXiv:2608.02499) | Adjudicator prompt | Explicit `INSUFFICIENT_EVIDENCE` label; judge is told not to speculate rather than default to pass/fail | A (arXiv, reproducible) |
| Pre-deployment AI testing (arXiv:2611.15835) | Outcome + uncertainty | Binary success/failure outcome kept *separate* from a 0–100 "how hard was this to classify" score — ambiguity never folds into the outcome | A (arXiv) |
| Scaffold-Effect study (arXiv:2607.22585) | Ordered decision tree | Runs that stop without claiming completion fall into an explicit catch-all category, not silently into "failed" | A (arXiv) |
| General Agent Evaluation (arXiv:2602.22953) | Residual bucket stress test | Deliberately over-samples the "Other" bucket to verify it doesn't silently absorb real signal | A (arXiv) |
| GEPA / DSPy (dspy.ai, arXiv:2507.19457) | Scalar + text feedback | Metric interface assumes every example gets a score; does **not** itself define unknown-data handling — left to the caller's metric code | B (official docs, cross-checked against paper) |

Four of five are grade-A arXiv sources; the GEPA/DSPy row is grade B official
documentation. No claim here rests on a C-grade source alone.

## Frozen hypothesis (before implementation)

> Given the `agentics-dream-machine` ledger/CLI/TUI developer-experience
> surface, when `learningSignals()` is changed so `zeroMergeStreak` can only be
> `true` when real merged-PR data is supplied (via a new `--merged` flag on
> `ledger signals` and `tui`), and a new `mergeStatusKnown` field distinguishes
> "confirmed zero merges" from "merge status not checked," then the TUI
> dashboard and `ledger signals` JSON output should stop asserting a
> false-positive "zero merges" warning absent real data, relative to the
> current baseline where `zeroMergeStreak` is unconditionally `true` for any
> non-empty PR window — subject to: all pre-existing tests keep passing except
> the one that explicitly encoded the old (incorrect) default, which is
> rewritten to assert the corrected default, and zero regressions elsewhere.

## Evaluation receipt

- Evaluator: `npm test` (vitest), real evaluator, no mocked results.
- Baseline (commit `2fba2550182d81b36423447221823e98e227482a`, HEAD at session
  start): `npm run build` clean; `npm test` → **106/106 passed**, 7 test files.
- Candidate (same commit, worktree diff, 5 files / 64 insertions / 10
  deletions, 44 non-test lines): `npm run build` clean; `npm test` →
  **108/108 passed**, 7 test files (2 new tests, 0 removed, 0 regressions).
- `npm run lint` — clean. `npm run typecheck` — clean (pre-existing unrelated
  `tsconfig.json` "files list empty" warning on the root config, falls through
  to the `-p tsconfig.json` fallback exactly as `package.json`'s own script
  intends; present on baseline too, unrelated to this change).
- Manual end-to-end check against this repo's *real* GitHub state (PRs #8 and
  #9 are confirmed `merged` via `gh api repos/.../pulls/{n}`):
  - `dream-machine tui --no-color` (no `--merged`): footer reads
    `· merge status unknown — pass --merged to check` — no false claim either
    way.
  - `dream-machine tui --no-color --merged "8,9"`: footer reads
    `✓ signals nominal` — the first time this CLI has ever been able to report
    anything other than a zero-merge warning for this ledger, because it's the
    first time it's had anywhere to put the truth.
- `LLM_EVAL=blocked` — no `OPENROUTER_API_KEY` in this session; this candidate
  needed no model calls, consistent with that constraint.

## Darwin

Not run. The candidate is a single, already-converged, one-conceptual-change
fix (null-vs-false classification) with no tunable parameter space suited to
bounded evolution — there is nothing to mutate across generations here.

## Reward-hack check (independent critic pass)

- Did it weaken a benchmark/gold answer? No — `docs/dream-cycle/LEDGER.md`
  (the "gold" ledger data) is untouched by the candidate.
- Did it touch a threshold, gate, or safety boundary? No.
- Did it cherry-pick which tests run? No — full `npm test` ran, all files.
- Did it rely on an undocumented cache or hide cost? No — build and test are
  cold, from `npm ci`.
- Is the *old* test that was changed a case of "weakening a test to pass"?
  No — it asserted the literal old (buggy) default; it was rewritten to assert
  the corrected default and a new unknown-state assertion was added alongside
  it, net +1 assertion in that test, +2 new test cases elsewhere.
- Unresolved signal: none found.

## Security review

Surface touched: CLI argument parsing (`--merged`) and ledger-signal logic.
No new filesystem/network access, no new subprocess execution, no credential
handling, no new MCP/tool authority. The `--merged` value is split on
`[,\s]+` and stripped of a leading `#`; it flows only into a `Set<string>`
used for membership checks (`Set.has`), never interpolated into a shell
command, path, or template — no injection surface. Least-privilege unaffected.

## Scan findings (cli, tui) — filed, not implemented tonight

1. **cli** — `verdictColor()` in `packages/cli/src/tui.ts` returns ANSI codes
   from the raw `C` palette object instead of the `--no-color`-aware `c` proxy,
   so `tui --no-color` still leaks raw escape sequences (`\x1b[32m`, etc.) into
   the VERDICT column specifically. Breaks piping into logs/CI capture and the
   file's own stated goal of being snapshot-testable without a terminal.
2. **tui** — The dashboard's stats line (`nights N · accept · reject ·
   inconclusive`) never renders `verdictStats().other`, so any ledger row with
   a compound verdict (e.g. `"ACCEPT / REJECT"`, present in this ledger's own
   historical rows 2–8) silently vanishes from the displayed total — the
   header can say "nights 7" while the visible breakdown sums to 3.

Both are small, single-function fixes; recommended as tomorrow's or a future
night's candidate under the same `developer-experience`/`cli`/`tui` surfaces,
or picked up independently.

## Recommendation

ACCEPT for human review (not self-promoted, not merged). The fix is small
(44 non-test lines), mechanically derived from an existing accepted precedent
(ADR-0002) applied to a second subsystem, fully covered by new deterministic
tests, zero regressions, and directly falsifies a real decision-input defect
visible in this repo's own ledger history.

## Witness

`dream-machine witness stamp` hashes this exact file's raw bytes, so — as
established in the 2026-08-13 and 2026-09-08 reports — the stamp cannot be
written *inside* the file it stamps without changing the bytes it stamps.
The committed copy at
`docs/dream-cycle/2026-12-04-developer-experience-report.md` is the frozen,
hashed artifact; this gist is an identical copy of it, published before the
stamp was computed. The stamp is published instead in the GitHub issue, the
draft PR body, and the `LEDGER.md` row for tonight, each pointing back at this
file by path and session commit.

`SESSION_COMMIT = 2fba2550182d81b36423447221823e98e227482a` (repo HEAD at the
start of tonight's session, before this candidate's changes).

### Verifier procedure (reproduce independently)

1. `git -C agentics-dream-machine rev-parse HEAD` at the time this report was
   written → must equal `SESSION_COMMIT` above.
2. `sha256sum docs/dream-cycle/2026-12-04-developer-experience-report.md` →
   `REPORT_HASH`.
3. `printf '%s%s' "$REPORT_HASH" "$SESSION_COMMIT" | sha256sum | awk '{print
   $1}'` → must equal the `WITNESS` value published in the issue, the PR body,
   and the `LEDGER.md` row for 2026-12-04.
4. Equivalently: `dream-machine witness stamp
   docs/dream-cycle/2026-12-04-developer-experience-report.md
   2fba2550182d81b36423447221823e98e227482a`.

## Three concrete next steps

1. Fix the `verdictColor()` ANSI leak under `--no-color` (scan finding #1
   above) — trivial, high-value for CI log hygiene.
2. Fix the TUI stats line to include `verdictStats().other` in the displayed
   breakdown (scan finding #2) so "nights N" always equals the sum of what's
   shown.
3. Teach `scripts/dream-nightly.mjs` (and/or this session's own nightly
   routine) to call `gh pr list --state merged --json number` and pass the
   result through the new `--merged` flag automatically, so the honest default
   (`mergeStatusKnown: false`) becomes `true` on every night `gh` is
   authenticated, instead of requiring a human to remember the flag.
