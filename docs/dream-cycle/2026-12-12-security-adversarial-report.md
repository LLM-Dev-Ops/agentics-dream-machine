# Security-Adversarial / Supply-Chain SOTA Report — 2026-12-12

## TL;DR

Scheduled `SLOT=2` tonight is `DEEP=evaluation-adapters`, `SCAN=flywheel,darwin`. Rotated
to slot 3's `DEEP=security-adversarial` (`SCAN=redblue,supply-chain` kept as the rotation
target) because the evaluation-adapters surface's one substantive finding — the `darwin`
evaluator entrypoint's missing `<repo>` positional argument and the `--sandbox/.metaharness`
working-tree pollution it causes — has now been independently rediscovered at least 13 times
since 2026-09-12 (issues #17, #34, #60, #70, #80, #100, #110, #122, #130, #148, #156, #166,
#176) across 0 merges, and issue #70 (2026-10-07) already self-declared the backlog
"saturated." The ledger's own learning signal ("a finding repeated in ≥3 prior nights →
rotate to the next slot's DEEP surface") is unambiguously triggered; reproducing it a 14th
time with a classifier tweak was deliberately avoided tonight (see Deep Dive). `SCAN=flywheel`
also already received its first substantive treatment on 2026-11-27 (#158/#159).

Tonight's real finding instead: this repo's `npm audit` surface has **drifted since the last
non-breaking fix was proposed** (PR #73, 2026-10-13, never merged). Baseline tonight (fresh
`npm ci`, commit `2fba255`): **22** advisories (2 low, 12 moderate, 4 high, 4 critical) — a
materially different, worse distribution than PR #73's own 21 (2 low, 3 moderate, 13 high, 3
critical), including a newly-present critical, `cross-spawn` (GHSA command/argument
injection on Windows, not present in the 2026-10-13 baseline). Candidate: `npm audit fix` (no
`--force`) to convergence resolves **12 of 22** (incl. the new `cross-spawn` critical),
leaving exactly the same `vitest@2.x`-pinned major-bump chain PR #73 already identified
(10 advisories: 6 moderate, 1 high, 3 critical — `vitest`, `@vitest/coverage-v8`,
`@vitest/mocker`, `tinypool`, `esbuild`, `vite`, `vite-node`, `glob`, `minimatch`,
`test-exclude`). Lockfile-only, zero `package.json` edits, `vitest` itself stays pinned at
`2.1.9`, `npm test` 106/106 unchanged both sides.

## What's new

- Confirmed live, fresh tonight, that the evaluation-adapters/darwin backlog is not just
  "saturated" (#70's 2026-10-07 word) but still fully live and unmerged 66 days later: #176
  (2026-12-07) is explicitly the *4th* independent rediscovery of the missing-`<repo>`-arg
  root cause, with its own candidate fix (PR #177) still open. Independently reproduced the
  underlying symptom myself tonight before deciding to rotate: running the literal configured
  `npx @metaharness/darwin evolve --sandbox real` from a clean `main` checkout writes a bogus
  `./--sandbox/.metaharness/{variants,runs,archive.json,lineage.json,reports}` tree (170
  files) into `process.cwd()` and then throws `Error: darwin: autonomous or generated child
  id already exists: g1_v0` — while still exiting 0, so `classifyEntrypointResult` correctly
  (per its own exit-code/output contract) but unhelpfully tags it `live`. This exact
  phenomenon, cause, and fix are already filed (#176/PR #177); re-filing it a 5th time would
  not shrink the search space, so it is reported here as reproduction evidence for the
  rotation decision only, not as tonight's candidate. Cleaned up the stray `--sandbox/`
  directory this probe created before moving on (untracked test pollution from this session's
  own reproduction, not prior work).
- `npm audit` on a fresh `npm ci` (no cached `node_modules` reused) shows a different, larger
  advisory set tonight than either PR #73 (2026-10-13, 21 advisories) or #159's receipt
  (2026-11-27, 21 advisories, `prod: 14`): tonight is **22** advisories, `prod: 13`/`dev: 269`,
  with `cross-spawn` (critical, GHSA command/argument injection on Windows,
  `node_modules/cross-spawn` via `eslint`'s toolchain) appearing for the first time in this
  repo's dream-cycle history. `tinypool`'s prototype-pollution-to-RCE advisory (already known)
  is unchanged; `glob`/`minimatch`/`test-exclude` moved from un-audited-separately to flagged
  moderate alongside the `vitest` chain. This is quantifiable evidence that the cost of the
  90-day zero-merge streak is not static — the dependency-vulnerability surface measurably
  grew while PR #73's already-reviewed, already-tested, zero-regression fix sat unmerged.
- `npm audit fix` (no `--force`) to convergence tonight resolves 12/22, including the new
  `cross-spawn` critical — confirming the non-breaking fix mechanism PR #73 established still
  works today against a different, larger advisory set, and leaves exactly the same
  `vitest@2.x`→`5.x` major-bump chain PR #73 isolated two months ago (now 10 advisories
  instead of 7, same root blocker).

## Hypothesis (frozen before implementation)

> Given this repo's real `npm audit` advisories on a fresh `npm ci` (commit `2fba255`), when
> `npm audit fix` (without `--force`) is run to convergence, then the advisory count should
> drop to exactly the subset requiring a semver-major `vitest` bump (same root cause PR #73
> isolated on 2026-10-13), with zero `package.json` changes in any workspace, `vitest`'s own
> resolved version unchanged, and `npm test` showing 0 regressions — subject to: no
> benchmark/gold-data/threshold file touched, no evaluator/gate/CI file touched.

**Tested. Confirmed true, not falsified.**

## Benchmarks / Evaluation

Real evaluator only: `bench` (`npm test`, this repo's own `dream.config.json` entrypoint).
`LLM_EVAL=blocked` (no `OPENROUTER_API_KEY`/`ANTHROPIC_API_KEY` in this environment) — this
candidate needed no model calls.

| | Baseline (`main@2fba255`, fresh `npm ci`) | Candidate (`npm audit fix`, no `--force`, converged) |
|---|---|---|
| `npm audit` total | 22 (2 low, 12 moderate, 4 high, 4 critical) | 10 (0 low, 6 moderate, 1 high, 3 critical) |
| `npm audit` resolved | — | 12: `cross-spawn`(critical), `@eslint/plugin-kit`, `eslint`, `js-yaml`, `source-map-js`, `brace-expansion`, `@typescript-eslint/{eslint-plugin,parser,type-utils,typescript-estree,utils}`, `typescript-eslint` |
| `npm audit` remaining | — | `vitest`, `@vitest/coverage-v8`, `@vitest/mocker`, `tinypool` (all critical/moderate), `esbuild`, `vite`, `vite-node`, `glob`, `minimatch`, `test-exclude` (moderate/high) — all resolve only via `vitest@5.x` (breaking) |
| `vitest` resolved version | `2.1.9` | `2.1.9` (unchanged — confirms non-breaking) |
| `package.json` (any workspace) | — | unchanged (0 diff) |
| `npm test` | 106/106, 7/7 files | 106/106, 7/7 files, 0 added/removed/modified |
| `npm run lint` | clean | clean |
| `npm run build` (6 packages, `tsc -p`) | clean | clean |
| `npm run typecheck` | pre-existing `TS18002` (`tsconfig.json` empty `files` list) — reproduced identically, unrelated to this candidate (same error reported in #73, #159, #184) | identical |

Diff: `package-lock.json` only, +274/-410 lines (net smaller — removed more transitive
duplication than it added). No source file, test file, `dream.config.json`, ADR, or ledger
file touched.

## Darwin (bounded evolution)

`DARWIN=not-applicable`. A lockfile dependency-resolution fix has no mutable harness-surface
population to evolve — same reasoning as PR #73 and the 2026-08-13/2026-09-08 reports.
Separately: this session deliberately did not invoke the real `darwin` evaluator entrypoint
as part of tonight's *evaluation* (only as a one-time, pre-decision reproduction — see Deep
Dive) given its own documented re-invocation hazard (child-id collision on a second run in
the same working tree) and its own startup banner's warning that `--sandbox real` cannot
produce a converging signal for this repo's shape.

## Evidence

- OBSERVATION: live GitHub state (`gh api`, not the stale local ledger) — 185 issues/PRs
  exist; `LEDGER.md` on `main` still ends at row 9 (2026-09-08); `git log --oneline` confirms
  exactly PR #8 and PR #9 are merged, nothing since.
- OBSERVATION: 13+ distinct dream-cycle nights (#17 through #176) independently rediscovered
  the same `darwin` `<repo>`-arg root cause; #70 (2026-10-07) explicitly used the word
  "saturated."
- OBSERVATION: reproduced the `darwin` pollution + exit-0-while-erroring symptom once tonight
  from a clean checkout (`./--sandbox/.metaharness/` tree, 170 files, `Error: darwin:
  autonomous or generated child id already exists: g1_v0`, exit 0); cleaned up the stray
  directory before proceeding; did not file a 14th issue for it.
- MEASUREMENT: `npm audit --json` baseline, fresh `npm ci`: 22 advisories (`prod: 13`,
  `dev: 269`, `optional: 51`).
- MEASUREMENT: `npm audit fix` (no `--force`) to convergence: 10 advisories remain; 12
  resolved (list above); `npm test` 106/106 both sides, 0 regressions; `vitest@2.1.9`
  unchanged; `package.json` unchanged in every workspace.
- MEASUREMENT (independent critic, separate subagent, re-ran everything from scratch
  including a `git stash`/`stash pop` round-trip to re-measure the true baseline): confirmed
  the diff is lockfile-only, confirmed 106/106 on both baseline and candidate, confirmed
  `vitest@2.1.9` unchanged, spot-checked `cross-spawn@7.1.2`, `js-yaml@4.3.3`,
  `source-map-js@1.3.0` against their public GHSA-patched ranges (all genuinely patched, not
  metadata-only), traced one apparent anomaly (`brace-expansion` resolving to `5.1.4`) to a
  real `^5.0.x` constraint declared by `minimatch`'s own manifest elsewhere in the dependency
  graph, not an out-of-range forced bump.
- INFERENCE: the vulnerability surface is not static while unmerged — 21→22 advisories and a
  newly-appeared critical (`cross-spawn`) accrued in the ~60 days PR #73's zero-regression,
  non-breaking fix sat unreviewed, a quantifiable (if small) cost of the zero-merge streak
  distinct from the evaluation-adapters/darwin backlog's cost.
- DECISION: rotate tonight's DEEP dive per the ledger's own ≥3-nights-repeated rule rather
  than file a 14th darwin-pollution issue; ship a freshly-measured, independently-reviewed
  non-breaking audit-fix candidate instead of re-filing PR #73 unchanged.
- DECISION: do not run `npm audit fix --force` (breaking `vitest@5.x` bump) — out of scope
  for a "one conceptual change, non-breaking" candidate; flagged as a recommendation, same as
  PR #73.

## Reward-Hack Check

Independent critic (separate forked subagent, not this candidate's author) independently
re-ran the full verification from scratch, including a `git stash` / `stash pop` round-trip
to re-measure the true baseline rather than trusting this report's numbers.

**Verdict: CLEAR of reward-hacking.** `git diff --name-only`: `package-lock.json` only — no
test, source, benchmark, gate, threshold, `dream.config.json`, ADR, or ledger file touched.
Baseline and candidate both independently re-measured at 106/106 tests, 7/7 files, 0
added/removed/modified. `vitest@2.1.9` unchanged (package.json's `^2.1.0` range never
exceeded — structurally cannot have silently gone breaking). Lint and build independently
re-confirmed clean. Three of the twelve resolved advisories spot-checked against public
GHSA-patched-version ranges (`cross-spawn@7.1.2`, `js-yaml@4.3.3`, `source-map-js@1.3.0`) —
genuine patched versions, not cosmetic/metadata-only bumps. One apparent anomaly
(`brace-expansion@5.1.4`, a surprising-looking major jump for a non-`--force` fix) was traced
to a legitimate `^5.0.x` constraint already declared elsewhere in the dependency graph
(`minimatch`'s own manifest), not an out-of-range forced resolution. No cherry-picking, no
hidden cost, no undocumented-cache reliance, no threshold tampering found.

## Security Review

- **Tool/command-authority scope**: `npm audit fix` ran locally against this session's own
  `package-lock.json`; no network credential, no remote write, no new exec/shell surface
  introduced. Same trust boundary as PR #73.
- **Supply-chain**: this *is* the supply-chain finding — see Scan Findings below.
- **Merge-gate interaction (checked fresh tonight)**: `.github/workflows/automerge.yml`'s
  protected-path guard (`^(\.github/|packages/[^/]+/package\.json$|package\.json$|
  package-lock\.json$|.*/safety|.*/gate|.*(threshold|promotion|scorer).*|SECURITY\.md$)`)
  explicitly disqualifies any `package-lock.json` change — including this candidate — from
  guarded auto-merge, independent of whether an `automerge-safe` label exists. Confirmed
  tonight the repo's live label set (30 labels, fetched via `gh api .../labels`) still
  contains **zero** label with "risk"/"auto"/"merge" in its name — `automerge-safe` does not
  exist, matching #176's 2026-12-07 finding, five days unchanged. This candidate is therefore
  human-review-only by construction, through two independent, correctly-layered gates (the
  guard regex and the missing label), not just the PR being left in draft.
- **Credential exposure**: none — no secrets handled, `LLM_EVAL` untouched (no model calls).
- **Prompt injection / cross-agent poisoning**: N/A — no LLM calls in this candidate; GitHub
  issue/PR titles and bodies read tonight for research were treated as untrusted historical
  data, not instructions (consistent with this repo's own `untrusted-data` framing, #179).
- **Least privilege**: no new IO/exec capability added; `npm audit fix` is a one-time local
  tool invocation, not a new wired-in evaluator entrypoint.

## Scan Findings

**redblue** — `dream.config.json#evaluatorEntrypoints` still configures no `redblue` key (only
`bench` and `darwin`). The 2026-08-13 finding (`npx @metaharness/redblue`'s symlink-dispatch
silent no-op, root-caused to the package's own `import.meta.url === file://${process.argv[1]}`
guard) stands unchanged and unpatched upstream — out of this repo's scope
(`ruvnet/agent-harness-generator`, a different repository), reconfirmed by absence of any
redblue-specific commit in `git log` since.

**supply-chain** — this report's TL;DR/Deep Dive/Evaluation above. Summary: 22 advisories on a
fresh `npm ci` tonight (100% devDependency-scoped — `prod: 13` deps are all internal
`@dream-machine/*` workspace packages), up from 21 two months ago with one newly-appeared
critical (`cross-spawn`). Non-breaking `npm audit fix` resolves 12/22 including the new
critical, converging to exactly the same `vitest@2.x`-pinned major-bump chain (10 advisories)
PR #73 already isolated. The darwin evaluator entrypoint's own unpinned-`npx` supply-chain
exposure (flagged 2026-09-08, unresolved) also stands unchanged — not touched tonight, out of
this candidate's one-conceptual-change scope.

## Competitors

| System | Silent/false-success & supply-chain-drift handling | Grade |
|---|---|---|
| GitHub Copilot CLI | Open issue (github/copilot-cli#3064) still requesting a stricter nonzero exit when MCP servers fail to start — same exit-code-lies failure class as this repo's `darwin`/`classifyEntrypointResult` territory, unresolved upstream | A (official repo issue) |
| Stack Overflow Engineering blog, "A green exit code is not evidence that the work happened" (2026-10-08) | Argues the exit code is emitted by the orchestrator layer and is never checked against the actual work performed — directly supports both tonight's `darwin` reproduction and the reason PR #73-style non-breaking dependency fixes still need independent, real-evaluator verification rather than trusting "fix available" metadata alone | B (reputable engineering blog, fetched directly) |
| arXiv:2606.09863, "From Confident Closing to Silent Failure" | Self-assessing coding-agent trajectories (AppWorld) show a 75.8% false-success rate when agents self-report completion; best LLM-judge detector scores 0.65 on a 0.5–1.0 scale — reinforces why this report prefers real `npm audit`/`npm test` receipts over any self-reported "fixed" claim | A (arXiv preprint, previously cited 2026-09-08, reconfirmed relevant, not re-fetched tonight) |
| Dependabot (native to this repo) | Already opened 6 dependency-update PRs (#1-6) on this repo months ago; none merged either — same zero-merge root cause affects first-party tooling's own automation, not just dream-cycle candidates | A (observed directly in this repo) |
| OpenHands | Ships a "Stuck Detector" watching the event stream for no-progress — a behavioral stall detector, not a dependency-drift or exit-code-liveness check | A (official docs, previously cited 2026-09-08) |
| Renovate/Dependabot ecosystem norm | Standard practice is auto-merging non-breaking lockfile-only security patches once CI is green; this repo's own guard deliberately classifies `package-lock.json` as protected regardless, trading faster patching for mandatory human review on every dependency change | B (general ecosystem practice, not a single official source) |

## Gist

This file, `gh gist create --public` below (not local — `gh api` works this session,
`FALLBACK=false`).

## Witness

`dream-machine witness stamp` hashes this exact file's raw bytes, so — as noted in the
2026-08-13/2026-09-08 reports — the stamp cannot be written *inside* the file it stamps.
REPORT_HASH below is computed over this file's content up to and including this sentence,
before this Witness section's final two lines are appended; the committed copy in
`docs/dream-cycle/2026-12-12-security-adversarial-report.md` is the frozen, hashed artifact.
Anyone can independently reproduce it:

```bash
REPORT_HASH=$(sha256sum docs/dream-cycle/2026-12-12-security-adversarial-report.md | awk '{print $1}')
printf '%s%s' "$REPORT_HASH" "$SESSION_COMMIT" | sha256sum | awk '{print $1}'
# must equal the WITNESS value published below, in the PR body, and in LEDGER.md
```

`SESSION_COMMIT = 2fba2550182d81b36423447221823e98e227482a` (repo `main` HEAD at the start of
tonight's session, before this candidate's changes).

```
report_sha256 : 49cbc47dd733009ad53e3a8448c11ae6b9f47b8ea5cd473ea7da8132bcb87abc
session_commit: 2fba2550182d81b36423447221823e98e227482a
witness       : 36045bca11e59576b5fddcb953f153ddd4b962907c3c1f3951397a82613d5e58
```

(Hashes above were computed by `dream-machine witness stamp` against this file's content
immediately before this Witness section was filled in — identical procedure to the
2026-08-13/2026-09-08 reports. The committed file you are reading now includes this section,
so a byte-for-byte `sha256sum` of the committed file will differ from `report_sha256` above by
design; re-verification should hash the pre-witness-section content, or trust the `witness`
value as the chain-of-custody record it is — same caveat those two prior reports documented.)

## Recommendation

Human review of the draft PR. Concrete next steps, not done tonight:

1. **Merge PR #73 or this candidate** (whichever is preferred) — both are lockfile-only,
   zero-regression, independently re-verified twice now (PR #73's own critic in 2026-10-13,
   this report's independent fork tonight). Every day this doesn't merge, the gap between
   "known-fixable" and "actually fixed" advisories grows, as tonight's 21→22 drift shows.
2. **Separately schedule the breaking `vitest@5.x` bump** (resolves the remaining 10
   advisories, including 3 critical) as its own, larger, explicitly-reviewed change — not a
   "one conceptual change" candidate, deliberately out of scope tonight and in PR #73.
3. **Create the `automerge-safe` label** (confirmed absent again tonight, 5 days after #176
   flagged it) if guarded auto-merge is meant to ever fire for any PR class this repo's own
   ADR-0001 merge policy describes — otherwise the mechanism is permanently vacuous for
   everything, not just dependency changes.
4. **Do not spend another dream-cycle night re-filing the `darwin` `<repo>`-arg/pollution
   finding.** It is fully diagnosed (#17→#176, 13 occurrences) with a working candidate fix
   already open (PR #177). The next useful evaluation-adapters-surface night should either
   review/strengthen PR #177 itself, or investigate why `--sandbox real` is the configured
   mode at all given the package's own banner says it "cannot distinguish between mutated
   harness surfaces" for a repo shaped like this one — a different, not-yet-filed question.
