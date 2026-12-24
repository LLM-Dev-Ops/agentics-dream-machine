# Dream Cycle Process-Integrity Report — 2026-12-24

**Rotation:** slot 4 (`DAYINT % 5 = 4` → developer-experience/cli,tui) **rotated
forward to slot 0** (compiler-parity/config-schema,golden-snapshots) per the
repeated-finding learning signal: the developer-experience `--no-color` ANSI
leak has already been found, fixed, tested (113/113) and left unmerged as
PR #202 (2026-12-19), itself documented as the "7x-rediscovered" bug in
PR #200 (2026-12-18). Re-deriving it an 8th time would add backlog, not
evidence. Scan surfaces (`cli`,`tui`) were read-only re-checked against #202
below; no new scan finding opened.

## TL;DR

This repo's own ledger (`docs/dream-cycle/LEDGER.md`) has not been updated
since the 2026-09-08 row, yet the GitHub issue tracker shows **93 open PRs**
and **210** total issues/PRs — i.e. roughly **100 unrecorded nightly cycles**
between 2026-09-09 and 2026-12-23. Across the *entire* history, exactly **2**
PRs have ever merged (#8, #9 — both from the 2026-09-08 night, before the gap
began). No `automerge-safe` label exists in the repo's label set, so the
guarded auto-merge path this process's merge policy depends on has never had
anywhere to land, even for a candidate that would otherwise qualify.

Tonight's falsifiable hypothesis therefore targets the *process*, not new
code: pick the newest fully-specified, zero-regression, unmerged candidate
already sitting in the backlog (PR #191, compiler-parity, 2026-12-14) and
independently replay every quantitative claim in its evaluation receipt
against the unchanged baseline, rather than writing a ninth consolidation
PR for the same `validateConfig()` gaps.

## Hypothesis (frozen before replay)

> Given PR #191's evaluation receipt (dream-cycle 2026-12-14, compiler-parity,
> branch `dream/2026-12-14-compiler-parity`, base `2fba255`), when every
> quantitative claim in it is independently replayed against the identical,
> still-unchanged baseline commit, then every number in the receipt should
> reproduce exactly, subject to: no code in the candidate is modified during
> replay, and the replay uses the same evaluator (`npm test` / vitest) the
> receipt itself used.

**Tested. Partially falsified** — see Evidence.

## Why this candidate, not a new one

STEP 3's five-candidate framing assumes new research is the scarce resource.
Tonight the scarce resource is *merge attention*: 93 open PRs, 2 merges ever,
and a backlog that already contains a correct, tested, 140/140-passing fix for
the exact compiler-parity gaps this slot would otherwise re-discover (PR #191
explicitly supersedes six *other* unmerged PRs for the same function:
#107, #127, #147, #163, #173, #183). Scored against the standard rubric, "open
PR #212 re-fixing `validateConfig()`" loses to "verify PR #191 is still sound
and flag it" on every axis except novelty: identical fit/testability/
production-value, strictly worse reviewability (one more diff to review
instead of zero), and negative measurability (it would re-claim credit for
work already evidenced). Candidate selected: **independent replay
verification of PR #191**, with the backlog/ledger-gap finding as the
surrounding context that makes the replay worth doing.

## Evaluation Receipt

Evaluator: `npm test` (vitest), this repo's own `bench` entrypoint — identical
to the one PR #191 used. `LLM_EVAL=blocked` (no `OPENROUTER_API_KEY` /
`ANTHROPIC_API_KEY` in this session) — by design; nothing tonight needed a
model call.

Setup: `git worktree add` on `origin/dream/2026-12-14-compiler-parity`
(commit `c24acec`, parent `ff4b46a`, base `2fba255` — confirmed to be
`main`'s current `HEAD`, i.e. **zero drift** since the PR was opened).

| Claim in PR #191 | Replayed result | Match? |
|---|---|---|
| Baseline `main@2fba255`: 106/106 tests | 106/106 (re-ran on current `main`) | ✅ |
| Candidate: 140/140 tests (+34, 0 removed/modified) | 140/140, diff confirms `index.test.ts` +46/-0, two new test files | ✅ |
| `npm run lint`: clean | clean | ✅ |
| `npm run build`: clean | clean | ✅ |
| `npm run typecheck`: pre-existing `TS18002` (empty root `tsconfig.json`), unrelated to this change, identical on `main` | reproduced verbatim, identical error, identical on unmodified `main` | ✅ |
| `gh api .../pulls/191` mergeable | `mergeable: true`, `draft: true`, `state: open` | ✅ |
| Non-tautology check: reverting only `validateConfig()`'s implementation (keeping every new test) makes **20 of 140** tests fail, "exactly the new checks exercising the reverted logic" | Reverting only `config.ts` to the `2fba255` version (keeping all new tests) makes **26 of 140** tests fail — not 20. All 26 are genuinely new-logic tests (type guards, cron-hour range, `bonusModuli` value/key checks); 0 are spurious import/compile failures. | ❌ **discrepancy: 26, not 20** |

## Evidence

- MEASUREMENT: every structural/count claim in PR #191's receipt reproduces
  exactly except the non-tautology revert count (claimed 20, measured 26).
- OBSERVATION: the 6 extra failing tests the receipt undercounted are real,
  non-tautological assertions of the new logic (`rejects a plain
  out-of-range cron hour`, 5× `bonusModuli` value-type checks, `compile()`
  throws on malformed `bonusModuli`) — the discrepancy understates how much
  the fix actually changes, it does not overstate it. No reward-hack
  direction (cherry-picking a bigger number) is indicated.
- INFERENCE: the receipt's author likely ran the non-tautology check against
  an intermediate commit on the branch, or miscounted by hand, before the
  final `git commit`; the final diff and final `npm test` numbers (140/140,
  106/106) are exactly right — only the *secondary* verification step's count
  drifted from what shipped.
- OBSERVATION (backlog): 102 `dream/*` branches exist on `origin`; 93 PRs are
  open; 2 have ever merged (#8, #9, both pre-dating the gap); the
  `automerge-safe` label referenced by this routine's merge policy does not
  exist in the repo (`gh api .../labels` — 29 labels, none named
  `automerge-safe`); the ledger's last row is 2026-09-08, ~100 nights behind
  the issue tracker's `210` total issues/PRs.
- DECISION: do not open a 9th consolidation PR for `validateConfig()`. Do not
  re-litigate the `--no-color` fix (already correct, in PR #202). Record the
  replay discrepancy and the backlog/ledger-gap finding; let a human decide
  whether to merge #191/#202 as-is or request a receipt correction first.
- REJECTION: the narrow hypothesis ("every quantitative claim in #191's
  receipt reproduces exactly") is REJECTED by the 20-vs-26 discrepancy. The
  broader claim that matters for merge safety — **the candidate diff itself
  is correct, additive-only, and currently 140/140 with zero regressions** —
  is CONFIRMED, independently, tonight.

## Reward-Hack Check

Independent of PR #191's own author (this is a fresh session with no memory of
writing #191). No gold data, fixtures, or thresholds were touched during
replay — the worktree was discarded (`git worktree remove --force`) after
measurement, and no commit in this report's branch alters `packages/compile/
src/config.ts` or its tests. The discrepancy found works *against* #191's
author's numbers (a more favorable count would have been to find exactly 20
or fewer), so there is no incentive-shaped bias in this finding. Verdict:
**clear**.

## Darwin Lineage

`DARWIN=not-applicable`. `npx --no-install @metaharness/darwin` fails
(`canceled due to missing packages and no YES option`) — no network access
to install in this sandbox, consistent with every prior night since #9.
A verification/replay task has no evolvable parameter space regardless.

## Security Review

No security-sensitive surface touched. This is a read-only replay against an
existing, already-reviewed candidate; no code was merged, pushed to `main`,
or had its evaluator/gates modified. The backlog finding itself has a
security angle worth flagging: 5 of the repo's 23 `npm audit` advisories are
critical (devDependencies only, per earlier nights' scans) and have sat
unaddressed across the same ~100-night gap — not fixed tonight (out of
tonight's slot), but worth a human's attention given how long remediation
PRs apparently sit unmerged in this repo.

## Scan Findings

- **cli/tui** (today's scan surface): re-confirmed PR #202's claim by reading
  its receipt and the current `packages/cli/src/tui.ts` — the `--no-color`
  ANSI leak is still present on `main` (PR unmerged); no new cli/tui finding.
- **config-schema/golden-snapshots**: covered by tonight's deep dive above.

## Competitors (context, not re-researched tonight)

Sakana AI Scientist, OpenHands, DSPy/GEPA, SWE-agent, AutoGPT lineage — no new
competitor claims tonight; this was a process-integrity audit, not external
research. Grade: N/A (internal replay, not a literature claim).

## Recommendation

1. A human should review and merge PR #191 (compiler-parity, 140/140, zero
   regressions, mergeable) and PR #202 (developer-experience, 113/113, zero
   regressions, mergeable) — both ready, both superseding multiple older open
   PRs (#191 alone would let #107/#127/#147/#163/#173/#183 close as
   superseded).
2. #191's PR description should be corrected: non-tautology revert count is
   26, not 20 (doesn't change the verdict, but the discipline this repo
   names — "witness-every-quantitative-claim" — means it should say 26).
3. `docs/dream-cycle/LEDGER.md` needs a backfill or an explicit "ledger gap:
   2026-09-09 .. 2026-12-23, ~100 nights, see issue tracker" marker — as
   written it currently implies only 7 nights of history ever happened.
4. Either create the `automerge-safe` label and actually gate a CI merge job
   on it, or drop the auto-merge-policy language from the compiled prompt
   until that label exists — right now it describes a path that cannot be
   taken.

## Witness

`dream-machine witness stamp` hashes this exact file's raw bytes, so — as
noted 2026-08-13 and 2026-09-08 — the stamp cannot be written *inside* the
file it stamps. This section is filled in immediately before the file is
committed, over content identical up to this point. The committed copy at
`docs/dream-cycle/2026-12-24-compiler-parity-report.md` is the frozen,
hashed artifact.

```text
SESSION_COMMIT = 2fba2550182d81b36423447221823e98e227482a
REPORT_HASH    = 3c39feefa779723cc7130ea27043a1d4f7f41c0cf0f28d1734e5d850273a3636
WITNESS        = 5313455bc8d520e19197067780675026404fafc3ead84b7b6d3f1b170997ed5a
```

Verifier procedure: (1) `git show 2fba255:packages/compile/src/config.ts` vs
`origin/dream/2026-12-14-compiler-parity`'s version — confirm the diff is
additive-only; (2) `git worktree add /tmp/x origin/dream/2026-12-14-compiler-parity && cd /tmp/x && npm ci && npm run build && npm test` — expect 140/140;
(3) replace `packages/compile/src/config.ts` with the `2fba255` version only,
re-run `npm test` — expect 26 failing (not 20), all in
`config-type-guards.test.ts` / `index.test.ts`, none elsewhere; (4) `git
checkout -- packages/compile/src/config.ts && npm test` — expect 140/140
again; (5) `sha256sum docs/dream-cycle/2026-12-24-compiler-parity-report.md`,
concatenate with `2fba2550182d81b36423447221823e98e227482a`, `sha256sum`
again — compare to `WITNESS` above.
