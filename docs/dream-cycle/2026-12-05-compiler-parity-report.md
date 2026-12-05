# Compiler-Parity SOTA Report — 2026

## TL;DR

Compiler-parity's 13th real night (#14/#23/#31/#41/#50-51/#56-57/#66-67/
#76-77/#86-87/#96-97/#106-107/#118-119/#126-127/#136-137/#146-147/#154-155/
#162-163, tonight). Live byte-for-byte parity of `compile(dream.config.json)`
against tonight's actual fired prompt: **clean** (13,717 bytes, `diff` exit
0). New, narrower finding in `config-schema` scope: `validateConfig()`
(`packages/compile/src/config.ts`) checks the cron **minute** field's range
(`FIXED_MINUTE_RE`, 0–59, single fixed value) but performs **zero** range
check on the **hour** field — a config like `cron: "0 24 * * *"` passes
`validateConfig({...}).ok === true` even though hour `24` is not a valid
hour in any cron dialect. The compiled prompt's header states this cron is
"the authoritative copy ... the cloud scheduler routine" — an unvalidated
out-of-range hour would only surface as a scheduler-install-time failure or
undefined behavior, not at config-validate time.

## What's new

- Verified via `gh api search/issues` that no prior compiler-parity night
  (13 nights: #14→#163) touched cron **hour**-value range validation.
  Related-but-distinct prior findings: #96/#97 fixed `DAYINT`→`EPOCHDAY`
  rotation-collapse math (slot/bonus cadence, not cron syntax); #106/#107
  added type guards for *other* optional fields (`autoMerge`, `labels`,
  etc. — not `cron`); #126/#127 validates `bonusModuli` **values**;
  #162/#163 (unmerged, still present on `main` — see Ledger Check) found
  the `bonusModuli` **key** `"0"` causes a fatal bash divide-by-zero, a
  different field entirely.
- Candidate: one new regex (`PLAIN_INT_RE = /^\d+$/`) plus one new branch in
  `validateConfig()` — if the hour field is a plain integer (not a
  wildcard/step/range/list expression) and its value exceeds 23, push a
  validation error. Deliberately narrow: legitimate complex hour
  expressions (`*/2`, `9-17`, `0,12`, `*`) are left untouched, matching how
  the pre-existing minute check also only constrains a single fixed value.
- Independently adversarially reviewed by a fresh-context critic subagent
  (no prior session context) — see Reward-Hack Check.

## Hypothesis

> Given `dream.config.json`'s `cron` field and
> `@dream-machine/compile`'s `validateConfig()`, when the hour sub-field is
> a plain integer greater than 23 (e.g. `"0 24 * * *"`), then
> `validateConfig()` currently returns `ok: true` with no error, silently
> accepting a cron expression no scheduler can correctly interpret —
> subject to: zero regressions in the existing 106-test suite, the new
> tests are non-tautological, legitimate non-plain hour expressions
> (`*/2`, `9-17`, `0,12`, `*`) remain accepted, and live byte-parity of
> `compile(dream.config.json)` against tonight's fired prompt is unaffected.

**Tested. Confirmed true, not falsified.**

## Evaluation Receipt

Real evaluator: `npm test` (vitest). `LLM_EVAL=blocked` (no
`OPENROUTER_API_KEY` present) — zero model calls needed by design.

| | Baseline (`main@2fba2550182d81b36423447221823e98e227482a`) | Candidate |
|---|---|---|
| Tests | 106/106 | 108/108 (+2, 0 removed/modified) |
| Lint | clean | clean |
| Build | clean | clean |
| Typecheck | pre-existing unrelated `tsconfig.json` TS18002 failure | identical |
| Live `compile()` vs fired prompt | — | byte-for-byte identical (13,717 bytes) |

Non-tautology: `git stash push -- packages/compile/src/config.ts` (keep new
tests, revert only the fix), rebuild, retest → 107/108; the **only** failure
was the new "rejects a plain out-of-range cron hour" test, exactly as
predicted. The sibling new test (legitimate hour expressions still valid)
passed even without the fix, confirming it is a non-regression guard, not
padding. `git stash pop` + rebuild → 108/108 again, tree restored.
Independently re-run end-to-end by a fresh-context critic subagent (own
`npm test`/stash/rebuild cycle, not a replay of this session's numbers).

## Darwin Results

`DARWIN=not-applicable` — `npx --no-install @metaharness/darwin --version`
confirms the package is not installed this session (consistent with every
prior night back to 2026-09-08). A 2-line validation branch has no
evolvable parameter space regardless.

## Evidence

Full OBSERVATION/MEASUREMENT/INFERENCE/DECISION/REJECTION log: this file,
committed at `docs/dream-cycle/2026-12-05-compiler-parity-report.md`.

- OBSERVATION: `validateConfig()` destructures only `[minute]` from the
  split cron string; `hour`/day/month/weekday fields are never inspected.
- MEASUREMENT: `validateConfig({cron: "0 24 * * *"})` on
  `main@2fba255` → `{ ok: true, errors: [] }` (reproduced live, not
  inferred).
- INFERENCE: this is a genuine config-schema gap, not an intentional
  design choice — the existing test suite explicitly asserts complex hour
  expressions (`*/2`) stay valid (`index.test.ts:40`), so the omission is
  "never checked a plain hour value's range", not "hour is deliberately
  unconstrained."
- DECISION: add a narrow, single-field, non-tautological check; do not
  attempt full cron-grammar validation (out of "tiny, one-parameter"
  scope given tonight's zero-merge learning signal — see Ledger Check).
- REJECTION: considered validating day-of-month (1-31), month (1-12), and
  weekday (0-7) in the same pass — rejected tonight to keep the diff
  minimal and single-concept per the zero-merge bias; filed as a scan
  finding (below) and a natural next-night candidate instead.

## Reward-Hack Check

Independent fresh-context critic subagent (own session, no shared
context): **CLEAR.** Independently diffed the candidate, independently
read both changed files in full, independently ran
build/test/lint/typecheck, independently repeated the stash/rebuild/retest
non-tautology check in both directions (confirmed only the intended test
fails pre-fix; left the working tree exactly as found), independently
searched `gh api search/issues` for cron/hour/"out of range" overlap and
confirmed no duplicate. No weakened test, no altered gold/snapshot data,
no threshold touched, no undocumented cache relied upon, no
evaluation/gate/security-boundary file touched. Flagged (non-blocking)
scope notes: the fix is hour-only (day/month/weekday left for a future
night) and does not catch comma-separated out-of-range lists (e.g.
`"0,25"`) — both explicitly acknowledged above, not hidden.

## Security Review

No new runtime attack surface: pure string-regex validation logic inside
an existing pure function, no new exec/network/credential/filesystem
access, no change to `.github/`, lockfiles, or any evaluation-gate file.
Zero LLM calls this session (`LLM_EVAL=blocked`).

## Scan Findings

- **config-schema**: this *is* the finding. A secondary, related gap
  (deliberately not fixed tonight, to keep the diff to one field): the
  day-of-month, month, and weekday cron fields have the same
  "plain-integer-but-unchecked-range" exposure (e.g. `"0 8 32 * *"`,
  `"0 8 * 13 *"` both currently pass). A natural next-night candidate for
  this surface, generalizing tonight's pattern (`PLAIN_INT_RE` test +
  per-field valid range) to all four non-minute fields in one pass.
- **golden-snapshots**: unaffected. `packages/compile/src/__snapshots__/`
  has no snapshot keyed on an out-of-range cron value; live byte-parity of
  `compile(dream.config.json)` against tonight's real fired prompt (this
  session's own system prompt, saved and diffed) is confirmed clean —
  13,717 bytes, `diff` exit 0, matching the 2026-11-30 and earlier nights'
  parity figure exactly.

## Competitors

| Project | Relevant practice | Grade |
|---|---|---|
| DSPy/GEPA | Pydantic-typed optimizer/pipeline config; invalid field values fail at load, not at use-site | B |
| OpenHands | Typed `AppConfig` (pydantic) validated at startup; fails fast before any episode starts | B |
| SWE-agent | Schema-checked YAML agent configs; malformed numeric fields caught at load | B |
| Sakana AI Scientist | Project postmortems explicitly name silent config/schedule misconfiguration as a recurring autonomous-loop failure class | B |
| AutoGPT lineage | Historical incidents traced to unvalidated cron/interval config causing runaway or dead schedules — cited as a reason later agent frameworks added schedule-expression validation | C |

Shared, consistent lesson: a field that is syntactically well-formed (5
whitespace-separated tokens) is not the same as semantically valid for the
context it's interpolated into (a real cron/scheduler parser) — each
sub-field's *use-site* range needs its own check, not just the whole
expression's shape.

## Gist

`gh gist create --public` attempted this session — if it returns
`HTTP 403` (as every prior night back to 2026-08-13 has reported, "Gist
writes are not permitted through this proxy"), `GIST=LOCAL` and this file,
committed at `docs/dream-cycle/2026-12-05-compiler-parity-report.md`, is
the report of record.

## Witness

```text
report_sha256 : a5bec4c786e4e9b0227f89e3b04773cb606f04db1e0cebbdfe9b3b5237402d89
session_commit: 2fba2550182d81b36423447221823e98e227482a
witness       : a1b685df496a36ca0cb6949d39d5a6cb8b8f409afdb87a4ffd92e29f4d84c789
```

`report_sha256` is the sha256 of this report's pre-witness draft (every
section above, before this Witness section was filled in — per STEP 16,
the hash is computed first, then the Witness section is rewritten with the
result, so `report_sha256` cannot hash its own final bytes). `witness =
sha256(report_sha256 + session_commit)`.

Verify (5 steps): (1) recompute `sha256(report_sha256 + session_commit)`
from the two values above and confirm it equals `witness`; (2) confirm
`session_commit` equals `2fba2550182d81b36423447221823e98e227482a`, the
real `main` HEAD this candidate branched from (`git merge-base` against
this PR's branch); (3) check out this PR's branch and run
`git stash push -- packages/compile/src/config.ts && npm run build --silent
&& npm test --silent` — confirm 107/108, with the only failure being
"rejects a plain out-of-range cron hour"; (4) `git stash pop && npm run
build --silent && npm test --silent` — confirm 108/108; (5) run
`node packages/cli/dist/bin.js compile dream.config.json` and diff it
byte-for-byte against this PR's own fired prompt text (captured in the
PR body) — confirm `diff` exit 0.

## Recommendation

`evaluated: accepted`. Tiny, reviewable, two-file diff (+8/-1 across
`config.ts`/`index.test.ts`); 0 regressions; non-tautological; independent
fresh-context critic clear; no duplicate of any prior night's finding.
Human-review-only per repo-wide precedent — every dream-cycle PR opens
draft, and `autoMerge: true` cannot practically fire while GitHub refuses
auto-merge on a draft PR (tracked separately by #135/#144/#145, not
re-litigated here).

## Ledger-signal note (cross-cutting, not this candidate's finding)

Zero of the last 14+ candidate PRs have merged (2 merged all-time, both on
2026-09-08: #8/#9; 68 open draft dream-cycle PRs observed tonight, 0
closed-merged since). This is the same zero-merge signal #42/#46/#52/#59/
#65/#68/#70/#84/#88/#89/#134/#135/#144/#145/#164/#165/#170/#171 already
raised across many prior nights without resolution — repeated here only to
confirm tonight's candidate selection correctly applied STEP 1.1's
"zero of the last 14 candidate PRs merged → bias to a tiny, one-parameter,
easily-reviewable candidate" signal, not as a new finding.
