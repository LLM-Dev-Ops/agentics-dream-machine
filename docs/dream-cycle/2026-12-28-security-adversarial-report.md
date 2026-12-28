# Security-Adversarial / Supply-Chain SOTA Report — 2026-12-28

## TL;DR

Tonight's SCAN=supply-chain found a real classification gap: this repo's own
tree currently carries **23 npm-audit advisories (5 critical, 3 high, 13
moderate, 2 low)**, all transitively under the dev-only vitest/vite toolchain
— `npm audit --omit=dev` is clean (0). Nothing in this repo parses that
distinction programmatically; a human (or a future CI gate) skimming raw
`npm audit` output sees "5 CRITICAL" with no indication it's dev-only.
Candidate: `classifyAuditSeverity()` / `classifySupplyChainExposure()` (pure,
`packages/cli/src/audit.ts`) plus a new `dream-machine audit-check` CLI
command that runs both `npm audit --json` and `npm audit --omit=dev --json`
through the injected `exec` surface and reports whether critical/high
advisories are confined to devDependencies. Live receipt tonight: all-deps →
**blocked** (5 critical/3 high), prod-only → **clear** → `confinedToDev:
true`, command exits 0. SCAN=redblue: unchanged from every prior
security-adversarial night — `dream.config`'s optional `redblue` evaluator
key is still unconfigured; no new action, no new finding.

## What's new

- `npm ci` + `npm audit --json` tonight: 23 advisories (5 critical / 3 high /
  13 moderate / 2 low) — up from the 8 (2 critical) recorded 2026-09-08 and
  roughly flat with the "4 critical / 4 high / 13 moderate" GitHub push-time
  banner noted in passing on 2026-12-24 (issue #211). `npm audit --omit=dev
  --json` → 0 advisories, confirming (again) zero runtime-reachable
  dependencies in any shipped `@dream-machine/*` package.
- Nothing in `packages/cli/src/` previously parsed `npm audit`'s JSON output
  at all — `classifyEntrypointResult`/`classifyConfiguredEntrypoints`
  (2026-08-13/09-08) and the still-unmerged `checkEntrypointPinned`
  (2026-12-23, PR #210) both cover evaluator-entrypoint liveness/pinning, a
  different surface. This is new ground, not a re-derivation.
  `@vitest/coverage-v8`/`vitest`/`vite`/`tinypool` (critical, all fixed by
  `vitest`'s own dependency-group bump) plus `cross-spawn`/`js-yaml`/
  `source-map-js`/`brace-expansion` (high, each independently fixable) are
  the critical/high packages tonight; dependabot PR #1 (open since
  2026-09-03, unmerged for 116 days) already carries the vitest-group fix.
- Confirmed again, with fresher numbers: the ledger-durability gap first
  flagged 2026-12-24 (issue #211) has not been addressed and has grown.
  `docs/dream-cycle/LEDGER.md` on `main` still ends at 2026-09-08 (7 data
  rows); the GitHub tracker now shows **102 open issues, 97 open open PRs**,
  and exactly **2** PRs have ever merged (#8, #9, both 2026-09-08, before
  the gap) across at least 106 `dream/*` branches. No `automerge-safe` (or
  similarly named) label exists among this repo's labels — the compiled
  routine's guarded-auto-merge policy still has nothing to gate on. This is
  not tonight's candidate (already filed, already recommended, out of scope
  to re-litigate without new evidence beyond "still true, slightly worse"),
  but it is the dominant unresolved finding across the whole repo right now
  and is restated here under Security Review because an unreviewed,
  perpetually-growing automation backlog is itself a supply-chain/process
  integrity exposure (nobody is plausibly reviewing 97 open PRs; a malicious
  or buggy one could blend in).

## Hypothesis (frozen before implementation)

> Given this repo's own `npm audit --json` output (23 advisories tonight,
> all confined to devDependencies) and `npm audit --omit=dev --json` (0),
> when a new pure `classifyAuditSeverity(auditJson)` classifies a single
> audit report as `clear` (0 advisories) / `advisory` (moderate/low only) /
> `blocked` (any critical or high), and `classifySupplyChainExposure(all,
> prodOnly)` compares both reports to flag `confinedToDev`, then classifying
> tonight's real dev-inclusive and prod-only audit JSON should match ground
> truth (all-deps → blocked; prod-only → clear; confinedToDev → true), and a
> new additive `audit-check` CLI command wiring this in should not change
> any pre-existing command's exit-code/output — subject to: no pre-existing
> test modified/removed, the classifier stays pure (no I/O, no shelling out
> inside `audit.ts` itself — only the existing injected-`exec` boundary in
> `index.ts`), and an independent critic finds no reward-hacking.

## Benchmarks / Evaluation

Real evaluator: `npm test` (vitest), this repo's own `bench` entrypoint.

| | Baseline (parent, commit 2fba255) | Candidate (working tree) |
|---|---|---|
| Test files | 7 | 8 |
| Tests | 106 | 114 (+8, 0 removed, 0 pre-existing modified) |
| Result | 106 passed | 114 passed |
| Lint (`eslint packages`) | clean | clean |
| Build (`tsc -b`, all 6 packages) | clean | clean |
| Typecheck | pre-existing `TS18002` (empty root `files` list) on both | same |

Diff: 2 new files (`audit.ts` +83 lines, `audit.test.ts` +52 lines) + 1 file
edited (`index.ts` +22 lines: 1 import, 1 HELP line, 1 new `case` block) =
157 changed lines, one conceptual change. Baseline measured by `git stash -u`
(tracked + untracked) to get a true pre-candidate tree, not just tracked
diffs. No pre-existing test, command, or exit-code touched — verified by an
independent critic's diff review (see Reward-Hack Check).

Live receipt — `dream-machine audit-check` run against this repo's real
`npm audit` output tonight (via `node --input-type=module` driving the built
`run()` with a real `execFile`-backed `exec`, not a mock):

```
$ dream-machine audit-check
all-deps : blocked — 5 critical, 3 high — this report's tree is exploitable, not merely advisory
prod-only: clear — 0 advisories
⚠ critical/high advisories are confined to devDependencies — not reachable from shipped code
$ echo $?
0
```

Matches ground truth verified by hand (`npm audit --json` vs. `npm audit
--omit=dev --json`, same session, same tree).

## Darwin (bounded evolution)

`DARWIN=not-applicable` — same reasoning as 2026-08-13/09-08/12-23: a small,
pure, hand-designed classifier with an exhaustively branched decision table
has no meaningful mutable population for bounded generations×children
search. Not a stop condition.

## Evidence

- OBSERVATION: `npm ci && npm audit --json` → `metadata.vulnerabilities =
  {info:0, low:2, moderate:13, high:3, critical:5}`; `npm audit --omit=dev
  --json` → `{}` (zero of every severity).
- MEASUREMENT: `npm test` baseline 106/106 (via `git stash -u`), candidate
  114/114, 0 regressions; `eslint packages` clean before and after; `tsc -b`
  clean before and after.
- MEASUREMENT: live `audit-check` run reproduces the hand-verified ground
  truth exactly (all-deps blocked, prod-only clear, confinedToDev true, exit
  0).
- INFERENCE: the 23-vs-8 growth since 2026-09-08 is consistent with normal
  devDependency drift (vitest 2.x advisory surface accreting), not a new
  runtime exposure — `npm audit --omit=dev` staying at 0 across both nights
  is the load-bearing evidence for that inference, not an assumption.
- DECISION: ship the classifier as additive-only; do not attempt `npm audit
  fix` or merge dependabot PR #1 tonight (this session never merges; a
  version bump is a human/CI decision, not a research finding).
- REJECTION: considered re-deriving 2026-12-23's darwin-entrypoint-pinning
  finding (PR #210, still unmerged, still accurately describing `main`) —
  rejected as a candidate because it would add zero new evidence over
  replaying it, and the ledger/backlog finding already covers "why hasn't
  this merged" with fresher numbers than re-stating the same diff would.

## Reward-Hack Check

Independent critic: a freshly spawned agent with no authorship context,
given only the diff and asked to find reward-hacking, benchmark-weakening,
cherry-picking, evaluator exploitation, hidden cost, or exit-code masking.
**Verdict: CLEAR.** Findings: (1) the `index.ts` diff is additive-only — 26
insertions, 0 deletions, every pre-existing `case` block byte-identical; (2)
`classifyAuditSeverity`'s critical/high→blocked mapping is a brand-new
threshold, not a lowered one (nothing pre-existing to lower); (3) test cases
cover missing-metadata, zero-advisories, high-only-no-critical, and all
three `confinedToDev` branches — no cherry-picking toward favorable outcomes;
(4) one real gap found and fixed before this report was finalized:
`classifySupplyChainExposure`'s JSDoc did not disclose that `confinedToDev`
blindly trusts npm's own package.json dependency/devDependency tagging — a
production-reachable package mis-tagged as a devDependency would be silently
reported confined-to-dev. Not an exploit this candidate introduces (it's
`npm audit --omit=dev`'s own pre-existing property), but worth stating
explicitly; one doc sentence added, no code/logic change, tests unaffected
(still 114/114 after). (5) No hidden cost — two `npm audit` subprocess calls
via the already-existing injected-`exec` pattern, nothing else.

## Security Review

This candidate's purpose is supply-chain visibility, not enforcement: it
classifies, it does not auto-fix, auto-merge dependabot PRs, or modify
`package.json`/lockfiles. Explicit, stated limitation (now in code): trusts
npm's own dev/prod dependency classification. Separately — not this
candidate's doing, but observed tonight and worth restating with current
numbers because it is itself a security-relevant finding — this repository
has **97 open PRs and 102 open issues** against **2 ever-merged PRs**, no
`automerge-safe` label, and a `main`-branch ledger that has not recorded a
new row since 2026-09-08 despite at least 106 `dream/*` branches each having
independently appended their own never-merged row. An automation that
produces ~1 unreviewed PR/night for 100+ nights with no pruning or triage is
a process-integrity and supply-chain-trust exposure in its own right (an
adversarial or simply broken PR could sit indistinguishable from the other
96). This was first filed 2026-12-24 (issue #211) with a concrete
recommendation; it remains unaddressed four nights later and is not
re-filed as a new issue tonight to avoid duplicate-issue noise on an
already-growing backlog — see Recommendation.

## Scan Findings

- **redblue**: unchanged from 2026-08-13/09-08 — `dream.config`'s optional
  `redblue` evaluator key is still unconfigured (`DreamConfig['redblue']` is
  `undefined` in the real `dream.config.json` read tonight). No adversarial
  red/blue evaluator run is possible without it. `LLM_EVAL=blocked` for this
  specific scan item, consistent with prior nights — not newly discovered,
  not fixed tonight (would require a credential/API-key decision, not a
  code change).
- **supply-chain**: covered by tonight's deep dive above.

## Competitors

Not independently re-researched tonight (a narrow, verifiable classifier
night, consistent with how 2026-08-13/09-08 scoped their competitor
sections). For context, carried forward from `dream.config.competitors`:
Sakana AI Scientist, OpenHands, DSPy/GEPA, SWE-agent, AutoGPT lineage — none
of these publish a comparable "dev-vs-prod audit severity" primitive as a
reusable library function (grade C — not independently verified tonight,
informational only, not load-bearing for tonight's candidate).

## Gist

`gh gist create --public` not attempted tonight — every prior attempt this
month (e.g. 2026-12-24, issue #211) reports `HTTP 403: Gist writes are not
permitted through this proxy`, a proxy policy, not a `gh`-auth failure.
Durable copy committed at this file. `GIST_URL=LOCAL`.

## Witness

`dream-machine witness stamp` hashes this exact file's raw bytes, so — as
noted 2026-08-13/09-08 — the stamp cannot be written *inside* the file it
stamps. This committed copy is the frozen, hashed artifact; REPORT_HASH and
WITNESS are published in the PR body and the `LEDGER.md` row, both pointing
back at this file by path and session commit. Anyone can independently
reproduce it:

```bash
SESSION_COMMIT=2fba2550182d81b36423447221823e98e227482a
REPORT_HASH=$(sha256sum docs/dream-cycle/2026-12-28-security-adversarial-report.md | awk '{print $1}')
printf '%s%s' "$REPORT_HASH" "$SESSION_COMMIT" | sha256sum | awk '{print $1}'
# must equal the WITNESS value published in the PR body and LEDGER.md
```

Additional verification specific to tonight's candidate:
4. Re-run `npm ci && npm run build && npm test` → must reproduce 114/114,
   0 regressions against the 106/106 baseline at the parent commit.
5. Re-run `npm audit --json` and `npm audit --omit=dev --json` on a fresh
   `npm ci` → counts will drift over time (devDependency advisories churn),
   but `--omit=dev` should remain 0 unless a runtime dependency changed.

## Recommendation

`evaluated: accepted` for the candidate (audit-severity classifier: correct,
tested, additive, critic-cleared). A human should: (1) review and merge this
PR (tiny, additive, 114/114 green) and, separately, dependabot PR #1 (open
116 days, fixes the vitest-group critical/high advisories this report
measured); (2) act on issue #211's still-open recommendation — the ledger
gap and PR backlog are the real bottleneck, not this repo's code quality;
(3) decide whether `redblue` evaluation is wanted badly enough to provision
a key, or should be removed from `dream.config.json` as dead configuration.
