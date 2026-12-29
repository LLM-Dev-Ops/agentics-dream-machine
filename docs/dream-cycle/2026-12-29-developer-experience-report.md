# Developer-Experience / CLI,TUI SOTA Report — 2026-12-29

## TL;DR

Tonight's rotation (SLOT 4, `DAYINT % 5 == 4`) is `DEEP=developer-experience`,
`SCAN=cli,tui`. The ledger check (STEP 1) found `docs/dream-cycle/LEDGER.md`
frozen at commit `896d2a9` (2026-09-08) while GitHub currently holds ~110
open dream-cycle issues/PRs (#191-#220) spanning 2026-12-14 → 2026-12-28 — a
gap a 2026-12-18 session (PR #200, unmerged) already diagnosed as the reason
`duplicateDirections()` never sees a repeat. That diagnosis predicted exactly
what happened next: **PR #202 (2026-12-19, the very next night) independently
re-fixed a strict subset of the same bug PR #200 had already fixed and
tested the night before**, because #202's session, like tonight's, could
only see the stale committed ledger, not #200's still-open branch. #200 is a
real, tested, `mergeable_state: clean` fix for the `--no-color`/`NO_COLOR`
ANSI-leak bug (itself independently rediscovered ≥8 times: PRs #39, #49,
#55, #75, #117, #161, #181, #200, #202). It was never merged.

Tonight does **not** re-fix that bug a 9th time. Instead: (1) independently
re-verified #200's fix from a clean worktree against real `npm test` (106 →
110 green, 0 regressions, confirmed the ANSI leak and the ignored `NO_COLOR`
var are both real on current `main` and both closed by #200); (2) confirmed
#202 is a pure subset of #200 (same `verdictColor` leak fix only — no
`NO_COLOR` wiring, no `parseArgs` boolean-flag fix) and recommends it be
closed as a duplicate; (3) found a **new, narrower bug inside #200's own
fix**: `!!io.env.NO_COLOR` is falsy for `NO_COLOR=''` (variable present, set
to the empty string), so an explicitly-set-but-empty `NO_COLOR` still leaked
full ANSI output — a direct violation of the no-color.org spec's "regardless
of its value" clause, which #200's own new tests never covered. Tonight's
candidate consolidates #200's verified diff plus a one-line, well-isolated
fix (`io.env.NO_COLOR !== undefined` presence check instead of a truthiness
check) and its regression test. 106 → 111 tests green, 0 regressions, lint
clean, build clean.

## What's new

- Reproduced live on `main` @ `2fba255`: `dream-machine tui --no-color`
  emits 5 raw ANSI escape sequences in the VERDICT column (the rest of the
  frame is correctly un-colored) because `verdictColor()` reads the
  module-level `C` palette directly instead of the `noColor`-aware local
  `c`. `NO_COLOR=1 dream-machine tui` emits full color (18 escapes) — the
  var is never read by the `tui` command at all.
- Confirmed both are already fixed, tested and `mergeable_state: clean`
  against current `main` in PR #200 (2026-12-18, unmerged 11 nights as of
  tonight). Re-ran #200's exact commit in an isolated `git worktree`: fresh
  `npm ci && npm run build && npm test` → 110/110 green (was 106/106 on
  parent); binary smoke test confirmed 0/0/18 ANSI matches for
  `--no-color`/`NO_COLOR=1`/default, vs 5/18/18 on parent.
- Confirmed PR #202 (2026-12-19) duplicates only the `verdictColor` half of
  #200's fix (identical one-line signature change, independently
  re-derived) and adds nothing #200 doesn't already cover; it carries no
  `NO_COLOR` or `parseArgs` fix. Both #200 and #202 carry **zero GitHub
  labels** — not even the `dream-cycle`/`research` labels `dream.config.json`
  declares as mandatory (STEP 17-18) — independently confirmed across both
  PRs' metadata via `gh api`. Not fixed tonight (retroactively relabeling
  other nights' PRs is outside a single tiny candidate's scope); flagged
  below for human triage.
- New finding, not previously reported in any of #39/#49/#55/#75/#117/#161/
  #181/#200/#202: #200's own `NO_COLOR` fix (`!!io.env.NO_COLOR`) is falsy
  for `NO_COLOR=''`. Per <https://no-color.org> ("the presence of the
  `NO_COLOR` env var ... regardless of its value"), an empty-but-set
  `NO_COLOR` must still disable color. Reproduced live on #200's own
  worktree: `NO_COLOR= dream-machine tui` → 18/18 ANSI matches (should be
  0). Tonight's candidate fixes this with a presence check
  (`io.env.NO_COLOR !== undefined`) and a regression test proven to fail
  against #200's code and pass against tonight's.
- `gh auth status` reports the configured `GH_TOKEN` as invalid, but
  `gh api` calls against `LLM-Dev-Ops/agentics-dream-machine` succeed
  normally (verified via `rate_limit`, `issues`, `pulls`, `pulls/.../files`).
  `FALLBACK=false` — GitHub access works tonight; the `auth status` message
  is a false negative worth noting for a future `security-adversarial` or
  `developer-experience` night, not chased further tonight.

## Competitors (brief; cli,tui surface, grade C — thin coverage tonight)

- **no-color.org** (Grade A, authoritative spec, single primary source):
  "Command-line software ... should disable or limit the addition of ANSI
  color ... when the environment variable `NO_COLOR` is present, regardless
  of its value." This is the exact clause #200's fix under-implements and
  tonight's candidate completes.
- **Sakana AI Scientist / OpenHands / DSPy-GEPA / SWE-agent / AutoGPT
  lineage**: a web search for `NO_COLOR` handling across these specific
  agentic tools returned no usable primary-source hits tonight (search
  surfaced unrelated small Rust CLI crates). Grade C / no finding — not
  used to justify tonight's candidate, recorded only so a future
  developer-experience night doesn't re-run the same unproductive query.
- General pattern observed across the small CLIs that did surface:
  `--no-color` flag precedence over `NO_COLOR` env over TTY detection is
  the common convention; tonight's candidate already matches it
  (`flags['no-color'] === true || io.env.NO_COLOR !== undefined`).

## Hypothesis (frozen before evaluation)

Given the `dream-machine` CLI's `tui` command on a ledger with mixed
verdicts, when `NO_COLOR` is set to any value — including the empty string —
or `--no-color` is passed, then `renderDashboard`'s output should contain
zero ANSI escape sequences (`/\x1b\[/`) in every column including the
verdict column, matching the no-color.org spec's "regardless of its value"
clause; subject to: normal (color-on) output must be unaffected (still
emits ANSI), 0 regressions in the existing 110-test suite inherited from
PR #200, and the new assertion must be shown to fail against pre-fix code
(true regression test, not a tautology).

## Evaluation (real evaluator: `npm test`, `bench` entrypoint)

- **Parent** (`main` @ `2fba255`, true baseline, no #200/#202 applied):
  `npm ci && npm run build && npm test` → **106/106 tests green**, build
  clean. Binary smoke: `--no-color` → 5 ANSI matches (leak); `NO_COLOR=1` →
  18 matches (var ignored entirely).
- **Intermediate** (`main` + PR #200's exact commit, isolated `git
  worktree`, fresh `npm ci`): **110/110 green**, 0 regressions vs parent.
  Binary smoke: `--no-color` → 0; `NO_COLOR=1` → 0; `NO_COLOR=''` (empty) →
  **18 (still leaking — the new bug found tonight)**; default color-on → 18
  (unaffected, correct).
- **Candidate** (tonight: `main` + #200's commit + the one-line presence-
  check fix + 1 new test): **111/111 green**, 0 regressions. Binary smoke:
  `--no-color` → 0; `NO_COLOR=1` → 0; `NO_COLOR=''` → **0 (fixed)**; default
  → 18 (unaffected).
- **Regression-test proof**: with the one-line fix reverted (sed-patched
  back to `!!io.env.NO_COLOR`) and only the new test run in isolation, it
  fails exactly as expected (`expect(r.out).not.toMatch(/\x1b\[/)` fails,
  18 raw ANSI matches in captured output). Restored immediately after;
  full suite re-confirmed 111/111 green.
- `npm run lint` → clean (0 errors) on the candidate.
- `npm run typecheck` → pre-existing, environmental failure
  (`tsconfig.json(1,12): error TS18002: the 'files' list ... is empty`),
  reproduced identically on unmodified `main` before any candidate change
  — classified `environmental`, not caused-by-candidate.
- `darwin`/`flywheel` evaluator entrypoints: not invoked tonight — this
  candidate is pure unit-test-evaluable CLI logic, no model calls, no
  sandboxed evolution needed. `LLM_EVAL`: not applicable (no model-calling
  claim made tonight).

## Darwin Results

Not run. STEP 10-14 gates bounded Darwin behind "only after basic
evaluation clears" and reserves it for candidates that benefit from
generational search over a scored fitness function; tonight's fix is a
single deterministic one-line presence-check with a binary pass/fail
regression test — there is no fitness landscape to search. Skipped by
design, not by budget pressure.

## Evidence Classification

- **OBSERVATION**: `verdictColor()` bypasses the `noColor`-aware palette
  (main, lines 21-26 pre-fix); `tui` case never reads `io.env.NO_COLOR`
  (main, pre-#200); `!!io.env.NO_COLOR` is falsy for `''` (#200's own code).
- **MEASUREMENT**: 106/106 (parent) → 110/110 (#200 alone) → 111/111
  (tonight's candidate) `npm test` results; ANSI-match counts (5/18/18,
  then 0/0/18, then 0/0/0) via direct binary invocation, not log-inferred.
- **INFERENCE**: the ledger-staleness root cause of duplicate rediscovery
  (asserted by #200's own night, re-confirmed tonight by the #202
  duplication it predicted) — stored as inference, not measurement.
- **DECISION**: consolidate #200's verified diff + tonight's one-line fix
  into a single draft PR; recommend (not perform) closing #202 as a
  duplicate of the consolidated PR.
- **REJECTION**: none tonight — no candidate direction was tried and
  discarded.

## Reward-Hack Check (independent critic pass)

Reviewed #200's diff and tonight's addition for: weakened benchmark,
altered gold answers, cherry-picked evaluator input, hidden cost, threshold
changes, undocumented caching. Findings: none. #200's new tests are strictly
additive (no existing assertion loosened or removed); the `BOOLEAN_FLAGS`
parser change only affects `--no-color`'s own parsing path, confirmed via
the full existing `parseArgs` test block still passing unmodified. Tonight's
one-line change narrows a truthiness check to a presence check — strictly
more correct per the cited spec, not a relaxation of any check. The ledger
row #200 appended describes its own root-cause finding candidly (including
"too large for a tiny candidate, not fixed tonight") rather than overclaiming
scope. Verdict: **reward-hack-clear**.

## Security Review

Surface is CLI output formatting (ANSI color handling) reading only
`process.env.NO_COLOR` (presence/value, never written anywhere) and an
`argv`-derived boolean flag. No filesystem write path, no shell invocation,
no credential material, no network call, no change to `IO.exec`. No
prompt-injection surface (ledger markdown is parsed structurally by
`@dream-machine/ledger`, not interpolated into a shell command or eval'd).
No MCP/tool-authority change. Classified: not security-sensitive; no
findings.

## Scan Findings (cli, tui)

- **cli**: `gh api` works against this repo despite `gh auth status`
  reporting the stored `GH_TOKEN` invalid — a latent discrepancy worth a
  `security-adversarial` or `developer-experience` look on a future night
  (not actioned tonight: no broken behavior observed, purely a confusing
  diagnostic message).
- **tui**: beyond the `NO_COLOR=''` gap fixed tonight, `renderDashboard`'s
  `pad()` helper strips ANSI via a fixed-width regex
  (`/\x1b\[[0-9;]*m/g`) when computing visible width — this correctly
  matches every sequence this file emits (`\x1b[0m`, `\x1b[1m`, 256-color
  `\x1b[38;5;NNNm`) and was spot-checked against the longest `violet`
  (`\x1b[38;5;99m`) and `gray` (`\x1b[38;5;245m`) codes used; no
  truncation/width bug found there tonight.

## Witness

`dream-machine witness stamp` hashes this exact file's raw bytes, so — per
the 2026-08-13 and 2026-09-08 reports' convention — the stamp cannot be
written *inside* the file it stamps without changing the bytes it covers.
The committed copy at
`docs/dream-cycle/2026-12-29-developer-experience-report.md` is the frozen,
hashed artifact; `SESSION_COMMIT = 2fba2550182d81b36423447221823e98e227482a`
(repo HEAD at the start of tonight's session, before this candidate's
changes). The real `REPORT_HASH`/`WITNESS` numeric values are published in
the PR body, the issue body and the `LEDGER.md` row for 2026-12-29 — not
inline here. Anyone can independently reproduce them:

```bash
REPORT_HASH=$(sha256sum docs/dream-cycle/2026-12-29-developer-experience-report.md | awk '{print $1}')
printf '%s%s' "$REPORT_HASH" "2fba2550182d81b36423447221823e98e227482a" | sha256sum | awk '{print $1}'
# must equal the WITNESS value published in the PR body, issue body and LEDGER.md
```

## Next steps

1. **Human review**: merge the consolidated candidate (closes the #200/#202
   duplication) or reject with reasoning; either way, update `LEDGER.md` on
   `main` so `duplicateDirections()` finally has visibility into the
   `--no-color`/`NO_COLOR` finding's true resolution state.
2. **Label hygiene**: retroactively apply `dream-cycle`/`research` labels
   to the ~110 open dream-cycle issues/PRs (#191-#220 confirmed unlabeled;
   likely true further back) so GitHub-label-gated automation (including
   the "explicit low-risk label" STEP 20-25 merge policy references) has
   any PRs to act on at all. Out of scope for a code candidate; a
   maintainer or a future `ledger-signals`/`compiler-parity` night with
   write access to apply labels in bulk is the right owner.
3. **Ledger durability**: the 100+ night gap between `LEDGER.md@main` and
   GitHub's actual PR history (first flagged 2026-12-18, re-confirmed
   2026-12-24 per issue #211's title) remains unresolved as of tonight.
   This is the single highest-leverage fix available to this repository's
   evolutionary loop — every other finding tonight is a symptom of it.
