# Ledger Learning-Signals SOTA Report — 2026

## TL;DR

`dream-machine ledger signals` computes STEP 1.1's `zeroMergeStreak` learning
signal — the flag that is supposed to say "no candidate PR merged recently, so
bias tonight toward a tiny, easily-reviewable change." The CLI never wires a
real GitHub merge-status lookup into `learningSignals()`, so the signal is
**vacuously true** whenever any PR number appears in the lookback window,
regardless of whether that PR actually merged. Ground truth from this repo's
own GitHub history contradicts last night's read of the signal: PR #8 (the
2026-09-08 dream-cycle candidate) **is merged** (`merged_at:
2026-09-08T05:29:36Z`), yet `ledger signals` on tonight's ledger still reports
`zeroMergeStreak: true`. Candidate: add a `--merged <csv>` flag to `ledger
signals`, threaded into the existing (already-tested, already-pure)
`learningSignals(rows, { mergedPrNumbers })` option that the library has had
all along but the CLI never used.

Secondary SCAN=verify finding (not implemented tonight, flagged for human
attention): the `darwin` evaluator entrypoint configured in
`dream.config.json` (`npx @metaharness/darwin evolve --sandbox real`) is
missing its required `<repo>` positional argument. Reproduced live tonight:
running it creates a stray `--sandbox/` directory (with a `.metaharness/`
subfolder) in the working directory instead of evolving anything — exit 0,
non-empty output, so `classifyEntrypointResult` correctly calls it "live" but
"live" here does not mean "ran as intended." This likely means every past
night's "Bounded Darwin" stage that invoked this exact command ran against an
unintended target. See "Scan Findings" below.

## What's new

- Confirms, with a live `gh api` cross-check, that `zeroMergeStreak` in
  `packages/ledger/src/index.ts` is correct as a *pure function* (it already
  accepts `mergedPrNumbers`) but the CLI (`packages/cli/src/index.ts`, `ledger
  signals` subcommand) has never passed that option, so the deployed behavior
  has been wrong since the option was added.
- First time this repo's own ledger tooling has been checked against live
  GitHub state rather than taken at face value.
- Surfaces a second, independent entrypoint-liveness bug (the `darwin`
  missing-`<repo>`-argument issue) in the same family as the 2026-08-13
  `redblue` npx-symlink finding (ADR-0002) — "exit 0 with output" is not
  sufficient evidence an evaluator ran as configured.

## Competitors / prior art (graded)

| Source | Grade | Relevance |
|---|---|---|
| [Darwin Gödel Machine, ICLR 2026](https://arxiv.org/pdf/2505.22954) (Sakana AI / UBC) | A — peer-reviewed, accepted ICLR 2026 | States the core assumption this repo's own gate echoes: "the benchmark score is the gate, and also the point of greatest risk for reward hacking." Directly supports why tonight's fix matters: a learning *signal* that silently never reflects ground truth is a softer version of the same failure mode — the control loop trusts a number that isn't measuring what it claims to. |
| MSR 2026 preprint on agent-authored PR integration signals (AIDev dataset) | B — preprint, single study, cross-checked via multiple independent citations | Studies which review-time signals associate with successful PR integration; separately reports the authors found a false-positive PR-merge-detection bug of their own during validation. Corroborates that "did this PR actually merge" is an easy thing to get wrong in exactly the way this repo's CLI got it wrong (defaulting to a vacuous answer rather than checking). |
| GEPA (Genetic-Pareto reflective prompt evolution), [arXiv:2507.19457](https://arxiv.org/html/2507.19457v1) | A/B — arXiv + official repo, cross-checked | Optimizes against a real, measured fitness signal rather than a self-reported one; same principle this fix restores for `zeroMergeStreak`. |
| MemCoder (experience self-internalization), March 2026 preprint | C — single-source preprint | Turns *validated* (human-approved) solutions into long-term memory; underscores that self-improvement loops should learn from confirmed outcomes, not assumed ones — which is exactly what an un-wired merge check fails to do. |
| "Beyond Commit Counting" (blog, 2026) | C — single-author, self-reported | Argues an agent's improvement is bounded by the quality of its feedback signal; anecdotal but aligned with tonight's finding. |

No C-grade source is used alone to justify the implementation — the actual
justification is this repo's own `gh api` ground truth (see Evaluation
Receipt).

## Hypothesis (frozen before implementation)

> Given the Dream Machine's `ledger signals` CLI command and STEP 1.1's
> zero-merge-streak learning signal, when `learningSignals()` is invoked by the
> CLI without a real GitHub merge-status lookup (current behavior:
> `mergedPrNumbers` always `undefined`), then `zeroMergeStreak` reports `true`
> whenever any PR reference exists in the lookback window — even when that PR
> is confirmed merged (ground truth: PR #8, merged 2026-09-08T05:29:36Z) — a
> false signal that can mis-steer STEP 1.1's "bias toward a tiny candidate"
> rule on nights it shouldn't apply. Adding a `--merged <csv>` flag to
> `dream-machine ledger signals`, threaded into the existing
> `learningSignals(rows, { mergedPrNumbers })` option, should make
> `zeroMergeStreak` match ground truth once the caller supplies known-merged PR
> numbers, with (a) zero regressions in the existing test suite, (b) identical
> default behavior when `--merged` is omitted, and (c) no change to the
> computation of any other signal (`duplicateDirections`, `lowScoreStreak`,
> `blockedEvalStreak`).

## Benchmarks / Evaluation

Evaluator: `npm test` (vitest, the repo's `bench` entrypoint) — deterministic,
no model calls (`LLM_EVAL=blocked`: no `OPENROUTER_API_KEY`/model-calling
credential present in this environment; the candidate is testable without one,
per STEP 0.5's credentials reality check).

See Evaluation Receipt / Witness sections for the actual before/after run.

## 3 concrete next steps

1. Fix `dream.config.json`'s `darwin` evaluator entrypoint — it is missing the
   required `<repo>` positional argument (`npx @metaharness/darwin evolve
   --sandbox real` → should be e.g. `npx @metaharness/darwin evolve . --sandbox
   real`). Reproduced tonight: it silently creates a stray `--sandbox/`
   directory instead of evolving the target repo. This touches evaluator
   infrastructure, so it is human-review-only regardless of the guarded
   auto-merge policy — flagged for the next night or immediate maintainer
   action, not implemented tonight to keep this candidate to one conceptual
   change.
2. Repair `docs/dream-cycle/LEDGER.md` rows 2–6, which `ledger verify` has now
   flagged for a third consecutive inspection (2026-08-13, 2026-09-08,
   tonight) with 9 structural errors (composite `evaluated`/`verdict` values
   like `"ACCEPT / INCONCLUSIVE"` outside the single-value schema). This is a
   historical-data repair, not a harness-evolution candidate, and risks losing
   information encoded in those rows — needs a deliberate migration plan, not
   a nightly diff.
3. Give `lowScoreStreak` a real data source: today it is permanently `false`
   because no gist self-score is ever recorded anywhere in the ledger schema
   or CLI. Either add a column or a sidecar file before STEP 1.1 can honestly
   claim to track it.

## Witness

`dream-machine witness stamp` hashes this exact file's raw bytes, so — as
established 2026-08-13 and 2026-09-08 — the stamp cannot be written *inside*
the file it stamps without invalidating itself. This gist is the frozen,
hashed artifact; the actual `REPORT_HASH`/`SESSION_COMMIT`/`WITNESS` triple is
published in the companion GitHub issue, the PR body, and
`docs/dream-cycle/LEDGER.md`. Anyone can independently reproduce it:

```bash
curl -sL <RAW_GIST_URL> -o report.md
REPORT_HASH=$(sha256sum report.md | awk '{print $1}')
printf '%s%s' "$REPORT_HASH" "$SESSION_COMMIT" | sha256sum | awk '{print $1}'
# must equal the WITNESS value published in the issue, PR body, and LEDGER.md
```
