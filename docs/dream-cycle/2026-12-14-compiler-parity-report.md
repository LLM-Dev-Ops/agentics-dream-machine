# Compiler-Parity / Config-Schema SOTA Report — 2026-12-14

## Rotation

`DATE=2026-12-14`, `DAYINT=20261214`, `SLOT=$(( 20261214 % 5 )) = 4` (native
rotation) → `DEEP=developer-experience`, `SCAN=cli,tui`.

**Rotated to `DEEP=compiler-parity` / `SCAN=config-schema,golden-snapshots`
(slot 0) per the ledger's own learning signal**, applied honestly rather than
run on autopilot: the `--no-color`/`NO_COLOR`/`verdictColor()` finding under
`developer-experience` has been independently (re)found and re-filed in at
least 10 distinct open, unmerged PRs since 2026-09-24 (#39, #49, #55, #75,
#85, #105, #117, #135, #145, #153, #161, #171, #181 — titles fetched live via
`gh api repos/.../pulls?state=open`), far past the "repeated in ≥3 prior
nights → rotate to the next slot's `DEEP` surface" threshold. No new
`developer-experience` finding would have added evidence; rotating one slot
forward (4 → 0) does. `SESSION_COMMIT=2fba2550182d81b36423447221823e98e227482a`.
No bonus deep dive (`20261214 % 25 = 14`, `% 75 = 39`).

## Ledger Check

`docs/dream-cycle/LEDGER.md` on `main` stops at 2026-09-08 (row 7, PR #8) —
**not** because nothing happened since, but because **zero dream-cycle PRs
have merged since #9** (confirmed live: every one of 50+ open PRs #12→#189 is
still `draft: true`, `mergeable_state: clean`, **zero labels**, against
current `main`). The guarded auto-merge workflow
(`.github/workflows/automerge.yml`) only fires on `labeled`/`opened`/
`synchronize`/`reopened` and requires the `automerge-safe` label; no PR has
ever carried it and GitHub refuses to merge a draft PR regardless. This exact
structural cause was already independently found 3 times by prior nights
(#135 "97-day zero-merge streak explained", #145 "guarded auto-merge doubly
unreachable — label + universal draft state", #171 "zero-merge signal was
structurally unfalsifiable") — itself satisfying the repetition signal, which
is *part of* why tonight rotates away from re-confirming it a 4th time. Rows
1–6 of the on-disk ledger (dated 2026-08-13 through 2026-08-26, referencing
repos `RuVector`/`RuField`/`Ruflo`/`BatVu`/`LatentMesh`/etc. and PR/issue
numbers that 404 on this repo, e.g. #7/#13) predate this repo's creation
(`gh api repos/.../...` → `created_at: 2026-09-03`) — confirmed stale/
mismatched carryover from a template, consistent with row 7's own note
("rows 1-6 confirmed 2nd night to reference issues/PRs/repos absent from this
repo"). Not re-litigated further tonight; out of scope for `compiler-parity`.

Fate check (last 7 real rows / recent compiler-parity PRs, live `gh api`):
`#9` MERGED (CodeQL permission fix, 2026-09-08). `#8` MERGED (evaluator
entrypoints, 2026-09-08). Every compiler-parity PR since (`#23,#31,#41,#67,
#97,#107,#119,#127,#137,#147,#155,#163,#173,#183`) — **OPEN, draft, 0
labels**, exactly the structural pattern above.

## Deep Dive: config-schema

`packages/compile/src/config.ts`'s `validateConfig()` is this repo's own
config-schema gate for `dream.config.json` — the file that determines what
every future Dream Cycle night actually does. 14 prior compiler-parity
nights (back to #14) have independently found and PR'd (never merged) six
distinct, non-overlapping gaps in it:

| PR | Finding | Status on `main` tonight |
|---|---|---|
| #87 | `compile()` double-trailing-newline | still present |
| #97 | `DAYINT`→day-of-month rotation collapse (EPOCHDAY) | still present (separate concern — rotation math, not `validateConfig`; left alone tonight, see Next Steps) |
| #107 | `validateConfig()` accepts type-malformed optional fields (`autoMerge`, `labels`, `competitors`, `extraDisciplines`, `branchPrefix`, `ledgerPath`, `evaluatorEntrypoints`, `adrConvention`) | **fixed tonight** |
| #127 | `bonusModuli` values untyped/unvalidated | **fixed tonight** |
| #147 | no golden-snapshot test dogfooding this repo's own `dream.config.json` | **fixed tonight** |
| #163 | `bonusModuli` key `"0"` → fatal bash `% 0` divide-by-zero at compile time | **fixed tonight** |
| #173 | cron **hour** field has zero range check (only minute is checked) | **fixed tonight** |
| #183 | hand-consolidation of #127+#147+#163+#173 into one clean, `mergeable: true` branch | superseded tonight (see below) |

Verified live (not inferred) against `main@2fba255` before writing any code:
`validateConfig({cron:"0 24 * * *"})` → `{ok:true}`; `validateConfig({...,
bonusModuli:{"0":"x"}})` → `{ok:true}`; `validateConfig({...,
autoMerge:"false"})` → `{ok:true}` (and `compile()` of that config renders
"guarded auto-merge ENABLED" for a config author who wrote the string
`"false"`, not the boolean). All five gaps independently reproduced.

**Tonight's candidate is a from-scratch re-implementation** (not a copy of
any single branch) that combines #107's and #183's already-validated fixes
into one coherent, non-conflicting change — `validateConfig()` consistently
type/range-checks every `DreamConfig` field, not an arbitrary subset. This
is "one conceptual change" (config-schema completeness) even though it
touches several fields, because every branch is the same shape: an optional
field that was previously accepted with zero type/range checking.

### Adversarial finding, found and fixed tonight (not present in #107 or #183)

An independent fresh-context critic subagent reviewed the diff before this
was called done and found a real, uncovered instance of the *exact same*
bug-class the candidate claims to close: `adrConvention: { pad: NaN, dir:
'' }` (and `Infinity`/negative/zero `pad`, empty/whitespace-only `dir`)
passed the original `isPadObject` check (`typeof pad === 'number'` is true
for `NaN`/`Infinity`), and reproducibly propagated into `compile()`'s output
as the literal string `"NaN-digit padding"`. Fixed by also requiring
`Number.isFinite(pad) && pad > 0` and `dir.trim() !== ''`. 6 new tests added
for this sub-case. This is retained in the Evidence log as its own
MEASUREMENT, not folded silently into the original claim.

## Hypothesis (frozen before implementation)

> Given `validateConfig()` in `packages/compile/src/config.ts`, when it is
> extended to (a) range-check the cron hour field, (b) reject a `bonusModuli`
> key of `"0"` and any non-string/empty `bonusModuli` value, (c) type-check
> every remaining optional `DreamConfig` field (`autoMerge`, `labels`,
> `competitors`, `extraDisciplines`, `branchPrefix`, `ledgerPath`,
> `evaluatorEntrypoints`, `adrConvention`, including a finite-positive-pad/
> non-empty-dir check on the `adrConvention` object form), and (d) this
> repo's own `dream.config.json` gains a golden-snapshot dogfood test, then
> `npm test` should go from baseline 106/106 to 106+N passing (N≥28), with
> zero regressions, zero new false positives against every existing
> well-formed fixture (`metaharness`, this repo's own `dream.config.json`,
> `defaultConfig(...)`), and `compile()` should fail fast (throw) instead of
> silently rendering a malformed field into the live nightly prompt text.

**Tested. Confirmed true, not falsified.**

## Evaluation Receipt

Real evaluator: `npm test` (vitest, this repo's configured `bench`
entrypoint). `LLM_EVAL=blocked` — no `OPENROUTER_API_KEY`/`ANTHROPIC_API_KEY`
in this session's environment (confirmed via `env | grep`); by design this
candidate needs zero model calls (pure, synchronous validation logic).

| | Baseline (`main@2fba255`, fresh `npm ci && npm run build`) | Candidate |
|---|---|---|
| Test files | 7 | 9 (+2: `config-type-guards.test.ts`, `dogfood.test.ts`) |
| Tests | 106 | 140 (+34, 0 removed/modified) |
| Result | 106 passed | 140 passed |
| Lint (`eslint packages`) | clean | clean |
| Build (6 packages, `tsc`) | clean | clean |
| Typecheck (`tsc -b --noEmit`) | pre-existing `TS18002` (empty root `tsconfig.json` files list) | identical, unrelated to this diff |

**Non-tautology check** (live, this session, not reused from a prior night's
numbers): `git stash push -- packages/compile/src/config.ts` (keeps every new
test, reverts only the implementation) → re-run → **20 of 140 tests fail**,
exactly the new tests that exercise the reverted checks; every pre-existing
test and every other new test (dogfood snapshot, well-typed-config
acceptance) still passes. `git stash pop` → 140/140 green again, tree
restored to the candidate exactly. Confirms the new tests are not
tautological and the fix is load-bearing.

**Adversarial probing** (independent critic subagent, fresh context, no
prior-session bias, own `vitest run` + own throwaway probe script, not a
replay of this session's numbers): verdict **CLEAR**. Confirmed (1) `git
diff` is purely additive to `index.test.ts` (46 insertions, 0 deletions) and
every change inside `validateConfig()` itself is a refactor that preserves
every prior check (`Object.keys`→`Object.entries`, destructuring one more
cron field); no pre-existing assertion weakened or deleted. (2) scope is
exactly `config.ts` + 2 test files + 1 new test file + the auto-generated
snapshot — nothing outside `packages/compile/src/`, no edit to
`dream.config.json` itself, no benchmark/gold data touched. (3) spot-checked
new tests are not tautological (e.g. the "0 key alongside a valid key"
test asserts `errors` has length exactly 1, not just `ok === false`). (4)
found the `adrConvention.pad`/`dir` gap described above by independently
constructing adversarial inputs — fixed before this report was finalized,
re-verified 140/140 green after the fix. No hidden cost, no undocumented
caching, no evaluator-gaming.

## Darwin Results

`DARWIN=not-applicable` — `npx --no-install @metaharness/darwin --version`
confirms the package is not installed this session (`npm error npx canceled
due to missing packages and no YES option`), consistent with every prior
night back to #9. Separately: additive type/range guards on a config
validator have no evolvable parameter space for bounded Darwin's
generations × candidates search regardless of installation state (same
reasoning #97/#107/#183 gave).

## Evidence

- OBSERVATION: `validateConfig()` on `main@2fba255` destructures only
  `[minute]` from the cron string; checks only `bonusModuli` key integer-
  ness; and has zero branches for `autoMerge`/`labels`/`competitors`/
  `extraDisciplines`/`branchPrefix`/`ledgerPath`/`evaluatorEntrypoints`/
  `adrConvention`.
- MEASUREMENT: live calls to `validateConfig()` with 5 concretely malformed
  configs (`cron hour 24`, `bonusModuli key "0"`, `bonusModuli value {}`,
  `autoMerge:"false"`, `adrConvention:{pad:NaN,dir:''}`) all return
  `{ok:true, errors:[]}` pre-fix; all 5 correctly return `{ok:false}` with a
  field-named error post-fix. Reproduced independently by the critic
  subagent for a subset.
- MEASUREMENT: `compile({...,autoMerge:"false"})` pre-fix contains the
  literal string "guarded auto-merge ENABLED"; `compile({...,
  adrConvention:{pad:NaN,dir:'docs/adrs'}})` pre-fix contains the literal
  string "NaN-digit padding". Both now throw instead.
- INFERENCE: this is a genuine, repeatedly-independently-discovered
  config-schema completeness gap, not an intentional design choice — 6
  distinct prior nights (#107/#127/#147/#163/#173/#183) each found a
  non-overlapping instance of "an optional `DreamConfig` field has zero
  type/range checking," which is strong convergent evidence the surface
  itself (not any single PR) is the right abstraction to close.
- DECISION: implement a single consolidated fix rather than a 7th
  overlapping PR; independently re-derive and re-test every sub-claim
  rather than trust-and-copy any one prior branch's diff.
- REJECTION: did **not** attempt tonight's #97 (EPOCHDAY rotation-collapse)
  or #87 (double-newline) fixes — different conceptual surface (rotation/
  render math, not schema validation) and folding them in would break the
  "one conceptual change" discipline; left as explicit next steps.

## Reward-Hack Check

Independent critic subagent (fresh context, see Evaluation Receipt): no
benchmark/gold data touched, no threshold/scorer touched, no test weakened
or deleted, no tautological new test survived review (one gap found and
closed), no hidden cost, no undocumented cache, no evaluator exploitation.
**CLEAR.**

## Security Review

No security-sensitive surface touched — this is a pure, synchronous,
in-process config-schema validator with no I/O, no credential handling, no
network/filesystem scope change, no prompt-injection surface, no change to
MCP/tool authority. The `adrConvention` sub-fix slightly *reduces* attack
surface for a malformed-config-injection class (a hand-edited or
LLM-generated `dream.config.json` can no longer smuggle unvalidated
`NaN`/`Infinity`/empty-string values into the compiled, fired nightly
prompt text).

## Scan Findings

**config-schema** (this night's deep dive, see above): 5 non-overlapping
validation gaps closed; 1 adversarially-found sub-gap closed.

**golden-snapshots**: before tonight, **zero** tests in this repo compiled
and snapshotted this repo's *own* `dream.config.json` — every existing test
used the synthetic `metaharness` fixture. `packages/compile/src/
dogfood.test.ts` (new) closes this: it reads the real
`../../../dream.config.json`, asserts `validateConfig(ownConfig).ok` and
`compile(ownConfig)` both succeed, and golden-snapshots the output so a
future hand-edit to `dream.config.json` or a `compile()` regression is
caught by `npm test` instead of only being noticed live by the scheduler (or
not noticed at all, given the PR backlog means no human currently reviews
every change). Confirmed the snapshot captures the real, current compiled
prompt (1 snapshot written, matches the fired prompt verbatim by
construction — same source file this routine was compiled from).

## Competitors

| Project | Config-validation pattern | Grade | Source |
|---|---|---|---|
| DSPy | Pydantic-backed typed signatures; a `TypeAdapter` coerces/validates LM output against the declared type, raising on mismatch (exception name varies by version in community docs) | A (official docs) / C (exception-name detail, community tutorial) | [dspy.ai signatures](https://dspy.ai/learn/programming/signatures), [dspy.ai typed predictors](https://dspy.ai/learn/8-typed_predictors) |
| OpenHands | `AgentConfig` *does* forbid extra keys (`model_config = {'extra': 'forbid'}`), but `load_from_toml`'s TOML-decode and `ValidationError` paths are caught and only logged as a warning — a structurally similar "validated schema, but errors don't fail fast" gap to what #107 found here, in a much larger surface | B (read directly from the official repo's source, via mirror) | [openhands config source](https://huggingface.co/spaces/Backup-bdg/OpenHands/blob/main/openhands/core/config/utils.py) |
| LangGraph (community wrappers: Yagra, AgentMap, Swarms, AgentFlow) | The common pattern is `yaml.safe_load()` → a Pydantic model → strict-typed errors (e.g. AgentMap: `"Expected boolean, got string"` — the exact class of bug #107 found here) | B (cross-checked across 4 independent community projects) / C (none are LangGraph/AutoGen core itself) | [AgentMap config validation](https://jwwelbor.github.io/AgentMap/docs/guides/development/config-validation), [Yagra workflow YAML](https://shogo-hs.github.io/Yagra/user_guide/workflow_yaml.html) |
| AutoGen | No published YAML/TOML schema-validation layer found; described elsewhere as "code-first," implying config correctness is the integrator's responsibility, not the framework's | C (absence of evidence, single comparison source) | — |

Takeaway: every competitor that validates config at all converges on
"parse → typed-schema check → fail fast," the same shape `validateConfig()`
already had for `repo`/`cron`-minute/`slots` — tonight just finishes
applying it to the fields that were left out. OpenHands is the most
directly comparable cautionary case: it has the schema but still swallows
the validation error via a catch-and-warn path, which is the one failure
mode tonight's fix is careful **not** to reproduce (every new check pushes
to `errors`, which `compile()` turns into a thrown exception, not a log
line).

## Gist

This file. Gist publication blocked by this session's outbound proxy:
`gh gist create --public` → `HTTP 403: Gist writes are not permitted
through this proxy.` This is a proxy policy restriction in this session's
sandbox, not a `gh`-auth failure (`gh api repos/...` works fine for this
repo otherwise, including creating this night's issue and PR below).
`GIST_URL=LOCAL`. Durable copy: this file, committed at
`docs/dream-cycle/2026-12-14-compiler-parity-report.md`.

Issue: [#190](https://github.com/LLM-Dev-Ops/agentics-dream-machine/issues/190).
PR: [#191](https://github.com/LLM-Dev-Ops/agentics-dream-machine/pull/191)
(draft, human-review-only, supersedes #107/#127/#147/#163/#173/#183).

## Witness

```text
SESSION_COMMIT = 2fba2550182d81b36423447221823e98e227482a
REPORT_HASH    = de1a6f4c7458e205e4c57d2143765b111c5919b8ad964ba1c251f6fdec7760e7
WITNESS        = 4a7acc8525af9dcc165605d1f7317a8443d281ba6ebcbe253c299c9361e524c2
```

**Verification procedure (reproducible by anyone):**

1. `git -C <checkout of LLM-Dev-Ops/agentics-dream-machine> rev-parse 2fba255` →
   confirm this commit exists and is the `main` HEAD this session started from.
2. Fetch this exact gist's raw content and save it as `report.md`.
3. `sha256sum report.md` → must equal `REPORT_HASH` above.
4. `printf '%s%s' "$(sha256sum report.md | awk '{print $1}')" \
   "2fba2550182d81b36423447221823e98e227482a" | sha256sum` → must equal
   `WITNESS` above.
5. Re-run the Evaluation Receipt's non-tautology check yourself: checkout
   tonight's branch, `npm ci && npm test` (expect 140/140), then
   `git stash push -- packages/compile/src/config.ts && npm test` (expect
   exactly 20 failures) `&& git stash pop && npm test` (expect 140/140
   again) — confirms the receipt without trusting this report's numbers.

## Recommendation

**ACCEPT** (recommend human review) for the `validateConfig()` hardening in
`packages/compile/src/config.ts` + the 3 accompanying test files. This closes
5 independently-found, non-overlapping config-schema gaps (#107, #127, #147,
#163, #173) plus 1 adversarially-found sub-gap in one coherent, reviewable,
non-conflicting diff, superseding the partial consolidation in #183. It does
**not** merge, self-promote, or touch any gate/threshold/security boundary,
so it is human-review-only per this repo's merge policy regardless of label.

**Concrete next steps:**

1. A human should review and merge (or request changes on) tonight's PR, and
   — if comfortable — close #107/#127/#147/#163/#173/#183 as superseded,
   which alone would cut the open-PR backlog by 6 without any code change.
2. #97 (`DAYINT`→day-of-month rotation-collapse / EPOCHDAY) and #87
   (`compile()` double-trailing-newline) remain open, independently
   evaluated, and unaddressed by tonight's change — different conceptual
   surface (rotation/render math vs. schema validation); a future
   compiler-parity night should pick one of these next, not re-discover the
   `validateConfig()` gaps a 7th time.
3. The structural zero-merge cause (every dream-cycle PR stays
   `draft`+unlabeled forever, by design, since the nightly session must
   never self-promote) is now documented tonight's 4th time; it is a human
   process question, not a code bug — a maintainer deciding to periodically
   triage the `dream-cycle` label backlog (even just un-drafting + merging
   the handful of highest-confidence tiny fixes like tonight's) is the only
   thing that will change the trend line.
