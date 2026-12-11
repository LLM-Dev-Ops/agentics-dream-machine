# Ledger Learning-Signals SOTA Report — 2026

**Repo:** `LLM-Dev-Ops/agentics-dream-machine` · **Night:** 2026-12-11 · **Rotation:** SLOT=1, DEEP=ledger-signals, SCAN=witness,verify

## TL;DR

`dream-machine ledger signals` — the STEP 1.1 learning-signal command this
repo's own nightly routine relies on to decide whether to bias toward a tiny,
easily-reviewable candidate — reports `zeroMergeStreak: true` **unconditionally**
whenever the ledger window contains any PR reference, because neither of its
two call sites (the CLI command, the TUI dashboard) ever supplies the
`mergedPrNumbers` ground truth the library function needs to tell "nothing
merged" apart from "we don't know." Running it against this repo's real
ledger tonight reports `zeroMergeStreak: true` even though PR #8 and PR #9 are
visibly merged into `main` (`git log --oneline` on the checked-out HEAD shows
both). The signal cannot currently be falsified — it is a constant dressed up
as a measurement. Candidate: make absence-of-evidence render as
`mergeStatusUnknown`, not as a false `zeroMergeStreak`.

## What's new (graded)

- **[A — reproduced live, this session]** `node packages/cli/dist/bin.js ledger
  signals --path docs/dream-cycle/LEDGER.md` on a fresh `npm ci && npm run
  build` checkout at commit `2fba255` returns `zeroMergeStreak: true` /
  `nightsConsidered: 7`, while `git log --oneline -5` on the same checkout
  shows `896d2a9 dream-cycle 2026-09-08 ... (#8)` and `2fba255 fix(ci) ... (#9)`
  both already on `main` — i.e. already merged. Root cause located in
  `packages/ledger/src/index.ts`: `zeroMergeStreak = prsInWindow.length > 0 &&
  (!merged || prsInWindow.every(n => !merged.has(n)))` — when `opts.mergedPrNumbers`
  is `undefined`, `!merged` short-circuits the OR to `true`. `grep -rn
  learningSignals packages/` shows exactly two call sites in production code
  (`packages/cli/src/index.ts:201`, `packages/cli/src/tui.ts:48`) and neither
  passes `mergedPrNumbers`. Only the test file exercises the "supplied" branch.
- **[A — reproduced live, this session]** `node packages/cli/dist/bin.js ledger
  verify --path docs/dream-cycle/LEDGER.md` exits 1 with 9 schema errors, all
  in historical rows 2–6 (multi-value `verdict`/`evaluated` cells like
  `"ACCEPT / INCONCLUSIVE"` and `"partial"`). Row 9 of the ledger itself
  already flagged this on 2026-09-08 ("ledger verify found 9 schema errors in
  rows 2-6, not fixed tonight"); it is still unfixed 3+ months later. Recorded
  as a scan finding, not implemented tonight — it is a data-hygiene fix, not
  the ledger-signals architectural gap, and bundling it would violate the
  one-conceptual-change rule.
- **[A — reproduced live, this session]** The repo's own documented
  `evaluatorEntrypoints.darwin` command (`npx @metaharness/darwin evolve
  --sandbox real`, from `dream.config.json`) omits the tool's required
  `<repo>` positional argument. `@metaharness/darwin`'s `cli.js` resolves
  `repoRoot = resolve(process.argv[3] ?? cwd())`; with no positional supplied,
  `argv[3]` is the literal string `--sandbox`, so the tool creates its entire
  `.metaharness/` work tree under `<cwd>/--sandbox/.metaharness/` — a stray,
  untracked directory inside this repo's own working tree (`git status`
  showed `?? --sandbox/` after a single invocation). A second invocation in
  the same cwd then fails outright (`Error: darwin: autonomous or generated
  child id already exists: g1_v0`, exit 1). This repo's `verify-entrypoints`
  classifier (`classifyEntrypointResult`, built 2026-08-13 specifically to
  catch exit-0-silent false positives) correctly calls the *first* invocation
  `live` — it produced real stdout — but has no concept of re-invocation
  safety, so a `live` verdict here does not mean "safe to call N times," which
  is exactly what bounded Darwin (STEP 12: ≤3 generations × ≤4 candidates, up
  to 12 calls in one session) would need. Recorded as a scan finding for a
  future `evaluation-adapters`/`darwin` night (slot 2); not implemented
  tonight — fixing the npx invocation itself is out of this repo's surface
  (it lives in `dream.config.json`'s command string and/or the CLI's
  classifier contract, and deserves its own frozen hypothesis).
- **[B — vendor docs, cross-checked]** GEPA's own framework docs argue scalar
  pass/fail rewards are sparse and that richer, text-shaped feedback needs
  fewer rollouts to converge — directly analogous to the fix here: a boolean
  `zeroMergeStreak` collapsing "unknown" into "false" is exactly the kind of
  sparse/lossy scalar signal the richer-feedback literature warns against.
- **[B — cross-checked against stagnation-detection literature]** A 2026
  "stagnation vs. progress" study on agent loops found an evaluator rejecting
  38% of real improvements because of exactly this class of error: collapsing
  missing/ambiguous evidence into a negative verdict rather than an honest
  "unknown." Same failure shape as this repo's `zeroMergeStreak`, different
  domain (per-step acceptance vs. a nightly cross-run signal).
- **[C — single-source, informs but doesn't justify alone]** A practitioner
  write-up on self-improving-agent quality gates reports gates needing
  explicit re-tuning once false positives/negatives were noticed in
  production — consistent with treating this as a real, previously-unnoticed
  defect class rather than a one-off typo.

## Competitors (how comparable systems treat this class of signal)

| System | Relevant practice | Grade |
|---|---|---|
| GEPA (DSPy) | Prefers rich text/trace feedback over sparse scalar reward; argues scalars lose exactly the information needed to tell "nothing happened" from "nothing worked" | B |
| Self-Evolving Agents w/ Anytime-Valid Certificates (NeurIPS 2026) | Treats "commit" decisions as sequential hypothesis tests rather than greedy accept — greedy acceptance on partial evidence inflates false commits | A (arXiv, reproducible claims) |
| Regimes (held-out gating) | Only promotes after static checks + sandbox + in-sample + held-out validation, with auditable replay logs — never infers promotion from an unmeasured dimension | B |
| Self-Authored-Verification study | Self-graded evaluators are systemically lenient; an evaluator needs a deployment-acceptance signal outside its own control (here: `gh`-sourced merge truth, not markdown-table inference) | A (arXiv) |
| Sakana AI Scientist / AutoGPT lineage | No public docs found distinguishing "no signal" from "negative signal" in their self-improvement loops — treated as an open gap, not a counter-example | C |

## Hypothesis (frozen before implementation)

> Given the Dream Machine's nightly STEP 1.1 learning-signal computation
> (`learningSignals()` in `packages/ledger`, surfaced by `dream-machine ledger
> signals` and the TUI), when the caller omits ground-truth merged-PR data —
> which both production call sites in this repo always do today — the
> `zeroMergeStreak` signal should report an explicit `mergeStatusUnknown: true`
> and leave `zeroMergeStreak: false`, instead of asserting a false
> `zeroMergeStreak: true`, subject to: (a) the two existing unit tests that
> already supply `mergedPrNumbers` explicitly must keep passing unchanged
> (when ground truth IS supplied, streak computation must not regress); (b)
> `npm test` stays green, 0 regressions, across all 7 package test files; (c)
> no new network/shell/exec surface is introduced by the fix (the CLI gains an
> optional `--merged` flag so a caller with real `gh`/CI access can inject
> ground truth; the library itself stays pure).

## Benchmarks / Evaluation

- **Evaluator:** `bench` entrypoint (`npm test`, per `dream.config.json`).
  `darwin` entrypoint not used for this candidate — see scan finding above on
  its re-invocation hazard; LLM-eval entrypoints N/A (`LLM_EVAL=blocked`, no
  `OPENROUTER_API_KEY`/`ANTHROPIC_API_KEY` present).
- **Baseline (parent, commit `2fba255`):** `npm test` → 106/106 passed, 7/7
  files, 0 failures. `ledger signals --path docs/dream-cycle/LEDGER.md` →
  `zeroMergeStreak: true` (false positive, per root-cause trace above).
- **Candidate:** see Evaluation Receipt in the issue/PR body — `npm test`
  passed/failed counts and the corrected `ledger signals` output against the
  same real ledger, both captured after the diff.

## Witness

```text
session_commit: 2fba2550182d81b36423447221823e98e227482a
report_sha256 : 92a398e9ecf41f4ea4d8065d5b4a6a210982aa31408c82ddb32feeeb5c845e59
witness       : 2b28b6bc2b8e0cd623b2cd83b124b479a405dd8f1342f383a57c58dfc1820194
```

Computed via `dream-machine witness stamp` and cross-checked with
`dream-machine witness verify` → `✓ witness VALID — report is bound to this
commit`. Reproduce with coreutils alone:

```bash
curl -sL <RAW_GIST_URL> -o report.md
REPORT_HASH=$(sha256sum report.md | awk '{print $1}')
SESSION_COMMIT=2fba2550182d81b36423447221823e98e227482a
printf "%s%s" "$REPORT_HASH" "$SESSION_COMMIT" | sha256sum | awk '{print $1}'
# must equal 2b28b6bc2b8e0cd623b2cd83b124b479a405dd8f1342f383a57c58dfc1820194
```

Note: this gist could not be published tonight (`gh auth status` reports
`GH_TOKEN` invalid → `FALLBACK=true`); it is retained locally and committed
into the PR/issue body instead of a live gist URL.

## 3 concrete next steps

1. Implement a `gh`-backed adapter (outside the pure `ledger` package, in the
   CLI, behind the existing `IO.exec` injection seam already used by
   `classifyConfiguredEntrypoints`) that supplies real `mergedPrNumbers` when
   `gh` is authenticated, so the signal can go from "unknown" to a genuinely
   measured `true`/`false` without a human pasting PR numbers by hand. Not
   attempted tonight — `gh auth status` shows `GH_TOKEN` is invalid in this
   session (`FALLBACK=true`), so the success path couldn't be evaluated with a
   real receipt; only the failure/unknown path is exercisable right now.
2. Normalize ledger rows 2–6's multi-value `verdict`/`evaluated` cells so
   `ledger verify` goes green (9 errors, flagged since 2026-09-08, still open).
3. Open a dedicated hypothesis for the `evaluatorEntrypoints.darwin` missing
   `<repo>` positional-argument bug on the next `evaluation-adapters`/`darwin`
   night (slot 2) — it pollutes the repo's working tree with an untracked
   `--sandbox/` directory and makes the second-in-a-row invocation fail, which
   directly threatens STEP 12's bounded-Darwin loop (up to 12 invocations/night).
