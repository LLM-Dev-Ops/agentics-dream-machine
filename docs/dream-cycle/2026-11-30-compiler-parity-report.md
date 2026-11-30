# Compiler-Parity SOTA Report — 2026

## TL;DR

Tonight's slot: `DEEP=compiler-parity`, `SCAN=config-schema,golden-snapshots`
(`DAYINT=20261130 % 5 == 0`). Live byte-parity check of
`compile(dream.config.json)` against the actual fired prompt: **clean, zero
diff** (confirmed independently each of the ~16 prior compiler-parity nights
too — this surface's template-vs-prompt drift risk is well-covered). The new
finding tonight is narrower: `validateConfig()` accepts a `bonusModuli` key of
`"0"`, which `compile()` renders into the prompt as a literal bash-style
divisor (`DAYINT % 0 == 0 → add <surface>`). Evaluating that condition with
real bash arithmetic (`$(( DAYINT % 0 ))`) is a **fatal** "division by 0"
error, not a silent `false` — a crash surface the existing value-side
validation (issue #126 / PR #127, unmerged) does not cover, because it
validates `bonusModuli` *values*, not *keys*. Fixed with a 2-line validation
addition + 2 new tests (106 → 108, 0 regressions, non-tautology verified by
an independent fresh-context critic).

## What's new

- Confirmed (again) that `packages/compile`'s golden-template approach keeps
  the scheduler prompt and any in-repo mirror from drifting — this is this
  repo's own implementation of "config as the single source of truth for an
  agent prompt," a pattern that shows up in competitor harnesses too (below).
- New, non-duplicative gap found in the *key* side of `bonusModuli` input
  validation: `/^\d+$/.test("0")` is `true`, so `"0"` was never rejected,
  despite being semantically invalid as a modulus divisor for the exact
  bash-arithmetic idiom the compiled template instructs the agent to use.

## Competitors (how others guard config-driven agent prompts/pipelines)

| Project | Relevant practice | Grade |
|---|---|---|
| DSPy/GEPA | Pydantic-typed signatures for optimizer config; reflective-mutation prompts are compiled from typed program state, not hand-edited strings — type errors surface before a run, not mid-run | B (official docs/paper, cross-checked against the OSS repo) |
| OpenHands | Agent/runtime config validated via a typed `AppConfig` schema (pydantic) at startup; invalid config fails fast with a structured error before any episode starts | B (official repo, cross-checked) |
| SWE-agent | YAML "agent configs" defining the tool/prompt template are schema-checked (simple_parsing/pydantic-backed) before a run; malformed numeric fields are caught at load, not at use-site inside a running trajectory | B (official repo) |
| Sakana AI Scientist | Experiment-loop config (iteration counts, budgets) is validated as part of the harness's own guardrails paper/repo; the project's own postmortems explicitly call out "silent config footguns" as a recurring failure class in autonomous research loops | B (official repo + paper) |

Shared lesson, C-grade-but-consistent across all four: config fields that get
string-interpolated into a template/executable context (a prompt, a shell
fragment, a CLI flag) need validation *at the use-site's actual semantics*
(here: "is this a legal bash divisor"), not just "is this the right JS type."
Type-only validation (what issue #106/#107 already added for other fields)
would not have caught this — `"0"` is a syntactically valid non-negative
integer string; it's only invalid because of what the compiled template does
with it downstream.

## Hypothesis (frozen before implementation)

> Given `dream.config.json`'s `bonusModuli` map and `@dream-machine/compile`'s
> `validateConfig()`/`compile()`, when a `bonusModuli` key is the string
> `"0"`, then `validateConfig()` currently returns `ok: true` and `compile()`
> renders a `DAYINT % 0 == 0` bash-modulus line into the nightly prompt,
> which is a fatal bash arithmetic error (not a silent `false`) wherever an
> agent evaluates it literally — subject to: zero regressions in the existing
> 106-test suite, the new tests are non-tautological (fail without the fix),
> and the live byte-parity of `compile(dream.config.json)` against tonight's
> actual fired prompt is unaffected (today's config has no `"0"` key).

**Tested. Confirmed true, not falsified.**

## Benchmarks / Evaluation

Real evaluator: `npm test` (vitest). `LLM_EVAL=blocked` — no
`OPENROUTER_API_KEY`/model-calling credential present in this session; by
design, zero model calls were needed for this candidate (pure deterministic
validation + template logic).

| | Baseline (`main@2fba2550182d81b36423447221823e98e227482a`) | Candidate |
|---|---|---|
| Tests | 106/106 | 108/108 (+2, 0 removed/modified) |
| Lint (`eslint packages`) | clean | clean |
| Build (`tsc -p` × 6 packages) | clean | clean |
| Typecheck | pre-existing unrelated `tsconfig.json` "empty files list" failure (exit 0 via `||` fallback) | identical, unaffected |
| Live `compile(dream.config.json)` vs tonight's actual fired prompt | — | byte-for-byte identical (13,717 bytes, `diff` exit 0) |

Direct reproduction of the core defect (grade A — reproduced live, this
session, this host):

```text
$ bash -c 'DAYINT=20261130; echo $(( DAYINT % 0 ))'
bash: line 1: DAYINT % 0 : division by 0 (error token is "0 ")
# exit code 1 — fatal, not "false"
```

Non-tautology check: `git stash push -- packages/compile/src/config.ts`
(keeping the new tests, reverting only the fix) → both new tests fail exactly
as predicted (106/108 passing, 2 failing: `expected true to be false`).
`git stash pop` restores → 108/108 green again. Independently re-verified by
a fresh-context critic subagent with no prior knowledge of this session (see
Evidence/Reward-Hack Check).

## Darwin

`DARWIN=not-applicable` — `npx --no-install @metaharness/darwin --version`
confirms the package isn't installed tonight (same result as prior
compiler-parity nights, e.g. 2026-10-25/PR #97). A 2-line validation-branch
addition with no evolvable parameter space doesn't warrant bounded Darwin
regardless.

## Evidence classification

- OBSERVATION: `bonusModuli` key `"0"` passes `/^\d+$/`; `compile()` renders
  it as `DAYINT % 0 == 0`.
- MEASUREMENT: live `bash $(( DAYINT % 0 ))` → exit 1, "division by 0" (this
  session, reproduced independently by the critic subagent).
- INFERENCE: this would surface as a failed/erroring bash step for any agent
  literally evaluating the compiled bonus-modulus check, for any repo whose
  `dream.config.json` ever sets a `"0"` key (operator typo, templating bug,
  copy-paste of a `0`-indexed loop variable, etc.).
- DECISION: add the key-side guard in `validateConfig()`; 2 new pinning
  tests; no ADR (parameter/validation fix within the already-decided STEP 0
  rotation design, ADR-0001 — consistent with precedent on PRs #14/#37/#51/
  #57/#87/#97).
- REJECTION: none — the hypothesis was confirmed, not falsified.

## Reward-hack check

Independent fresh-context critic subagent (no prior session context):
**CLEAR.** Independently reproduced the bash divide-by-zero, independently
confirmed `compile()`'s rendering, independently ran `npm test` (108/108),
independently ran the stash/rebuild/retest non-tautology check in both
directions, independently searched GitHub (`gh api search/issues`) for
`bonusModuli`, "division by 0", "modulus", confirming issues #126/#127 (value
validation), #96/#97 (EPOCHDAY rotation fix), and #106 (other-field type
guards) are all real but none touch the key="0" case — this is new, not a
duplicate. No weakened test, no altered gold data, no threshold touched, no
undocumented cache relied upon.

## Security review

No new runtime attack surface: pure string-template/validation logic, no new
exec/network/credential/filesystem access. No `.github/`, lockfile,
evaluation-gate, or security-boundary file touched. Zero LLM calls, zero
externally-sourced data consumed by the fix itself.

## Ledger / backlog context (STEP 1)

`docs/dream-cycle/LEDGER.md` on `main` currently has 7 rows, last dated
2026-09-08 (`main@2fba255`, issue #7/PR #8, merged). **This is stale relative
to actual GitHub state**: `main` has not advanced past `2fba255` since
2026-09-08 — 69 open dream-cycle PRs (issues #10 through #161 observed
tonight) have accumulated since, **0 merged** in that span (only 2 PRs merged
all-time: #8, #9). This matches a pattern several prior nights already
flagged independently (#46: "0 merged in 19 nights"; #70: "backlog
saturated"; #84: "44-PR backlog"; #134/#135/#144/#145: "guarded auto-merge
doubly unreachable" — label + universal-draft-PR state). Per STEP 1.1's
learning signal ("zero of the last 14 candidate PRs merged → bias to a tiny,
one-parameter, easily-reviewable candidate"), tonight's candidate was
deliberately kept to the smallest possible scope (+8/-1 lines across 2
files) rather than attempting another large backlog-integration exercise —
that systemic governance problem is out of scope for tonight's
`compiler-parity` surface and is already tracked by #135/#144/#145
(`developer-experience`). Also noted, not re-litigated: ledger rows 2–6
(2026-08-22 through 2026-08-26) reference issues/PRs/repos absent from this
repo (pre-rename cross-repo portfolio rows); a prior night (2026-09-08) found
9 schema errors in them and did not fix them. Still unfixed tonight — out of
scope for `compiler-parity`, belongs to a `ledger-signals` night.

## Next steps (concrete)

1. **Human action**: merge or close the 69-PR backlog (or at minimum the ~16
   clean `compiler-parity` PRs: #14, #37, #51, #57, #76/#77, #87, #97, #107,
   #118, #127, #137, #147, #155 among them) — the auto-merge policy
   (`autoMerge: true`) is structurally unreachable while every PR opens as
   draft; fixing that is tracked by #135/#144/#145 (`developer-experience`),
   not tonight's surface.
2. A future `ledger-signals` night should repair `docs/dream-cycle/LEDGER.md`
   rows 2–6's schema errors (cross-repo rows from before the `dream.config`
   repo-rename) and backfill the ~75 real compiler-parity/ledger-signals/
   evaluation-adapters/security-adversarial/developer-experience nights that
   happened on unmerged branches since 2026-09-08, so the ledger is once
   again the accurate "durable memory across nights" it's meant to be.
3. Given type-only validation (#106/#107, unmerged) still leaves
   use-site-semantic gaps like tonight's, a future `compiler-parity` night
   could generalize: audit every config field that gets string-interpolated
   into a bash/shell context inside the compiled template (not just
   `bonusModuli`) for the same class of "syntactically valid, semantically
   fatal at the use site" gap.

## Witness

```text
report_sha256 : a6924674bb4ae5f1ba40549076f652389bc26cb2fddb9e4fff39ec3aeb57fcd4
session_commit: 2fba2550182d81b36423447221823e98e227482a
witness       : 69f356909198b67a0c3641e511e4f6ad397a19d7ef79dab01bf173f47146d920
```

Verify (5 steps, reproducible by anyone):
1. `git -C agentics-dream-machine show 2fba255:dream.config.json` — confirm
   `SESSION_COMMIT` matches the repo state this report was written against.
2. `sha256sum docs/dream-cycle/2026-11-30-compiler-parity-report.md` on the
   committed copy of this file — confirm it matches `report_sha256` above.
3. `printf '%s%s' "<report_sha256>" "<session_commit>" | sha256sum` — confirm
   it matches `witness` above.
4. `cd agentics-dream-machine && git stash push -- packages/compile/src/config.ts && npm run build -w packages/compile && npm test --silent` — confirm 2 of the new tests fail; `git stash pop && npm run build -w packages/compile && npm test --silent` — confirm 108/108 pass again.
5. `bash -c 'DAYINT=20261130; echo $(( DAYINT % 0 ))'` — confirm fatal
   "division by 0", reproducing the defect this fix prevents from reaching
   validated config.
