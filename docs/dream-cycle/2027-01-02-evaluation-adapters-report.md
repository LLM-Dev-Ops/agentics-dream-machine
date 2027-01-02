# Evaluation-Adapters SOTA Report — 2027

## TL;DR

Tonight's rotation (`DEEP=evaluation-adapters`, `SCAN=flywheel,darwin`) finds a
structural bug in the nightly loop's own memory: `dream-machine ledger
signals` — the STEP 1.1 command this very routine calls every night — never
passes `mergedPrNumbers` to the (correctly unit-tested) `learningSignals()`
library function. The option defaults to `undefined`, and `undefined` is
coded as "assume nothing merged," so `zeroMergeStreak` reads `true`
unconditionally whenever any PR number appears in the ledger window —
whether or not that PR actually merged. This is not hypothetical: PR #8 (this
repo's only real dream-cycle PR, 2026-09-08) **did** merge, and the
2026-09-08 report's own Recommendation #1 explicitly cites `zeroMergeStreak:
true` from this exact command as the reason it picked a smaller candidate
that night — a real prior decision steered by a signal that could not
structurally have read otherwise. Candidate: add a `--merged <csv>` flag to
`ledger signals` that threads known-merged PR numbers (sourced by the
caller's STEP 1 `gh`-based fate recheck, exactly as the routine already
prescribes) into the existing, already-tested `mergedPrNumbers` option. Zero
behavior change when the flag is omitted. Separately, this session's `darwin`
scan found that this repo's literal configured `darwin` evaluator entrypoint
(`npx @metaharness/darwin evolve --sandbox real`) (a) is genuinely installable
tonight (network access differs from the 2026-09-08 night, when it was
`blocked`/not cached) but (b) litters the working directory with a stray
`--sandbox` directory on every invocation, and (c) the tool's own help text
states `--sandbox real` "cannot distinguish between mutated harness surfaces
— every variant will score identically," meaning the literal configured
command structurally cannot satisfy STEP 10-14's Bounded-Darwin convergence
requirement. Not fixed tonight (a `dream.config.json` evaluator-entrypoint
change is gate/safety infrastructure — human-review-only, and a distinct
decision from tonight's candidate) but fully evidenced below.

## What's new

- Confirmed by reading `packages/ledger/src/index.ts` and
  `packages/cli/src/index.ts` in full: `learningSignals(rows, opts)` accepts
  `opts.mergedPrNumbers: Set<string>` and is correctly unit-tested for both
  the merged and zero-merged case (`packages/ledger/src/index.test.ts:112-127`).
  But the CLI's only caller, `ledger signals` (`packages/cli/src/index.ts:199-203`),
  invokes `learningSignals(rows)` with **no second argument at all** — not
  even an empty object. There is currently no flag, no config key, no path by
  which a real merge-fate recheck (which STEP 1 of this very routine already
  performs via `gh`) can ever reach the signal. The gap is total, not partial.
- Verified live tonight: `gh api repos/LLM-Dev-Ops/agentics-dream-machine/pulls/8`
  → `"merged": true`. `node packages/cli/dist/bin.js ledger signals --path
  docs/dream-cycle/LEDGER.md` → `"zeroMergeStreak": true`. Ground truth and
  the tool's own answer disagree, and no CLI invocation of `ledger signals`
  could ever make them agree.
- Found the consequence in the historical record, not just in theory: the
  2026-09-08 report (`docs/dream-cycle/2026-09-08-security-adversarial-report.md`,
  Recommendation #1) reads *"this session's zero-recent-merge learning signal
  (`dream-machine ledger signals` → `zeroMergeStreak: true`) biases tonight
  toward the smaller, more easily reviewable candidate"* — a real architectural
  choice, made the night before PR #8 (which that same report shipped) had
  even been reviewed, let alone merged. The signal was incapable of reporting
  anything else, by construction.
- `ledger verify` still reports the same 9 schema errors in rows 2-6 that the
  2026-08-13 and 2026-09-08 reports both already flagged (portfolio-wide rows
  referencing issues/PRs/repos — `#24`, `redacted #219`, `openAVO#1`,
  `RuVector#908` — that do not exist in `LLM-Dev-Ops/agentics-dream-machine`).
  Third consecutive night noting this, per the learning-signal rule ("a
  finding repeated in ≥3 prior nights → rotate") this is now flagged for a
  **future night's DEEP dive to actually fix** (append-only ledger history
  should not be rewritten as a side effect of an unrelated candidate tonight).

## Hypothesis (frozen before implementation)

> Given this repo's ledger (`docs/dream-cycle/LEDGER.md`) and the
> `dream-machine ledger signals` CLI command STEP 1.1 depends on, when the CLI
> gains a `--merged <csv-of-pr-numbers>` flag that threads a `Set` into the
> pre-existing, already-unit-tested `learningSignals(rows, { mergedPrNumbers })`
> option, then supplying ground truth for PR #8 (`--merged 8`) should flip
> `zeroMergeStreak` from `true` to `false` against this repo's real
> `LEDGER.md` — while omitting the flag entirely must reproduce tonight's
> baseline output byte-for-byte (backward compatible) — subject to: no
> pre-existing test weakened or removed, the new flag stays pure/deterministic
> (the CLI parses a caller-supplied string; it never shells out to `gh` or the
> network itself), and zero behavior change to `verify`/`stats`/`append`.

## Benchmarks / Evaluation

Real evaluator: `npm test` (vitest), this repo's own `bench` entrypoint.
Parent evaluated first, then candidate, identical corpus (`packages/*/src/*.test.ts`).

| | Baseline (parent, commit 2fba255) | Candidate (working tree) |
|---|---|---|
| Test files | 7 | 7 (no new file: 5 cases added to the existing `packages/cli/src/index.test.ts`) |
| Tests | 106 | 111 (+5, 0 removed, 0 modified) |
| Result | 106 passed | 111 passed |
| Lint | clean | clean |
| Typecheck (per-package `tsc -p tsconfig.json`, all 6 packages, via `npm run build`) | clean | clean |
| Build | clean | clean |

Diff (`git diff --stat`, exact, after the independent critic's round-trip —
see Reward-Hack Check): 2 files changed, 44 insertions(+), 2 deletions(-) —
`packages/cli/src/index.ts` (+7/-2: parse `flags.merged` with a `typeof`
guard, build a `Set`, pass it through, one help-text line) and
`packages/cli/src/index.test.ts` (+39/-0: 5 cases in the existing
`describe('ledger')` block, one of them added in response to the critic's
finding). One conceptual change (thread the existing, tested option through
the CLI surface that never exposed it, with safe degradation on a malformed
flag value). No pre-existing test touched or modified. (Note: the repo's
root `tsconfig.json` has an empty `files`/`include` list, so the workspace
`npm run typecheck` script's `tsc -b --noEmit` step errors with `TS18002`
independent of this diff — confirmed pre-existing via `git show
HEAD:tsconfig.json`, unrelated to tonight's candidate; per-package
typechecking via `npm run build`'s `tsc -p tsconfig.json` step is clean.)

Live receipt — before/after, against this repo's real `LEDGER.md`:

```
$ node packages/cli/dist/bin.js ledger signals --path docs/dream-cycle/LEDGER.md
{
  "zeroMergeStreak": true,
   ...
}

$ node packages/cli/dist/bin.js ledger signals --path docs/dream-cycle/LEDGER.md --merged 8
{
  "zeroMergeStreak": false,
   ...
}

$ gh api repos/LLM-Dev-Ops/agentics-dream-machine/pulls/8 --jq .merged
true
```

`--merged 8` matches `gh`'s ground truth; omitting `--merged` reproduces the
exact prior JSON (confirmed byte-for-byte in the new test).

## Darwin (bounded evolution)

`DARWIN=not-applicable`, same reasoning as 2026-08-13/2026-09-08: no evolvable
population exists for a small, exhaustively-branched flag-parsing change.
Bounded Darwin's generations×children search needs a mutable candidate
population this does not have.

## Evidence

- OBSERVATION: `learningSignals()` is unit-tested with `mergedPrNumbers` in
  `packages/ledger/src/index.test.ts:112-127`; the CLI never supplies it
  (`packages/cli/src/index.ts:199-203`, read in full before editing).
- OBSERVATION (live, reproduced twice): `gh api .../pulls/8` → `merged: true`;
  `ledger signals` (no flag) → `zeroMergeStreak: true`, on this repo's real
  `LEDGER.md`, tonight.
- OBSERVATION: `docs/dream-cycle/2026-09-08-security-adversarial-report.md`
  Recommendation #1 names this exact command+signal as the stated reason for
  a prior architectural choice.
- MEASUREMENT: `npm test` — 106/106 (baseline, commit 2fba255) → 111/111
  (candidate, after incorporating the independent critic's fix below), 0
  regressions, 0 removed/modified tests.
- MEASUREMENT: `node packages/cli/dist/bin.js ledger signals --merged 8` on
  the real `LEDGER.md` → `zeroMergeStreak: false`; without `--merged` →
  `true`. Flag absent reproduces prior output exactly (new test asserts
  this).
- OBSERVATION (darwin scan, live): `npx @metaharness/darwin evolve --sandbox
  real`, this repo's literal configured `darwin` entrypoint, run for real
  tonight — exits 0 on first invocation, prints its own warning that
  `--sandbox real` "cannot distinguish between mutated harness surfaces —
  every variant will score identically and evolution will not converge,"
  and writes a stray `./--sandbox/.metaharness/{variants,runs}/g1_v0.*`
  directory into the repo's working tree (untracked; removed before
  committing — confirmed via `git status --porcelain` before and after).
  A second invocation in the same working tree then fails outright:
  `Error: darwin: autonomous or generated child id already exists: g1_v0`.
- INFERENCE: the configured `darwin` entrypoint is (a) not idempotent across
  repeated invocations in one working tree, which directly conflicts with
  STEP 5-9's "evaluate the PARENT first ... then the candidate on the
  identical corpus" methodology if it is ever run twice in one session, and
  (b) per its own documentation, `--sandbox real` cannot produce the
  convergent signal Bounded Darwin's promotion gate requires for a
  harness-on-itself change. Not a regression introduced tonight — a
  pre-existing property of the configured command, now directly observed
  rather than inferred from a `blocked`/not-installed state as on
  2026-09-08.
- OBSERVATION (flywheel scan): `EvaluatorEntrypoints.flywheel` is a typed,
  documented optional field in `packages/compile/src/config.ts:23-24`
  ("Flywheel gate entrypoint, if the target ships one") but is unset in this
  repo's real `dream.config.json`, and no code path in `packages/cli` or
  `packages/compile` ever reads or classifies a `flywheel` entrypoint even if
  one were configured — `classifyConfiguredEntrypoints` only iterates
  whatever keys are present, so this is a schema-only, currently-inert
  surface, not a bug. Nothing to classify tonight.
- DECISION: ship the `--merged` flag as a small, additive, backward-compatible
  CLI change; do not touch `dream.config.json#evaluatorEntrypoints.darwin`
  (a distinct, human-reviewable config/gate-infrastructure decision) and do
  not rewrite `LEDGER.md` rows 2-6 (append-only ledger; rewriting history is
  a distinct, larger decision).

## Reward-Hack Check

Independent critic: a fresh general-purpose agent, no prior context, briefed
only on the mechanism and pointed at `git diff` — not this candidate's
author. It was explicitly instructed to try to find reasons to REJECT, not
to be agreeable. It independently re-ran `npm test` before (`git stash`) and
after (confirming it restored the working tree exactly), rebuilt `dist`
itself rather than trusting the author's binary, and checked ground truth
directly against `gh api .../pulls/8` and the real `LEDGER.md` (not just the
test fixture).

**Verdict: CLEAR (no blocking issues).** Independently confirmed: 106/106 →
110/110 (its own count, before this report's post-critique fix below);
purely additive diff to tests; `verify`/`stats`/`append` untouched;
`--merged`'s value only ever reaches `.match(/\d+/g)` and `Set.has()`, never
a shell command, file path, or `eval`; omitting `--merged` reproduces the
real `LEDGER.md`'s prior output unchanged (it verified this itself via
`git stash`, independent of this report's own test).

**The critic found one real, non-blocking defect, fixed before this report
was finalized:** `--merged ""` or a bare trailing `--merged` crashed with
`mergedRaw.match is not a function`, exit 1 (caught by the top-level
try/catch, so not a raw stack trace, but still an ungraceful UX bug) — root
cause: this repo's pre-existing `parseArgs` sets a bare/empty-valued flag to
the boolean `true`, and the original `flags.merged as string | undefined`
cast was unsound (no `typeof` guard) against that. **Fixed**: the cast was
replaced with `typeof mergedRaw === 'string' ? ... : undefined`, degrading
safely to the no-flag default (`zeroMergeStreak` unaffected) instead of
crashing. A new test (`'signals --merged with no value or an empty string
degrades to the no-flag default instead of crashing'`) pins this. Test count
after the fix: 106/106 → **111/111**.

**Two more non-blocking findings from the critic, logged (not fixed
tonight):**
1. The critic flagged that the original `'...reproduces the exact prior
   output (backward compatible)'` test overclaimed — it compared the current
   implementation to itself twice, not against a real pre-diff snapshot, so
   it only proved determinism, not true backward compatibility (the critic
   closed that gap itself by running the pre-diff binary via `git stash`
   against the real `LEDGER.md`). **Addressed**: that test now pins the
   exact literal JSON the no-flag path must emit for the fixture ledger,
   rather than comparing two live calls to each other.
2. **Pre-existing bug, exposed but not introduced by this diff, not fixed
   tonight**: `packages/ledger/src/index.ts`'s `prNumber()` helper
   (`/#?(\d+)/`, unmodified) uses a non-global `.match()`, so it returns only
   the *first* number in a ledger row's `PR` cell. This repo's real
   `LEDGER.md` has several rows with multi-reference cells inherited from
   the portfolio-noise rows already flagged above (e.g. `"openAVO#1; reuse
   RuVector#908"`, `"review batvu#8, LatentMesh#8, open-claude-code#24;
   dream-machine#24"`). Before tonight, this was inert — nothing ever
   populated `mergedPrNumbers`, so `prNumber()`'s output was never compared
   against anything. Tonight's `--merged` flag is what actually activates
   the risk: e.g. `--merged 1` would make the `openAVO#1`/`RuVector#908` row
   register as "this repo's own PR #1 merged," a false positive in the
   safety-relevant direction (it suppresses `zeroMergeStreak` incorrectly).
   Not fixed tonight — those rows are already known-malformed (`ledger
   verify`'s 9 pre-existing schema errors, rows 2-6, flagged for three
   consecutive nights now) and fixing `prNumber()`'s matching logic is a
   distinct, separately-reviewable change from "expose the existing option
   via a flag." Logged as a follow-up (Recommendation #4 below).

No blocking defects found after the above fix.

## Security Review

- **Tool/command-authority scope**: no new `io.exec` call added; `--merged`
  is pure string→`Set<string>` parsing inside the CLI process, no shell
  invocation, no file I/O beyond the existing `--path` read.
- **Injection surface**: `--merged` values are filtered to `\d+` substrings
  before use; cannot reach a command line or file path.
- **Credential exposure**: none — no secrets touched, `LLM_EVAL` not
  exercised (no model calls in this candidate, consistent with
  `OPENROUTER_API_KEY`/`ANTHROPIC_API_KEY` both being absent tonight —
  `LLM_EVAL=blocked`, a legitimate, declared night).
- **Darwin entrypoint (flagged, not fixed)**: running the repo's literal
  configured `darwin` command writes untracked state into the working tree
  and is not safely re-runnable without manual cleanup. Tonight's session
  reproduced this once, observed the stray directory with `git status
  --porcelain`, and removed it before making any commit — no untracked
  debris from this finding is part of the committed diff.
- **Least privilege**: the new flag adds no new capability to `IO`; every
  existing fake (`compile`, `witness`, `tui`, `ledger`) is unaffected.

## Scan Findings

**flywheel** — `EvaluatorEntrypoints.flywheel` is a typed schema field with
no backing implementation and no configured value in this repo's
`dream.config.json`. Inert, not a bug: nothing to classify, nothing
regressed. Worth a future ADR only if/when this repo actually ships a
flywheel gate; not architectural tonight.

**darwin** — the real, literal configured entrypoint (`npx @metaharness/darwin
evolve --sandbox real`) was, for the first time across three nights, actually
installable and runnable tonight (prior nights recorded `blocked`/not-cached).
Running it for real surfaced two concrete problems instead of a classifier
gap: (1) it is not idempotent — a second invocation in the same working tree
fails with "child id already exists"; (2) its own help text says `--sandbox
real` cannot produce convergent evolutionary signal for a harness-mutating
change, which is exactly the kind of change this repo's Bounded Darwin step
would apply it to. Both are pre-existing properties of the configured command,
not introduced tonight; both are logged as Recommendation items for a human
to action via a `dream.config.json` change (gate/safety infrastructure,
human-review-only by this repo's own merge policy).

## Competitors

| System | Evaluation-signal integrity under silent-default conditions | Grade |
|---|---|---|
| DSPy `Evaluate` | Officially documented: when a metric raises or returns `None`, `Evaluate` substitutes `failure_score` (default `0.0`) and continues, explicitly so one bad example doesn't zero out the rest — the docs themselves note this can mask a systematically broken metric, the same failure shape as an unset option silently resolving to the worst-case value | A (official docs, dspy.ai/diving-deeper/metrics-and-evaluation) |
| DSPy GEPA | The `feedback` channel (read by GEPA's reflective loop) is distinct from `Evaluate`'s numeric score; a metric can report a fine-looking score while its optimization-facing feedback is wrong, and GEPA will optimize toward it uncorrected | B (official docs, cross-referenced against `gepa_trusted_monitor` tutorial) |
| arXiv (June 2026), oracle strength vs. merge likelihood | After controlling for agent/PR-size/repo-popularity/task-type/language, stronger test oracles raise merge likelihood (OR≈1.28) even though raw merge rates for strong-oracle PRs are lower unadjusted — i.e. merge rate alone, unadjusted, is a confounded/misleading signal, not just a possibly-stale one | B (arXiv preprint, not independently reproduced by this session) |
| Separate 2026 preprint on PR-outcome signal quality | Merge/rejection outcome alone is argued to be a weak performance measure: 15.4% of merged PRs needed explicit reviewer feedback/direct commits, 5.5% showed no visible interaction trace at all | B (arXiv preprint, single study, not cross-checked) |
| OpenHands | Ships a documented behavioral "Stuck Detector" watching the event stream for no-progress — a different failure class (agent stall) than a CLI option silently defaulting, but the same underlying philosophy (don't trust the absence of a signal as the absence of a problem) | A (official docs, fetched directly) |
| Sakana AI Scientist / AutoGPT-lineage | No documented case found of a merge-outcome or learning-signal wiring gap specifically; community failure catalogs for AutoGPT-lineage agents document self-reported false success generally (carried over from 2026-08-13/09-08 findings, not re-verified tonight) | C |

## Gist

Attempted `gh gist create --public` tonight (this session's `gh` does have
working REST access to the repo API, unlike 2026-08-13/2026-09-08's "no
gist-creation tool present"). It failed differently this time: `HTTP 403:
Gist writes are not permitted through this proxy.` — a deliberate
proxy-level policy block on the Gist API specifically, not a missing-tool or
auth problem. `GIST=LOCAL`. Published as a local artifact
(`/tmp/dream-gist-2027-01-02.md`, committed into the PR as
`docs/dream-cycle/2027-01-02-evaluation-adapters-report.md`) — same fallback
shape as the prior two nights, different root cause, not fabricated.

## Witness

`dream-machine witness stamp` hashes this exact file's raw bytes, so the
stamp cannot be written inside the file it stamps. The committed copy at
`docs/dream-cycle/2027-01-02-evaluation-adapters-report.md` is the frozen,
hashed artifact; this section is filled in immediately before that file is
committed, over content identical up to this point. Anyone can independently
reproduce it:

```bash
REPORT_HASH=$(sha256sum docs/dream-cycle/2027-01-02-evaluation-adapters-report.md | awk '{print $1}')
printf '%s%s' "$REPORT_HASH" "$SESSION_COMMIT" | sha256sum | awk '{print $1}'
# must equal the WITNESS value published in the PR body and LEDGER.md
```

`SESSION_COMMIT = 2fba2550182d81b36423447221823e98e227482a` (repo HEAD at the
start of tonight's session, before this candidate's changes). REPORT_HASH and
WITNESS are published in the PR body and the `LEDGER.md` row, both pointing
back at this file by path and session commit.

## Recommendation

Human review of the draft PR. Concrete next steps, not done tonight:

1. **Add a `--from-gh` mode (or equivalent) to `ledger signals`** that
   shells out to `gh pr view --json merged` for the PR numbers in the
   window, so the nightly routine's STEP 1 fate recheck and STEP 1.1 signal
   computation are wired together automatically instead of requiring a
   human/agent to remember to pass `--merged` by hand. Deliberately not
   built tonight — it needs real `io.exec`/network mocking and is a larger,
   riskier diff than "expose the existing tested option," and tonight's own
   (corrected) zero-merge signal still biases toward the smaller candidate.
2. **Pin or guard the `darwin` evaluator entrypoint** and reconsider
   `--sandbox real` as the configured mode, given the tool's own
   documentation says it cannot converge for this repo's kind of change.
   Not built tonight — a `dream.config.json` content change is gate/safety
   infrastructure, a distinct, human-reviewable decision (this is the third
   night this exact recommendation-shape has been raised; two nights ago it
   was "unpinned," tonight it is "unpinned AND documented-non-convergent").
3. **Fix `LEDGER.md` rows 2-6's schema errors** (portfolio-wide rows that
   reference issues/PRs/repos absent from this repo). Third consecutive
   night flagging this — per this repo's own learning-signal rule, a
   finding repeated ≥3 nights should rotate into a future night's DEEP
   dive explicitly, rather than being fixed as a side effect of an
   unrelated candidate.
4. Retire `docs/dream-cycle/2026-09-08-security-adversarial-report.md`
   Recommendation #1's premise in spirit (not in text — historical reports
   are not rewritten): that report's stated rationale relied on a signal
   now shown to have been structurally incapable of reading anything but
   `true` at the time.
5. **Fix `prNumber()`'s first-match-only regex** in
   `packages/ledger/src/index.ts` (found by tonight's independent critic —
   see Reward-Hack Check). Low risk on its own, but bundling it with
   tonight's candidate would have mixed "expose an existing option" with
   "change what the library matches," so it is logged as its own
   separately-reviewable follow-up rather than built tonight.
