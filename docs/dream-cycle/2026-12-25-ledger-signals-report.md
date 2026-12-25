# Dream Machine SOTA Report — Ledger-Signals / Backlog Governance — 2026-12-25

## TL;DR

Rotated from `compiler-parity` to `ledger-signals` (repeated-finding signal: the
"nothing ever merges" finding has now been independently rediscovered in >=10
prior nights — #135, #145, #171, #184, #193, #195, #198, #203, #205, #206,
#211 — under multiple deep-dive labels, every time as prose/recommendation,
never as code). Re-confirmed the crisis with fresh, independently-gathered
numbers (not copied from last night's report) and shipped the smallest
possible code change that turns the repeated *observation* into a reusable
*signal*: `learningSignals()` now computes `backlogSaturated` from live
open/merged PR counts, so future nights (and the compiled routine, once wired
in) can check this mechanically instead of an LLM re-deriving it from prose
each time.

## What's new

- Independently reconfirmed via `gh api search/issues` tonight (not trusted
  from yesterday's PR #211 body): **94 open PRs, 2 ever merged, 14
  closed-unmerged, 102 non-PR issues**, oldest open PR is `#1` from
  2026-09-03. No `automerge-safe` (or any automerge-shaped) label exists in
  the repo's 29 labels.
- `docs/dream-cycle/LEDGER.md` on `main` still ends at 2026-09-08 (row 9).
  Every subsequent night's ledger row, ADR and report (e.g. `ADR-0003`
  referenced by issue #185, the `2026-12-24-compiler-parity-report.md`
  committed by PR #212) exists only on an unmerged branch — none of it is
  durable. The system's own stated invariant ("the ledger is the only durable
  cross-night memory") has been false on `main` for ~100 nights.
- Candidate: `backlogSaturated` learning signal (open - merged >= threshold,
  default 20), wired through `ledger signals --open-prs N --merged-prs N
  [--backlog-threshold N]`. Pure function, no network/model calls, fully unit
  tested.

## Hypothesis (frozen before implementation)

> Given the repository's real GitHub state (94 open dream-cycle PRs, 2 ever
> merged), when `ledger signals` is extended with an optional
> open-minus-merged backlog computation, then `backlogSaturated` should
> evaluate `true` for tonight's real counts at a reasonable default threshold
> (20), `false` for a healthy small backlog, and `undefined` (not a false
> "healthy") when live counts aren't supplied — with zero regressions in the
> existing 106 tests and no change to the ledger's on-disk schema.

**Confirmed exactly as stated.**

## Benchmarks / Evaluation Receipt

- Baseline (`main@2fba255`, before candidate): `npm run build` clean,
  `npm test` → **106/106** passing, 7 files.
- Candidate (after the diff below): `npm run build` clean, `npm test` →
  **110/110** passing (+4 new tests, 0 removed, 0 modified pre-existing
  tests), 0 regressions.
- Live run against this repo's real counts:
  `node packages/cli/dist/bin.js ledger signals --path docs/dream-cycle/LEDGER.md --open-prs 94 --merged-prs 2`
  → `"backlogSaturated": true` (all other signals unchanged:
  `zeroMergeStreak: true`, `duplicateDirections: []`, `lowScoreStreak: false`,
  `blockedEvalStreak: false`).
- Non-tautology check (independent-critic replay): `git stash` the
  implementation diff only, keep the 4 new tests → **3 of 4 new tests fail**
  (the 4th, "undefined when no counts supplied", passes vacuously both ways
  since the field doesn't exist pre-change — expected and disclosed, not
  hidden). Confirms the tests exercise real logic, not tautologies.
- Diff size: 4 files, **59 insertions / 2 deletions** (well under the 300-line
  target; one conceptual change).
- `npm run typecheck`: same pre-existing, unrelated `TS18002` ("files list in
  tsconfig.json is empty") on both baseline and candidate — not introduced
  tonight, matches PR #211's prior observation of the same error.
- Darwin: `npx @metaharness/darwin --version` **succeeded** tonight (unlike
  every prior night back to #9, which reported install failures from no
  network) — but there is no committed benchmark/genome corpus for a
  governance heuristic like this, and fabricating one to justify running
  Darwin would be evaluator-shopping. `DARWIN=not-applicable` (no evolvable
  parameter space tonight), recorded honestly rather than silently skipped.

## Evidence log (classified)

- OBSERVATION: 94 open / 2 merged / 102 issues / no automerge label (gh api,
  tonight).
- OBSERVATION: ledger on `main` stale since 2026-09-08; `ADR-0003` and the
  2026-12-24 report exist only on unmerged branches.
- MEASUREMENT: 106→110 tests, 0 regressions, 59/2 diff stat (from this
  session's own `npm test` / `git diff --shortstat` runs).
- MEASUREMENT: 3/4 new tests fail under reverted-implementation replay.
- INFERENCE: the backlog is structural (missing label + no CI job to gate on
  it), not a one-off lapse — consistent across every surface/deep-dive that
  has touched it.
- DECISION: ship the signal as a standalone, minimal, additive change;
  defer wiring it into the compiled routine (`packages/compile`) to a future
  night, to keep tonight's diff reviewable and avoid conflating "measure the
  problem" with "change the routine's control flow" in one PR.
- REJECTION: considered re-fixing `validateConfig()` schema gaps (already
  correctly done, unmerged, in PR #191 — superseding #107/#127/#147/#163/
  #173/#183) and the `tui --no-color` ANSI leak (already fixed, unmerged, in
  PR #202). Both rejected as pure duplication — "re-deriving it adds backlog,
  not evidence" (PR #211's own words, still true).
- REJECTION: considered creating the `automerge-safe` label directly. Rejected:
  creating the very gate that would let a future PR auto-merge is adjacent to
  self-promotion infrastructure and is a human-owned repo-configuration
  decision, not a code candidate — left as an explicit human action item
  instead (see Recommendation).

## Reward-Hack Check

No test/gold data modified. The non-tautology replay (above) worked against,
not for, a favorable read of tonight's own candidate — a hidden/fabricated
corpus wasn't substituted for the missing Darwin corpus (declared
not-applicable instead of invented). No threshold, gate, or evaluator was
touched. Default `backlogThreshold=20` is disclosed as a judgment call, not
derived from a benchmark — flagged as an open question, not hidden. Verdict:
**clear**.

## Security Review

No security-sensitive surface: pure data computation, no new execution paths,
no credentials, no network calls, no change to `evaluatorEntrypoints` or the
witness/verify gate. Dependabot's existing critical/high advisories (noted by
PR #211) are unchanged tonight; out of scope for `ledger-signals`.

## Scan Findings

- **witness, verify** (slot-1 scan, since DEEP rotated into slot 1's surface):
  `witness stamp`/`verify` round-trip unaffected by this change; not
  exercised further tonight beyond tonight's own stamp (below). No new
  finding.
- **config-schema, golden-snapshots** (slot-0 scan, pre-rotation): unchanged
  tonight — `validateConfig()` schema gaps remain correctly fixed, unmerged,
  on PR #191 (no new work needed; re-touching it would duplicate #211).

## Competitors (grade B/C, not independently re-verified tonight — process-integrity audit, not literature review)

- **METR (2026-03)**: ~half of SWE-bench-Verified PRs that *pass tests* from
  recent coding agents would **not** be merged into `main` by repo
  maintainers — tests-green is not merge-ready, matching this repo's own
  PR #191 (tests pass, still unmerged 11 days later). Grade A (official
  study), not re-run tonight — single citation, so treated as grade B here.
- **OpenHands "Verification Stack" (2026-05 blog)**: automated critic +
  review-bot gates *before* a human sees the PR, reporting a 58% cut in mean
  time-to-merge. Grade B (vendor blog).
- **arXiv "Circuit Breaker" PR-governance model**: a creation-time classifier
  (AUC 0.96, complexity features) that flags high-maintenance agent PRs before
  human review starts, on a 33k-PR corpus. Grade B (single paper, not
  reproduced here) — the closest external precedent for tonight's
  `backlogSaturated` signal, though theirs predicts per-PR review cost and
  ours is a repo-level aggregate trigger; worth distinguishing, not conflating.
- **Sakana AI "Agentic Scientist" v3**: keeps a human judgment gate even with
  automated evidence checks; cites a case where human inspection caught a
  high-scoring candidate that broke an intended rule. Reinforces this
  routine's own "evaluation is not promotion" invariant. Grade B.
- Not re-researched: DSPy/GEPA, AutoGPT lineage — no new ground to cover
  beyond what's already in this repo's own README/ADR-0001 competitor table.

## Next Steps (concrete, human- or future-night-actionable)

1. **Human**: merge PR #191 and PR #202 — both are tested, mergeable, and
   independently reconfirmed correct across two separate nights (#211 and
   indirectly tonight). Every night they stay open, 6-11 more near-duplicate
   PRs get opened against the same bugs.
2. **Human**: create the `automerge-safe` label (or an equivalent) and wire a
   CI job to it, or remove the auto-merge language from the compiled nightly
   prompt until one exists — today the "guarded auto-merge ENABLED" clause in
   every compiled routine describes a gate that cannot be reached.
3. **Future night**: once a human has triaged the backlog once, wire
   `backlogSaturated` into `packages/compile`'s routine template so STEP 0.6
   (budget) or STEP 1.1 can mechanically force `EVALUATED=audit-only /
   VERDICT=INCONCLUSIVE`, skipping STEP 17-20's new-issue/new-PR path, for as
   long as the backlog stays saturated — turning tonight's measurement into
   an enforced control, not just a printed number. This is the point at which
   an ADR becomes warranted (it changes the harness's own control flow); it
   is deliberately *not* done tonight, to keep this diff to one conceptual
   change.

## Witness

`dream-machine witness stamp` hashes this exact file's raw bytes, so — as
noted on every prior report (2026-08-13, 2026-09-08, 2026-12-24) — the stamp
cannot be written *inside* the file it stamps. This section is filled in
immediately before the file is committed, over content identical up to this
point. The committed copy at
`docs/dream-cycle/2026-12-25-ledger-signals-report.md` is the frozen, hashed
artifact.

```text
SESSION_COMMIT = 2fba2550182d81b36423447221823e98e227482a
REPORT_HASH    = a96afc11ef165fad344dcc13a9bc54fe26a8ca7fc4aa972bdb6cc2bc55bd34c0
WITNESS        = 4076905b07257c27aa22c8f3f4fb18c43345684c7345450de4f6d503b10ed0a7
```

Verifier procedure: (1) `git diff 2fba255 -- packages/ledger/src/index.ts
packages/cli/src/index.ts` on the candidate branch — confirm the diff is
additive-only (59 insertions / 2 deletions, no deletions in non-test logic);
(2) `git worktree add /tmp/x <candidate-branch> && cd /tmp/x && npm ci && npm
run build && npm test` — expect 110/110; (3) `node packages/cli/dist/bin.js
ledger signals --path docs/dream-cycle/LEDGER.md --open-prs 94 --merged-prs
2` — expect `"backlogSaturated": true`; (4) `git stash` the two non-test
files only, re-run `npm test` — expect 3 of the 4 new tests to fail (not a
compile error) while all 106 pre-existing tests still pass; (5) `git stash
pop`, `sha256sum docs/dream-cycle/2026-12-25-ledger-signals-report.md`,
concatenate with `2fba2550182d81b36423447221823e98e227482a`, `sha256sum`
again — compare to `WITNESS` above.
