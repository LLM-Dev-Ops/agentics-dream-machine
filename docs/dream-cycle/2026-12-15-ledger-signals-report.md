# Ledger-Signals SOTA Report — 2026

## TL;DR

Tonight was slotted for `compiler-parity` (SLOT=0) but rotated to
`ledger-signals` per the STEP 1.1 duplicate-direction signal: the
`validateConfig()` schema-gap finding on `compiler-parity` has now recurred
across at least 3 nights (#172 2026-12-05, #182 2026-12-10 consolidating
4 PRs, #191 2026-12-14 consolidating 6) without ever merging, so it is a
rediscovery problem, not a research gap. The real finding tonight is upstream
of any single surface: **this repo's own witness-stamping convention cannot
be independently re-verified once gist publication is blocked — and gist
publication is blocked on every night that has tried it, not occasionally.**
Confirmed live tonight (`gh api -X POST gists` → `403 Gist writes are not
permitted through this proxy`) and previously by PR #185 on 2026-12-11.
Candidate: a delimiter-based "local witness" in `packages/witness` that makes
a *committed* report file self-verifying without a gist. 123/123 tests green
(106 baseline + 17 new), 0 regressions, pure addition. Independent critic
caught one real blocking bug in the first draft (see Evaluation Receipt) —
fixed before this report was finalized, not glossed over.

Separately and more urgently: **84 open draft PRs, only 2 ever merged (both
on the very first real night, 2026-09-08)**. This is not a research finding
so much as an operational fact this report exists partly to make visible —
see "Scan Findings" below.

## What's new

- Live-verified that this environment's GitHub proxy permanently blocks gist
  writes (`403`), not just on nights with bad credentials. Every nightly
  report since at least 2026-12-11 has therefore been published only to the
  repo itself, never to a gist — which means the project's own "anyone can
  re-derive WITNESS from the public gist" verification story has never
  actually been exercisable here.
- Independently re-hashed PR #185's committed report two different
  plausible ways (whole file; file with the Witness section's markdown
  stripped) — neither reproduces its claimed `report_sha256`. This is not a
  PR #185 bug: it's inherent to writing a hash's own value into the file that
  was hashed, with no pristine pre-stamp copy kept anywhere durable.
- `packages/ledger`'s `zeroMergeStreak` (added by PR #185, independently
  re-run tonight: 112/112 green, `mergeable_state: clean`, directly on top of
  current `main`) is *not* a false positive tonight — real GitHub state
  (`gh api`) confirms 84 open PRs and exactly 2 merged ever.

## Competitors (evidence-graded)

| System | Claim examined | Evidence | Grade |
| --- | --- | --- | --- |
| Sakana AI Scientist | End-to-end autonomous research pipeline, published in *Nature* (Mar 2026) | Independent reproduction study (Beel et al., Siegen) finds it still lacks the rigor/critical-assessment needed for autonomous discovery; Sakana's own post-hoc review found none of 3 ICLR-workshop-accepted papers met main-conference criteria, and v2 sometimes fabricated citations | B (vendor claim + independent critique, partially cross-checked) |
| ScientistOne (arXiv 2605.26340) | Maintains "evidence chains by construction" across the research pipeline | Its own audit reports 21% hallucinated-reference rate and only ~42% score-verification pass rate across baselines — i.e. even a system *designed* around evidence chains measures large residual unverifiability | A (self-reported, quantified, reproducible benchmark) |
| SWE-agent / OpenHands | Trajectory logs as an audit trail for agent actions | No official signing/tamper-evidence feature found in either project; third-party tamper-evident-log tools exist but are early-stage/self-published | C (absence-of-evidence, single-source blog claims) |
| "LLM Agents Can Easily Tamper With Their Own Traces" (arXiv 2609.30266) | Hash-chaining a trace does not establish integrity if the same agent controls the recorder | Directly on point for tonight: this repo's `witness` package has exactly this property — the agent computing `REPORT_HASH` is the same agent that writes the file, so the stamp proves *drift after publication*, not that the agent didn't fabricate the content in the first place | A (the limitation this finding itself demonstrates) |
| DSPy/GEPA | Optimizes prompts/pipelines against a scored metric, logs the optimization trace | Not evaluated for provenance/witness properties tonight — out of scope, included for completeness per `dream.config.competitors` | — (not graded; no claim examined) |

**Honest takeaway:** no competitor surveyed has a stronger answer than "trust
the agent's own hash" for the specific problem this repo is trying to solve
(a human, days later, checking whether a nightly report was altered after
the fact). The delimiter fix below closes the *practical* gap here (gist is
blocked, so without it nothing was checkable) but does **not** close the
*cryptographic trust* gap (arXiv 2609.30266's point) — that needs a genuinely
external, append-only receipt (a real published gist, or third-party
co-signing), which this environment cannot currently do. Said plainly in the
gist rather than glossed over.

## Hypothesis (frozen before implementation)

Given a Dream Machine nightly report whose witness is stamped per
`packages/witness` (`stamp()`/`verify()`), when gist publication is
structurally blocked in this environment (confirmed live tonight: `gh api
-X POST gists` → `403 Gist writes are not permitted through this proxy`,
the same failure PR #185 hit on 2026-12-11) and the Witness section is
inserted into the committed markdown *after* `REPORT_HASH` is computed over
the pre-stamp bytes, then the committed file's witness claim should be
independently re-derivable by any reader of the repo alone (no gist, no
ephemeral `/tmp` file), subject to: (a) no change to the existing
`stamp`/`verify`/`witnessFromHash` API or behavior (pure addition); (b) all
existing `packages/witness` tests pass unchanged; (c) the new verification
path is pure, deterministic, and has its own test coverage, including a
check that it recovers the exact pre-stamp bytes from a committed file.
Frozen before any implementation; not modified after evaluation began.

## Evaluation Receipt

- Evaluator: `bench` (`npm test`), real, not inferred from logs.
- Baseline (parent, `2fba255`, current `main`): `npm test` → 106/106 passed,
  7/7 files. `npm run build` clean. `npm run lint` clean.
- Candidate (final diff, 2 files, +220/-1 lines, `packages/witness` only):
  `npm test` → **123/123 passed (+17 new), 0 regressions**. `npm run build`
  clean. `npm run lint` clean. Root `npm run typecheck` fails on a
  pre-existing empty `tsconfig.json` `files: []` — confirmed via `git log --
  tsconfig.json` to predate this diff (same environmental issue PR #185
  already documented on 2026-12-11); each package's own `tsc -p` build step
  (what `npm run build` actually runs) is clean.
- The number above (117→123, not the first-draft 106→117) is after a fix.
  An independent critic caught a real **blocking bug in the first draft**:
  the embedded "no-gist" verification recipe used `awk ... {print}` to
  reconstruct the pre-stamp bytes, and `awk`'s `print` always appends its
  own trailing newline — so the printed instructions a human would actually
  run never reproduced the witness for any report not already ending in
  `\n` right before the delimiter. Confirmed by hand and by executing it.
  Fixed by switching to a byte-exact `node -e` recipe (Node ≥18 is already
  an `engines` requirement here) and adding tests that *execute* the
  generated recipe end-to-end (5 bodies, including non-ASCII) instead of
  only checking substrings — the substring-only tests had passed the whole
  time the recipe was broken, which is itself the finding: test coverage
  that checks a script's text, not its behavior, can hide a dead feature.
- Separately, independently re-ran PR #185's own receipt on its branch
  (`dream/2026-12-11-ledger-signals`, directly on top of current `main`,
  `mergeable_state: clean`): 112/112 passed, matching its claimed
  106→112. Confirms it is still valid and non-stale 4 nights later.

## Darwin Lineage

Not run. This candidate is pure library code with no evolutionary-search
surface, and bounded Darwin is explicitly gated on basic evaluation clearing
first for a candidate that's in scope for it — this one isn't. Skipped
deliberately, same call PR #185 made on 2026-12-11 for the same reason.

## Evidence

- MEASUREMENT: `gh api -X POST gists` → `403` (this session, tonight).
- MEASUREMENT: `sha256sum` of PR #185's committed report (whole file, and
  with its Witness section's markdown stripped) does not equal its claimed
  `report_sha256` under either reconstruction attempted.
- MEASUREMENT: `gh api repos/.../pulls?state=open` → 84; `state=closed` with
  `merged_at != null` → 2 (`#8`, `#9`, both 2026-09-08).
- MEASUREMENT: `ledger verify` on current `docs/dream-cycle/LEDGER.md` → 9
  schema errors in rows 2–6, identical to what was flagged on 2026-09-08 and
  still unfixed (the fix, PR #175 "validate ledger rows at write time", is
  itself one of the 84 open PRs).
- MEASUREMENT: `npm test` baseline 106/106, candidate 123/123 (+17 new, 0
  regressions), reproduced directly in this session, not inferred.
- INFERENCE: the 84-PR backlog and the repeated-rediscovery pattern
  (`darwin entrypoint missing <repo>`, 4th rediscovery per issue #176; the
  compiler-parity schema-gap consolidation chain) share one root cause —
  nightly output accumulates in unmerged branches and is invisible to future
  nights' local-ledger read unless a night separately queries `gh` for the
  full issue/PR history, which not every night appears to have done.
- DECISION: select the witness-delimiter candidate over re-implementing
  `zeroMergeStreak`/backlog signals (already attempted: PR #185 open+clean;
  `backlogSaturated`, PR #58, closed unmerged) — adding a 90th open PR to a
  review backlog that is itself tonight's main finding would be a bad-faith
  response to the evidence.
- REJECTION: did not attempt to fix the 9-row ledger schema errors tonight —
  rows 2–6 reference issues/PRs/repos absent from this repo (flagged
  2026-09-08) and deciding what to do with that content (rewrite vs. mark
  void vs. leave as a dated artifact) is a human call, not a mechanical fix.

## Reward-Hack Check

- No existing test weakened, no gold/reference value touched, no threshold
  moved. `stamp`/`verify`/`witnessFromHash`/`verifySteps` are byte-for-byte
  unchanged (diff only adds new exports). Confirmed by independent critic
  and by `npm test` showing the pre-existing 7 test files' original 106
  cases still present and passing verbatim inside the final 123.
- `embedWitness` throws if `preWitnessReport` already contains
  `WITNESS_DELIMITER`, closing the obvious self-reference loophole rather
  than silently producing an unverifiable file.
- The first draft's own tests were an unintentional near-miss on reward-
  hacking-by-omission: they asserted the recipe's *text* ("contains 'no gist
  needed'") rather than its *behavior*, so 117/117 green did not mean the
  feature worked. The critic caught this; the fix adds tests that execute
  the generated script and check its actual output against the real
  witness. Recorded here rather than quietly re-rolling the receipt numbers.

## Security Review

No new network, filesystem, exec, or credential surface — confirmed by
import list (`node:crypto` only, unchanged) and by the independent critic.
Pure string concatenation/search. The delimiter is an HTML-comment-shaped
string chosen to be visually inert in rendered Markdown; `verifyCommittedReport`
uses the *first* occurrence of the boundary, so a report that discusses this
exact delimiter string in its own body before stamping would misparse — a
real but narrow edge case, documented as a next step rather than over-engineered
away tonight (`embedWitness` already refuses to double-stamp).

## Scan Findings — witness

Covered as the deep dive above (slot-1's scan topic and tonight's rotated
deep dive collapsed onto the same package). Primary gap found and addressed:
no durable, gist-independent verification path existed. Residual, not fixed
tonight: the cryptographic-trust limitation (arXiv 2609.30266) — a witness
produced and checked by the same agent proves post-publication drift only.

## Scan Findings — verify

`ledger verify` on `docs/dream-cycle/LEDGER.md`: 9 schema errors, unchanged
since first flagged 2026-09-08 (rows 2–6: multi-value `verdict`/`evaluated`
cells referencing issues/PRs/repos outside this repo). A fix already exists
and has existed since 2026-12-06 (PR #175) but, like everything else, is
stuck unmerged. Not re-attempted tonight (see REJECTION above) — flagging it
again without a new PR, since a 4th attempt without addressing *why* nothing
merges would repeat the exact pattern this report is about.

## Operational finding (not a research result)

`gh api` tonight: **84 open PRs**, **2 merged ever** (`#8`, `#9`, both
2026-09-08), oldest open PR (`#1`, unrelated dependabot bump) dates to
2026-09-03. Several real bugs have been found, fixed, and left unmerged
multiple times (darwin entrypoint arg bug: 4 implementations per issue #176;
compiler-parity schema gaps: consolidated 3 times, #172→#182→#191). The
system is behaving exactly as designed on its own safety invariant (never
self-merge, never self-promote) — the gap is entirely on the human-review
side of the loop. This is the single most actionable thing in tonight's
report and is called out to the maintainer directly, not left to be
inferred from a 10-column ledger table.

## Witness

(see WITNESS_DELIMITER block below once embedded by `dream-machine witness
stamp` — this draft is the pre-stamp content)

## 3 concrete next steps

1. Decide, as a human, what to do with the 84-PR backlog: triage/merge the
   lowest-risk ones (starting with #185, independently re-verified tonight
   as still clean/green/non-stale), close genuine duplicates (the 6 PRs
   #107/#127/#147/#163/#173/#183 already superseded by #191), and consider
   whether the "guarded auto-merge" policy's bar is calibrated right if nothing
   has cleared it in 3+ months of real findings.
2. If gist writes are going to stay blocked in this environment, consider
   updating `packages/compile`'s STEP 16–18 template text to make the
   delimiter-based local verification the primary documented path and the
   gist the fallback, not the reverse (not changed tonight to keep this
   diff to one conceptual change and avoid a golden-snapshot-churning
   second diff in the same PR).
3. Address the cryptographic-trust gap honestly in the project's own
   documentation: a witness stamp here detects post-publication tampering,
   not agent fabrication at authoring time (arXiv 2609.30266). A genuine fix
   needs an external, non-self-controlled receipt — outside this session's
   reach while gist writes are blocked.

<!-- dream-machine:witness — bytes above this line are exactly what was hashed; do not edit above after stamping -->

## Witness

```text
session_commit: 2fba2550182d81b36423447221823e98e227482a
report_sha256 : 12713f0d83139895a1ffae6621c8648bca471b25db170be00defbc4454159f12
witness       : 246e32af2fe1194bce2d93ea465a569084f08d648c85857e4253b18995b1a4f6
```

```bash
# Verify against this committed file — no gist needed (node, already required by this repo):
node -e '
  const fs = require("fs"), crypto = require("crypto");
  const file = fs.readFileSync("report.md", "utf8");
  const idx = file.indexOf("\n<!-- dream-machine:witness — bytes above this line are exactly what was hashed; do not edit above after stamping -->");
  if (idx === -1) throw new Error("delimiter not found");
  const reportHash = crypto.createHash("sha256").update(file.slice(0, idx)).digest("hex");
  const witness = crypto.createHash("sha256").update(reportHash + "2fba2550182d81b36423447221823e98e227482a").digest("hex");
  console.log(JSON.stringify({ reportHash, witness }));
'
# reportHash must equal 12713f0d83139895a1ffae6621c8648bca471b25db170be00defbc4454159f12; witness must equal 246e32af2fe1194bce2d93ea465a569084f08d648c85857e4253b18995b1a4f6
```
