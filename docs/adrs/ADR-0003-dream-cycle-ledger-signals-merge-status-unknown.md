# ADR-0003: A learning signal must distinguish "merge status unknown" from "confirmed zero merges"

- **Status**: Proposed
- **Date**: 2026-12-11
- **Related**: ADR-0002 ("Evaluator entrypoints must be classified live/blocked/
  suspicious-silent before an EVALUATED verdict is recorded") — the same
  underlying discipline (`witness-every-quantitative-claim`) applied to a
  cross-night signal instead of a single evaluator exit code.
- **Deciders**: dream-cycle nightly session (ledger-signals, SCAN=witness/verify), 2026-12-11
- **Tags**: dream-cycle, ledger-signals, witness, verify, witness-every-quantitative-claim

## 1. Context

STEP 1.1 of the compiled nightly routine reads the ledger's learning signals
to decide whether to bias tonight's candidate toward something tiny and
easily reviewable: "zero of the last 14 candidate PRs merged → bias to a
tiny, one-parameter, easily-reviewable candidate." The signal backing this —
`learningSignals().zeroMergeStreak` in `packages/ledger/src/index.ts` — took
an optional `mergedPrNumbers: Set<string>` ground-truth parameter and
computed:

```ts
const zeroMergeStreak = prsInWindow.length > 0 && (!merged || prsInWindow.every(n => !merged.has(n)));
```

`grep -rn learningSignals packages/` shows exactly two production call
sites — the `dream-machine ledger signals` CLI command and the TUI
dashboard — and neither ever supplied `mergedPrNumbers`. With `merged`
always `undefined` in production, `!merged` always short-circuits the `||`
to `true`, so `zeroMergeStreak` was `true` for every ledger window that
contained any PR reference, unconditionally, forever. Reproduced live
tonight: `dream-machine ledger signals --path docs/dream-cycle/LEDGER.md`
on this repo's real ledger reports `zeroMergeStreak: true`, while `git log
--oneline` on the same checkout shows PR #8 and PR #9 already merged into
`main`. A constant that always fires "nothing merged" carries zero
information and is indistinguishable, from the outside, from the signal
being broken — any STEP 1.1 bias decision made from it was never actually
informed by real merge history.

The TUI's own pre-existing unit test (`packages/cli/src/index.test.ts`,
`describe('tui')`, `'shows a zero-merge warning'`) had encoded this as
*expected* behavior — asserting the warning renders with no
`mergedPrNumbers` supplied at all. The bug wasn't merely unnoticed; it was
load-bearing in the test suite.

## 2. Decision

`learningSignals()` must never collapse "the caller didn't tell us" into
"we checked and it's false." Absence of merge-ground-truth is now its own
explicit signal:

- `zeroMergeStreak` is only ever `true` when `mergedPrNumbers` was supplied
  **and** none of the window's PR numbers are in it — i.e. only when the
  negative claim was actually checked against ground truth.
- A new `mergeStatusUnknown: boolean` field is `true` whenever the window
  has PR references but no `mergedPrNumbers` was supplied, so callers (CLI
  output, the TUI) can render "unknown" distinctly from "confirmed zero."
- The CLI gains an optional `--merged "#105,#108"` flag (both `ledger
  signals` and `tui`) so a caller with real ground truth — e.g. a CI job
  with `gh` access — can supply it without the `ledger` package itself
  gaining any network or shell dependency. The library stays pure; sourcing
  real merge truth (via `gh api`) is left as future, separately-evaluated
  work (see the companion report's "3 concrete next steps" — it could not be
  evaluated tonight because this session's `GH_TOKEN` is invalid).
- The TUI's signal footer shows the real `⚠ zero merges` warning only when
  `zeroMergeStreak` is `true` (ground-truth-confirmed), and a neutral
  `· merge status unknown` note when `mergeStatusUnknown` is `true` instead.

## 3. Consequences

- **Extends ADR-0002's discipline from single evaluator calls to
  cross-night learning signals.** "Never trust a bare exit code as evidence
  of real work" (ADR-0002) becomes, here, "never trust an omitted parameter
  as evidence of a negative finding."
- **STEP 1.1 bias decisions become honest by default.** Until real
  `mergedPrNumbers` ground truth is wired in, every future night will see
  `mergeStatusUnknown: true` rather than a silently-wrong `zeroMergeStreak:
  true` — a strictly more conservative default than asserting a specific
  claim with no evidence behind it.
- **Both existing tests that explicitly supplied `mergedPrNumbers` keep
  passing unchanged** — this ADR does not change behavior when ground truth
  IS supplied, only when it is omitted.
- **One pre-existing TUI test's fixture was corrected**, not weakened: it
  now explicitly passes `mergedPrNumbers: new Set()` (real ground truth of
  "checked, nothing merged") to keep asserting the real warning, and a new
  test covers the previously-unencoded "omitted → unknown" default.
- **No new network/shell/exec surface.** `--merged` only parses a
  caller-supplied string into a `Set<string>`; it does not invoke `gh` or
  any subprocess.

## 4. Alternatives Considered

- **Wire a live `gh api` lookup directly into this fix.** Rejected for
  tonight: `gh auth status` reports `GH_TOKEN` invalid in this session
  (`FALLBACK=true`), so the success path of a live lookup could not be
  evaluated with a real receipt — only the failure/absent path is
  exercisable right now. Filed as a follow-up hypothesis for a future night
  with working `gh` credentials, built on the `IO.exec` injection seam
  `classifyConfiguredEntrypoints` already established (ADR-0002).
- **Default `zeroMergeStreak` to `true` but add a separate `confidence:
  low|high` field instead of a boolean `mergeStatusUnknown`.** Rejected:
  keeps the misleading `true` as the primary signal callers are most likely
  to branch on; a renderer that only checks `if (signals.zeroMergeStreak)`
  (as the TUI did) would still show the false warning.
- **Make `mergedPrNumbers` a required parameter (compile-time forcing
  function).** Rejected: breaking change to a public library function with
  no replacement ground-truth source available yet in this repo; would
  force both call sites to pass an empty `Set()` "for now," which is exactly
  the false "confirmed zero merges" claim this ADR exists to prevent.

## 5. Test Contract

1. `learningSignals` is pure (no I/O, no clock, no randomness); unit-tested
   for: ground truth supplied + zero merges (existing), ground truth
   supplied + a merge present (existing), ground truth omitted → `
   zeroMergeStreak: false` / `mergeStatusUnknown: true` (new), no PR
   references in window → `mergeStatusUnknown: false` (new)
   (`packages/ledger/src/index.test.ts`).
2. `dream-machine ledger signals --merged "#a,#b"` and bare `--merged` (no
   value) are both covered, including the regression that a bare flag must
   not crash (`packages/cli/src/index.test.ts`).
3. `renderDashboard` is covered for both the ground-truth-confirmed warning
   and the unknown-status note (`packages/cli/src/index.test.ts`).
4. Live receipt against this repo's real `docs/dream-cycle/LEDGER.md`
   tonight: default invocation → `mergeStatusUnknown: true`; `--merged
   "#8,#9"` (ground truth from `git log`) → `mergeStatusUnknown: false`,
   `zeroMergeStreak: false` — matches reality (#8 and #9 are merged).
5. No pre-existing test weakened or removed; one pre-existing TUI fixture
   corrected to supply real ground truth instead of relying on the old
   default (see Consequences); `npm test` baseline 106/106 → candidate
   112/112, 0 regressions.

## 6. References

- ADR-0002 — direct precedent for this discipline, same repo.
- GEPA (DSPy) framework docs — scalar pass/fail rewards are sparse; richer
  feedback (including explicit "unknown") needs fewer rollouts to converge
  on a correct signal (Grade B).
- "Self-Evolving Agents with Anytime-Valid Certificates" (arXiv, NeurIPS
  2026) — greedy acceptance on partial evidence inflates false commits;
  argues for treating accept/reject as sequential hypothesis tests rather
  than collapsing ambiguous evidence into a verdict (Grade A).
