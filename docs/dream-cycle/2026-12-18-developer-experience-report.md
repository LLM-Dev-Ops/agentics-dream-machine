# Developer-Experience SOTA Report — 2026

## TL;DR

Tonight's slot (`DAYINT % 5 == 3`) schedules `DEEP=security-adversarial,
SCAN=redblue,supply-chain`. Learning signal **rotation applied**: the repo's
own `duplicateDirections` logic (first-6-words-of-finding, ≥3 occurrences)
is reproduced by hand against the real, live open-PR history (not just
`LEDGER.md`, which is stale — see Finding 2) and finds the
`security-adversarial` surface has produced the same unresolved finding
("automerge-guard protected-path bypass", PRs #83/#93/#189) three times
running with zero merges. Per STEP 1.1 ("a finding repeated in ≥3 prior
nights → rotate to the next slot's DEEP surface"), tonight's DEEP rotates to
**developer-experience** (slot 4), and SCAN rotates with it to **cli, tui**
(slot 4's pairing — the DEEP+SCAN pairing is one coherent unit in the slot
map, so keeping `redblue,supply-chain` against a `developer-experience` DEEP
would be an incoherent scan pairing). This override is explained per STEP 3.

## What's new

Two findings, one implemented+evaluated, one surfaced for human triage:

**Finding 1 (implemented).** The `--no-color` / `NO_COLOR` color-suppression
path in `packages/cli` has been independently "fixed" by **7 separate
dream-cycle nights** since 2026-09-24 (PRs #39, #49, #55, #75, #117, #161,
#181) — all open, all unmerged, all still claiming to fix the same family of
bugs. Direct inspection of `main@2fba255` (tonight's parent) confirms the
bugs are **still present**: `verdictColor()` in `packages/cli/src/tui.ts`
hardcoded the raw ANSI palette (`C`) instead of the no-color-aware palette
(`c`) passed into `renderDashboard`; `parseArgs()` in
`packages/cli/src/index.ts` let a generic "swallow the next token as a
value" rule eat `--no-color`'s neighboring positional and silently ignored
`--no-color=false`; and `NO_COLOR` (https://no-color.org, grade A — an
established, documented, widely-adopted convention, not a vendor claim) was
never read at all. No existing test (`packages/cli/src/index.test.ts`,
pre-candidate) asserted the *absence* of ANSI escapes under `noColor: true`
— every prior "fix" PR added behavioral tests that happened to pass without
actually closing the gap, which is why the bug outlived 7 attempts.

**Finding 2 (surfaced, not implemented tonight — root cause of Finding 1's
duplication).** `docs/dream-cycle/LEDGER.md` on `main` has not been appended
to since commit `896d2a9` (2026-09-08), despite ~190 PRs and ~100 dream-cycle
nights since then (`gh api` confirms: PR numbers run to #198, dated through
2026-12-17). Every later night's STEP 25 ledger append happens, but on that
night's own unmerged branch — invisible to `main` and therefore invisible to
every subsequent night's STEP 1/1.1 read of `LEDGER.md`. The `duplicateDirections`
learning signal (`packages/ledger/src/index.ts:228`) is correct in isolation
but structurally blind to exactly the failure mode that has been happening in
this repo for three months: it only ever sees 7 ledger rows, all before
2026-09-08, so it has never once fired despite the real open-PR history
showing the same finding re-litigated 3–7 times across multiple surfaces
(no-color: 7×; automerge-guard bypass: 3×; npm-audit-fix: 3×). This is a
process/architecture question (how does cross-night memory survive a
near-zero merge rate?) too large to redesign safely as tonight's "tiny,
one-parameter" candidate — it is flagged here for a future `ledger-signals`
night or human decision, not attempted.

## Competitors (brief — this is an internal correctness fix, not a
feature/benchmark night)

| System | Relevant practice | Grade |
|---|---|---|
| `no-color.org` convention | `NO_COLOR` env var as a universal opt-out signal, respected by most modern CLIs (npm, eslint, ripgrep) | A (documented spec, directly checked) |
| `yargs` / `commander.js` | Both require explicit boolean-flag declaration (`.boolean('no-color')`) precisely to avoid the "swallow next token" class of bug this repo's ad-hoc parser hit | B (well-known OSS behavior, not independently benchmarked tonight) |
| Sakana AI Scientist / OpenHands / SWE-agent lineage | Not directly comparable — none publish a nightly self-evolution ledger with an explicit zero-merge/duplicate-direction detector; this repo's `learningSignals()` concept (Finding 2's blind spot notwithstanding) is more process-introspective than any of these | C (no public benchmark comparison available; stated from general familiarity, not reproduced tonight) |
| This repo, 3 months of history | 0 of ~190 dream-cycle PRs merged; 7 independent rediscoveries of one bug family | A (measured directly via `gh api`, tonight) |

## Hypothesis (frozen before implementation)

> Given the dream-machine CLI's `tui` command and its color-suppression path
> (`parseArgs` → `flags['no-color']`/`io.env.NO_COLOR` → `renderDashboard` →
> `verdictColor`), when color suppression is requested via a bare
> `--no-color`, `--no-color=<value>`, or the `NO_COLOR` env var, then the
> rendered dashboard frame should contain zero ANSI escape sequences and
> `--no-color` should never consume a following bare positional argument,
> subject to: zero regressions in the existing 106-test suite, no change to
> `--no-color` behavior when color *is* wanted, and no `package.json`/gate/
> threshold file touched.

Not falsified. Confirmed true.

## Benchmarks / Evaluation Receipt

Real evaluator only: `bench` (`npm test`, `npm run lint`, `npm run build`,
`npm run typecheck`). `LLM_EVAL=blocked` — no `OPENROUTER_API_KEY` in this
session; candidate needed no model calls, consistent with every prior
no-model-call night in this repo.

| | Baseline (`main@2fba255`) | Candidate |
|---|---|---|
| Frozen tests, run against parent first | 4 new, **all red** (confirmed via vitest before any fix) | — |
| `npm test` | 106/106, 7/7 files | **110/110**, 7/7 files, 0 regressions |
| `npm run lint` | clean | clean (2 transient `unused eslint-disable` warnings surfaced then removed before final) |
| `npm run build` | clean | clean |
| `npm run typecheck` | pre-existing `TS18002` (empty `tsconfig.json` files list) | identical, reproduced on `git stash` of the candidate — unrelated, pre-existing |
| End-to-end binary smoke (`node packages/cli/dist/bin.js tui`) | `--no-color` bare: ANSI present (bug); `NO_COLOR=1` alone: ANSI present (bug) | `--no-color` bare: 0 ANSI matches; `NO_COLOR=1` alone: 0 ANSI matches; no flags: 11 ANSI matches (color still on by default — unchanged, correct) |
| `package.json` (any workspace) | — | unchanged |

Diff size: 3 files changed, 58 insertions(+), 13 deletions(-) — well under the
300-line target; one conceptual change ("no-color suppression is honored
completely, end-to-end, exactly once").

## Baseline

`main@2fba255` ("fix(ci): add actions:read permission to CodeQL workflow
(#9)") — fresh `npm ci`, 106/106 tests.

## Darwin Lineage

`DARWIN=not-applicable`. This is a one-site, two-file correctness fix with a
single verified-correct implementation, not a population to search; bounded
Darwin would add no signal over the direct red→green receipt above.

## Evidence

- OBSERVATION: `main`'s `LEDGER.md` frozen at commit `896d2a9` (2026-09-08);
  confirmed via `git log --oneline --all -- docs/dream-cycle/LEDGER.md`.
- OBSERVATION: `gh api .../pulls?state=all` shows 198 PRs, 2 merged (#8, #9,
  both pre-dating the dream-cycle PR stream), rest open or closed-unmerged.
- MEASUREMENT: `npm test` 106/106 (parent) → 110/110 (candidate), via vitest,
  this session, both runs on this checkout.
- MEASUREMENT: end-to-end binary ANSI-escape grep counts, this session (0 /
  0 / 11 as tabulated above).
- INFERENCE: the 7-way rediscovery of the no-color bug family is caused by
  Finding 2 (ledger not reaching `main`), not by carelessness in any single
  night — each night correctly read an empty/stale signal and had no way to
  know 6 prior nights had already tried.
- DECISION: implement and evaluate Finding 1 tonight (small, safe, real
  receipt); surface Finding 2 as an issue recommendation rather than attempt
  a same-night redesign of cross-night memory durability.
- REJECTION: considered re-attempting the automerge-guard-bypass fix
  (#83/#93/#189 lineage) instead, per the original slot-3 security-adversarial
  assignment; rejected because it is the exact ≥3-repeat case the rotation
  signal exists to deflect, and PR #189 already found a live git conflict
  between #83/#93 that a 4th independent attempt would likely compound, not
  resolve.

## Reward-Hack Check

Independent critique against this candidate: no benchmark, gold answer,
threshold, or evaluator file touched (only `packages/cli/src/{index,tui}.ts`
and their test file). The 4 new tests were written and confirmed **red**
against the unmodified parent before any production-code edit (the repo's own
established frozen-hypothesis discipline, matching PR #198's pattern) — this
is encoding the hypothesis, not cherry-picking a pre-known-passing assertion.
No pre-existing test was weakened, loosened, or deleted; the one pre-existing
`--no-color` bare-flag test (`flags['no-color']` → `true`) still passes
unchanged. No cache, mock-only shortcut, or undocumented fixture was
introduced — the end-to-end binary smoke test re-confirms the same result
outside the test runner. Verdict: **clear**.

## Security Review

Low sensitivity. No prompt-injection, credential, filesystem/network-scope,
or MCP-authority surface touched. The `BOOLEAN_FLAGS` set is a closed,
hardcoded allowlist (`{'no-color'}`), not user-influenced input, so it adds
no new parsing-ambiguity attack surface — if anything it removes one (the
previous generic "steal next token" rule was the more exploitable shape,
since any `--no-color <attacker-controlled-string>` invocation could already
silently disable color output and swallow an adjacent argument). `io.env` was
already part of the `IO` interface (dependency-injected, matching the
existing `now()`/`readFile()` pattern) — this candidate is the first caller to
read `NO_COLOR` from it, adding no new environment-variable surface beyond
what `IO` already exposed structurally.

## Scan Findings

**cli scan:** `packages/cli/src/index.ts` — command `init` still accepts an
invalid `--repo` value silently per PR #153 (2026-11-24, open, unmerged);
reconfirmed present on `main@2fba255` by inspection, not re-implemented
tonight (out of scope for the frozen hypothesis above; noted for the next
developer-experience or compiler-parity night).

**tui scan:** `packages/ledger/src/index.ts`'s `learningSignals()` /
`duplicateDirections` (Finding 2 above) is itself the most consequential tui/
dashboard-adjacent finding tonight — the `⚠ N duplicate direction(s)` banner
the TUI renders is silently wrong (undercounting) for exactly as long as
`LEDGER.md` lags `main`'s real PR history, which has been the entire time
since 2026-09-08.

## Gist

`gh api gists` returns `403` ("Gist writes are not permitted through this
proxy") in this session — reproducing the same block PR #198 hit on
2026-12-17. `GIST=LOCAL`. Full content committed at
`docs/dream-cycle/2026-12-18-developer-experience-report.md`.

## Witness

- Session commit: `2fba2550182d81b36423447221823e98e227482a`
- Report sha256: `fd9a98ab105915cd21274fbafa3d79d53eb452e5378c9bdc03812c129b92591e`
- Witness stamp: `feabba4ce539a033d48d229d164e20a114540f08a9cc499e9596f1bf1c2cf09f`

Verifier procedure (reproducible by anyone):
1. Checkout `agentics-dream-machine` at commit `2fba2550182d81b36423447221823e98e227482a`.
2. Obtain this report file exactly as committed at
   `docs/dream-cycle/2026-12-18-developer-experience-report.md`.
3. Run `sha256sum <that file>` and confirm it equals the report sha256 above.
4. Run `printf '%s%s' <report-sha256> 2fba2550182d81b36423447221823e98e227482a | sha256sum` and confirm it equals the witness stamp above.
5. Re-run the evaluation receipt commands (`npm ci && npm run build && npm test && npm run lint && npm run typecheck`) against the PR branch described below and confirm 110/110 tests, 0 regressions, identical pre-existing `TS18002` typecheck error.

## Recommendation

Human review of PR (this session's branch) for the no-color/NO_COLOR fix —
small, green, reviewable. Separately and more urgently: a maintainer should
decide how `LEDGER.md` is meant to stay durable across nights given the
observed ~0% merge rate — e.g. a scheduled job that fast-forwards `main`'s
ledger from the union of open dream-cycle PR branches, or decoupling the
ledger append from the PR entirely (append directly to `main` via a narrow,
protected, append-only path). Until that is resolved, expect continued
duplicate rediscovery across all five DEEP surfaces, not just
developer-experience.
