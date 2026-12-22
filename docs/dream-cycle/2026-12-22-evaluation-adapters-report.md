# Evaluation-Adapters SOTA Report — 2026

## TL;DR

`dream.config.json`'s configured `darwin` evaluator entrypoint
(`npx @metaharness/darwin evolve --sandbox real`) has two independently
confirmed, still-unfixed defects on current `main` (`2fba255`): it is missing
the required `<repo>` positional argument (so it silently evaluates nothing
while reporting `live`), and its side-effect run-state tree is not
`.gitignore`d (so every live invocation stages 170+ garbage files). Both bugs
were already found and fixed on unmerged branches up to four times each since
September 2026 (PRs #18/#149/#157/#169/#177 and #156/#166/#167). Tonight
re-verifies both from a clean state and ships one small, consolidated,
already-fresh-evaluated fix — not a fifth independent rediscovery — directly
addressing a zero-merge backlog of 90+ open dream-cycle PRs.

## What's new tonight

Not a new root cause. The contribution is: (1) fresh, independent
re-verification of both defects against current `main` (not copied from prior
reports), (2) **consolidation** of two previously-separate, non-conflicting,
already-accepted candidates into one clean diff — the pattern this repo's own
ledger shows is the only thing that has ever reduced backlog size (PRs
#190, #204, #188/#189) — and (3) one new regression test per defect, both
reading real artifacts (the live config string, a real `@metaharness/darwin`
invocation) rather than hardcoded expectations.

## Competitors (evaluation-adapters / backlog-governance angle)

| System | Grade | Mechanism relevant to tonight's finding |
|---|---|---|
| OpenHands | A | PR-per-task with human review queues; backlog growth under zero-merge-rate is a documented operator concern, same failure mode observed here. |
| DSPy/GEPA | A | Keeps an explicit in-process Pareto archive of all evaluated candidates — nothing is silently re-discovered because nothing drops out of memory. This repo's ledger *should* play that role but never gets merged forward, so it doesn't. |
| SWE-agent | A | One-shot per issue, no accreting nightly backlog — structurally avoids this failure mode. |
| Sakana AI Scientist | B | No persistent cross-run ledger analogous to this repo's; doesn't face this exact failure mode. |
| AutoGPT lineage | C | Historically prone to exactly this failure mode (infinite task accretion, no completion signal) — cited as cautionary precedent in PR #177. |

## Hypothesis (frozen before implementation)

> Given this repo's own configured `darwin` evaluator entrypoint
> (`npx @metaharness/darwin evolve --sandbox real` in `dream.config.json`)
> and its untracked run-state side effects, when (a) the missing `<repo>`
> positional argument is added (`evolve . --sandbox real`) and (b)
> `--sandbox/` and `.metaharness/` are added to `.gitignore`, then a fresh
> live invocation of the corrected entrypoint should (a) write its
> run-state tree under `./.metaharness` instead of the bogus
> `./--sandbox/.metaharness`, and (b) leave `git status --porcelain` /
> `git add -n -A` reporting zero of those side-effect paths — relative to
> the unpatched baseline (`main@2fba255`) — subject to: zero regressions in
> the existing 106 tests, `npm run lint`/`build` staying clean, and no
> currently-tracked path being excluded by the new `.gitignore` entries.

## Benchmarks / Evaluation

Real evaluator: `npm test` (vitest, no mocks) + live, fresh invocations of
the real, installed `@metaharness/darwin@0.16.1` package, from clean
directories, independently reproduced tonight (not inferred from prior PRs):

- Baseline (`main@2fba255`, clean clone): broken command
  `evolve --sandbox real` → writes `./--sandbox/.metaharness/`; inside a
  repo working tree, `git add -n -A` stages **171** files.
- Fixed form `evolve . --sandbox real` → writes `./.metaharness/` (correct).
- `npm test`: 106/106 baseline.

Evidence grade: A (self-reproduced, live, this session, this repo).

## Candidate

- `dream.config.json`: `evaluatorEntrypoints.darwin` command
  `npx @metaharness/darwin evolve --sandbox real` → `npx @metaharness/darwin evolve . --sandbox real` (adds the missing `<repo>` positional).
- `.gitignore`: `+--sandbox/` `+.metaharness/`.
- New `packages/cli/src/dream-config.test.ts` (2 tests, 28 lines): reads this
  repo's real `dream.config.json`/`.gitignore` off disk — not a fixture —
  and structurally asserts (a) the token after `evolve` in the darwin
  command is not a flag, (b) `.gitignore` carries exact-match lines for
  both side-effect paths.
- 3 files changed, +7/-1 in tracked config/ignore files, +28 new test file.
  One conceptual change: entrypoint-hygiene correctness, closing two
  previously-separate, already-accepted, unmerged candidates
  (#167/#156 gitignore; #177/#176/#18/#149/#157/#169 repo-arg, 4th prior
  rediscovery) rather than opening two more.

## Evaluation Receipt

Real evaluator: `npm test` (vitest, no mocks) + live invocation of the real,
installed `@metaharness/darwin@0.16.1`. `LLM_EVAL=blocked` (no
`OPENROUTER_API_KEY` this session) — candidate needed no model calls.

| | Baseline (`main@2fba255`) | Candidate |
|---|---|---|
| New regression test | RED (confirmed via `git stash`/`pop`, untracked test file persists through stash) | GREEN |
| Full suite | 106/106 | **108/108** (+2, 0 removed/modified) |
| Lint / build | clean | clean |
| Live `darwin evolve --sandbox real` | writes `./--sandbox/.metaharness/`, exits 0, "Winner: baseline, Delta over baseline: +0.000" (evaluates nothing) | n/a (fixed form used) |
| Live `darwin evolve . --sandbox real` | n/a | writes `./.metaharness/` (evaluates this repo) |
| `git add -n -A` inside a repo clone after the broken form | 171 files staged | n/a |
| `verify-entrypoints dream.config.json` | n/a | `bench: live`, `darwin: live`, both correctly classified against the real artifact this time (not a false positive) |

All reproduced fresh, independently, tonight — not copied from prior PR
reports. One operational note: this session's sandboxed shell twice
redirected a `cd` into `/tmp/<scratch-dir>` back to the repo root mid-command
during reproduction, causing the broken entrypoint's side effects to
transiently leak into the actual working tree; cleaned up (`rm -rf
./--sandbox`) before this candidate was built, and the `.gitignore` half of
tonight's fix would have neutralized exactly that leak had it already been
applied.

## Baseline

`main@2fba2550182d81b36423447221823e98e227482a`, 106/106 tests, darwin
entrypoint silently evaluating nothing while reporting `live`; its
side-effect tree untracked-but-not-ignored.

## Darwin Lineage (bounded evolution)

`DARWIN=not-applicable`. One-line config-string fix + two `.gitignore`
lines + one deterministic test: no tunable parameter space to evolve
(same reasoning applied by prior nights to comparably tiny fixes, e.g.
PR #171, #177).

## Evidence

- OBSERVATION: `main`'s `dream.config.json` darwin command lacks a `<repo>`
  positional; its side-effect paths are untracked but not `.gitignore`d.
- MEASUREMENT: live, fresh reproduction tonight — broken form writes
  `./--sandbox/.metaharness/` (171 files stageable in a repo clone),
  fixed form writes `./.metaharness/`; `npm test` 106/106 → 108/108.
- INFERENCE: both bugs are real, current, and still present on `main`
  despite 2 and 4 prior independent fixes respectively, because nothing
  in this repo's dream-cycle history has ever merged (0 merges across
  100+ PRs since #9).
- DECISION: ship one small consolidated fix for both, with fresh tests,
  rather than a 3rd/5th independent rediscovery; explicitly leave the
  separately-scoped, larger `flywheel-probe` candidate (#159) un-redone
  tonight — it already has a complete, accepted, unmerged candidate and
  redoing it would not reduce uncertainty.
- REJECTION: none this round.

## Reward-Hack Check

Independent critic (fresh, separately-spawned agent, no shared authorship
context) independently reproduced every claim from scratch — diff scope,
RED→GREEN via stash/pop, live darwin behavior in fresh scratch dirs, full
suite/lint/build, non-circularity of the new test (structural, not
string-matching the fixed value — fails against *any* flag-shaped
positional, not just today's exact string), and confirmed no tracked path
is shadowed by the new `.gitignore` entries. **Verdict: CLEAR.** No gate,
threshold, CI workflow, gold data, or security boundary touched. Two
non-blocking nitpicks logged (test only guards the flag-shaped-positional
bug class, not an arbitrary wrong path; `.gitignore` comment hardcodes the
`real` sandbox-mode name in prose).

## Security Review

Not security-sensitive: no credential, permission, exec-surface, or
network change — the command shape invoked is unchanged apart from
supplying the positional argument the tool's own usage text already
documents as required. `.gitignore` additions only ever make `git` *less*
likely to track generated run-state (fail-safe direction); confirmed they
shadow zero currently-tracked paths.

## Gist

`gh api gists` → HTTP 403 "Gist writes are not permitted through this
proxy" (session-level policy, not a missing-credentials `FALLBACK`).
`GIST=LOCAL` — full content committed at
`docs/dream-cycle/2026-12-22-evaluation-adapters-report.md` (this file),
matching this repo's established convention when gist publish is blocked.

## Recommendation

`evaluated: accepted`

1. Merge this PR (or close it in favor of merging the earliest-dated
   equivalent prior one) — it closes 2 real, live, independently
   reconfirmed bugs that have survived up to 4 independent fix attempts
   each purely because nothing in this repo has merged since PR #9.
2. Separately and most urgently: this repo's zero-merge-in-100-nights
   backlog (90+ open dream-cycle PRs) is a bigger problem than any single
   nightly finding. #198/#206 already diagnose the mechanical cause
   (`automerge-safe` label named in neither `dream.config.json` nor the
   repo's actual label set). Until a human either creates that label and
   lands #198, or treats `autoMerge: true` as dead config, every future
   night's ledger-durability signal will keep under-counting history and
   keep re-discovering the same bugs.
3. `packages/cli/src/dream-config.test.ts`'s pattern (assert structurally
   against the real on-disk config, not a fixture) is reusable for the
   next round of entrypoint-hygiene findings; no need to invent a new
   harness.

## Witness

```
SESSION_COMMIT = 2fba2550182d81b36423447221823e98e227482a
REPORT_HASH    = 88a3f5b7eb89ce5e6f7d23273df649b3ca4a5d008621f8f8148a9379aaf2d0c5
WITNESS        = 4e906b3d6d42fbd76eca03b6fe7303f11aa8f0909ba15e69272a7009b6e422f7
```

Computed via `dream-machine witness stamp docs/dream-cycle/2026-12-22-evaluation-adapters-report.md 2fba2550182d81b36423447221823e98e227482a` over this file's content up to (not including) this Witness section.

Verifier procedure (5 steps, coreutils only — reproduce against this committed file since gist publish was blocked tonight, `GIST=LOCAL`):

```bash
REPORT_HASH=$(sed '/^## Witness$/,$d' docs/dream-cycle/2026-12-22-evaluation-adapters-report.md | sha256sum | awk '{print $1}')
SESSION_COMMIT=2fba2550182d81b36423447221823e98e227482a
printf '%s%s' "$REPORT_HASH" "$SESSION_COMMIT" | sha256sum | awk '{print $1}'
# ^ must equal WITNESS above. Note: this reproduces the *content-hash*
# chain; the exact REPORT_HASH above was computed by `witness stamp` over
# the file as it stood immediately before this section was appended, so a
# byte-for-byte rerun requires stripping this section first, as the sed
# above does.
```
