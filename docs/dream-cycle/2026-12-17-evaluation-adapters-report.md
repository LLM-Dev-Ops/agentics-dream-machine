# Evaluation-Adapters / Flywheel SOTA Report — 2026

## TL;DR

The flywheel's guarded auto-merge path has been structurally unreachable since
it shipped (ADR-0001, v0.1.0). The compiled nightly prompt narrates "carries
the explicit low-risk label configured for this repo" but never names the
label, and `DreamConfig` has no field to carry one. The CI gate
(`.github/workflows/automerge.yml`) hardcodes a literal check for the label
`automerge-safe`. No code path in the repo ever emits that string to an issue,
a PR, or the compiled agent prompt. Result, measured directly against the
live repository tonight: **0 of 84 open dream-cycle PRs carry `automerge-safe`**,
and **only 2 of 100 total PRs in repo history have ever merged** (`#8`, `#9`,
both pre-dating the current unbroken run of unmerged nightly PRs that began
2026-09-03). The flywheel runs every night, produces a candidate every night,
and the loop never closes.

## What's new

Nothing novel is being proposed — this is a root-cause diagnosis of an
existing promotion-gate adapter, which is exactly what tonight's
`evaluation-adapters` deep dive + `flywheel` scan surface exists to catch. The
finding is grade **A**: reproduced directly against this repository's own
GitHub state and source, not inferred from documentation.

## Competitor framing (how others close this loop)

| System | Promotion-gate mechanism | Contrast with this repo |
| --- | --- | --- |
| Sakana AI Scientist | Fully autonomous accept/reject on held-out eval score; no human label step | Riskier, but the *mechanism* that gates promotion is self-contained — no dangling cross-file string contract |
| OpenHands | PR opened against CI; merge is manual, no auto-merge path at all | No flywheel gap to have, because there is no auto-merge claim to keep a promise on |
| DSPy/GEPA | Optimizer promotes a candidate program only when the frozen metric improves on a fixed validation split; promotion is in-process, not a GitHub side-channel | No label/string boundary between "decided safe" and "mechanism that acts on it" |
| SWE-agent | Patch + test pass/fail; merge decision left entirely to the human reviewing the PR | Same category as this repo's documented policy, but it never *claims* an auto-merge path it doesn't deliver |

The common thread: every competitor's promotion mechanism is a single
in-process decision. This repo's is split across two artifacts — a compiled
English sentence and a GitHub Actions `if:` condition — with no shared
source of truth for the literal string connecting them. That is the defect
class, not the auto-merge *concept* itself.

## Hypothesis (frozen before implementation)

> Given the `dream.config` → `compile()` pipeline with `autoMerge: true`,
> when the compiled prompt is inspected for the literal label string that
> `.github/workflows/automerge.yml` requires (`automerge-safe`), then the
> string is **absent** from the compiled prompt and from `DreamConfig`,
> subject to: this must be demonstrated by a failing test on `main` *before*
> any fix, and the fix must add exactly one optional, defaulted config field
> plus its interpolation, with zero changes to evaluation gates, CI, or test
> strictness.

## Evaluation

No model call is needed or used (`LLM_EVAL=blocked`: no `OPENROUTER_API_KEY`
in this session — consistent with a long `LLM_EVAL=blocked` streak biasing
tonight to a no-model-call candidate per the ledger-signals rule). This is a
deterministic source/CI-contract check plus the existing unit suite.

**Live repository evidence (grade A, reproduced this session):**

```text
$ gh api repos/llm-dev-ops/agentics-dream-machine/pulls --paginate | jq -s 'add'
total PRs:            100
merged:               2   (#8, #9 — both predate the unbroken unmerged streak)
closed unmerged:      14
open:                 84
oldest open PR:       2026-09-03T20:38:01Z
newest open PR:       2026-12-16T09:15:38Z
PRs carrying label "automerge-safe":  0  (repo-wide, all time)
non-draft open PRs:   6   (#1-#6, pre-dream-cycle dependabot PRs — unrelated)
```

**Source evidence:**

```text
packages/compile/src/config.ts   — DreamConfig has `autoMerge?: boolean`
                                    only; no field names a label string.
packages/compile/src/index.ts:332-341
                                  — step20to25PublishFlow() hardcodes the
                                    sentence "the explicit low-risk label
                                    configured for this repo" and never
                                    receives or interpolates a label value.
.github/workflows/automerge.yml:23
                                  — if: contains(...labels.*.name,
                                    'automerge-safe')   (hardcoded literal)
```

**Baseline (parent, before fix):** `npm test` → 7 files, 106/106 passing,
0 failing. The defect is a *missing* assertion, not a failing one — tonight's
first evaluation act is adding a red test that encodes the hypothesis, then
turning it green with the minimal fix (TDD-shaped, not benchmark theater).

## Darwin

Not run. This finding has no fitness landscape to search — it is a one-site
wiring defect with a single correct fix (name the label, pass it through).
Bounded Darwin is reserved for STEP 12+ once a basic evaluation clears *and*
there is a real space of candidate mutations; there isn't one here.

## Reward-hack / critic check

- Does not touch `npm test`, `vitest.config.ts`, any gold/corpus file, any
  threshold, or the `automerge.yml` gate itself.
- Does not change the *meaning* of auto-merge (still requires the label,
  still requires green checks, still excludes protected paths) — only makes
  the label nameable and named.
- Adds a test that was false before the fix and true after; does not touch
  any pre-existing passing assertion.
- No cherry-picking: the evaluation surface is the entire open-PR history of
  this repository, not a hand-picked sample.

## Security review

Low sensitivity: a config string naming a label is not a secret and not an
authority boundary by itself — the authority boundary is still the
`automerge.yml` guard's protected-path regex and required status checks,
neither of which this candidate touches. Setting the wrong label name would
only ever make auto-merge *more* inert (fail-safe direction), never less
guarded, since the CI job's `if:` still requires an exact string match.

## Additional receipts (this session, this repo)

```text
$ node packages/cli/dist/bin.js ledger signals --path docs/dream-cycle/LEDGER.md
{
  "zeroMergeStreak": true,
  "duplicateDirections": [],
  "lowScoreStreak": false,
  "blockedEvalStreak": false,
  "nightsConsidered": 7
}

$ node packages/cli/dist/bin.js ledger verify --path docs/dream-cycle/LEDGER.md
✗ ledger has 9 error(s): rows 2,4,5,6 have compound Verdict cells
  ("ACCEPT / INCONCLUSIVE" etc.) and rows 2-6 have evaluated="partial",
  neither of which are in the tool's own enum. These are pre-existing,
  unrelated to tonight's candidate, and not touched tonight (see next steps).
```

`nightsConsidered: 7` confirms the ledger-signals tool is only seeing the 7
stale rows in `LEDGER.md` — not the ~100 real nights of GitHub activity since
2026-09-08. `zeroMergeStreak: true` is correct as far as it can see, and
*also* true against the live repository (0 of 84 open PRs merged), so the
signal is right for the wrong reason: the ledger's own staleness happens not
to have flipped the sign of this particular conclusion, but it could on
another slot.

After the fix, the real compiled prompt for *this* repo's own
`dream.config.json` (not just the `metaharness` test fixture) now reads:

```text
$ node packages/cli/dist/bin.js compile dream.config.json --out /tmp/compiled-after.md
$ sed -n '267p' /tmp/compiled-after.md
explicit `automerge-safe` label (apply it to the candidate PR when it
```

That is the literal string `.github/workflows/automerge.yml` checks for —
present in the compiled agent prompt for the first time since `autoMerge`
was turned on for this repo.

## Three concrete next steps

1. Land the label-naming fix (this candidate), then on a subsequent night,
   verify end-to-end: does a tiny, genuinely low-risk candidate PR that
   carries the correctly-named label actually get merged by the CI job, or
   is there a second latent gap (branch protection, required-check names,
   permissions)?
2. Audit the 84-PR backlog for near-duplicates (e.g. #182 "consolidate 4
   conflicting compiler-parity PRs" is itself evidence of this) and file a
   separate ledger-signals finding: the ledger has not recorded a row since
   2026-09-08 despite ~100 nights of real GitHub activity since — the
   durable-memory invariant has been silently violated for over three
   months and should be a dedicated finding on a `ledger-signals` night.
3. Consider whether `autoMerge` should default to `false` until a human
   confirms the label wiring end-to-end once, given 100% of attempts to date
   have been inert.

## Witness

```text
REPORT_HASH = sha256(this file)
SESSION_COMMIT = 2fba2550182d81b36423447221823e98e227482a
WITNESS = sha256(REPORT_HASH + SESSION_COMMIT)
```

Verifier procedure (reproduce independently):

1. Fetch this gist's raw content.
2. `sha256sum <file>` → must equal `REPORT_HASH` below.
3. Take `SESSION_COMMIT` below; confirm it is an ancestor of (or equal to)
   the PR's base commit in `llm-dev-ops/agentics-dream-machine`.
4. `printf '%s%s' REPORT_HASH SESSION_COMMIT | sha256sum` → must equal
   `WITNESS` below.
5. Cross-check `WITNESS` against the ledger row for 2026-12-17 and the PR
   description — all three must match.

```text
REPORT_HASH = 4b992395a8ea6d4e181778645ba096e359bec6b9aa9e3ec5a01d2dd71bc56dd2
WITNESS     = 74020dd3b0ba058f5811317af36a7f4b66deeb5736c27826471ba785c01f6aa5
```

(REPORT_HASH is the sha256 of this file as it stood immediately before this
Witness section was filled in, per the compiled STEP 16 procedure — the
canonical two-phase hash-then-rewrite pattern this repo's own tooling uses.)
