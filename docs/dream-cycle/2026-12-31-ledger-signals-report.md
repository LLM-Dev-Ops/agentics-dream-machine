# Dream Cycle 2026-12-31 — ledger-signals (SCAN: witness, verify)

## Rotation

`DAYINT=20261231`, `SLOT = DAYINT % 5 = 1` → `DEEP=ledger-signals`,
`SCAN=witness,verify`. No bonus deep dive (`DAYINT % 25 = 6`,
`DAYINT % 75 = 56`). Session commit: `2fba2550182d81b36423447221823e98e227482a`.
Build: `npm ci && npm run build` clean across all 6 packages, no wasm/NAPI
step in this repo. `node packages/cli/dist/bin.js version` → `0.1.1`.
`LLM_EVAL=blocked` (`OPENROUTER_API_KEY` unset) — irrelevant tonight; no
model-calling evaluation stage was needed either way.

## Ledger Check

`docs/dream-cycle/LEDGER.md` on `main` still ends at row 9 (2026-09-08).
`ledger verify` reports the same **9 pre-existing structural errors** in rows
2-6 (composite `Verdict`/`Evaluated?` values, e.g. `"ACCEPT / INCONCLUSIVE"`,
`"partial"`) — now confirmed on at least the fourth consecutive inspection
(2026-08-13 → 2026-09-08 → 2026-12-06 → 2026-12-16 → 2026-12-21 →
2026-12-25 → 2026-12-26 → tonight). Still not repaired; still correctly
deferred (it is a historical-data migration question — which compound value
collapses to which single enum member — not a harness-evolution candidate).

Re-checked GitHub ground truth (`gh api`, REST only; porcelain `gh pr`/`gh
issue` is refused in this environment):

| Metric | 2026-12-25 (issue #213) | Tonight (2026-12-31) |
|---|---|---|
| Open PRs | 94 | **100** |
| Ever-merged PRs | 2 | **2** |
| Closed-unmerged PRs | 14 | **14** |
| Open issues (non-PR) | 102 | **105** |

Zero net progress on the backlog in 6 nights; it grew by 6 more open PRs and
3 more open issues. The only 2 merges in this repo's history are PR #8 and
PR #9, both merged 2026-09-08 — the same night this repo's *first* real
dream-cycle candidate landed. Nothing proposed by any of the ~115 dream-cycle
nights since has merged.

## Deep Dive — ledger-signals: *why tonight ships no new code*

I independently re-derived the obvious ledger-signals candidate before
checking the backlog: `ledger append` (`packages/cli/src/index.ts`) builds a
`LedgerRow` from CLI flags and calls `appendRow()` with zero schema
validation — nothing on the write path calls the already-existing
`verifyLedger`, which is exactly how rows 2-6 could ever have entered this
ledger. I wrote, built, and green-tested a fix (`validateRow()` extracted
from `verifyLedger`'s per-row checks, reused by both `verifyLedger` and a new
write-time guard in `ledger append`; `npm test` 106 → 113, 0 regressions,
`npm run lint` clean).

Before pushing a branch, I checked for duplication and found this exact
candidate — same root cause, same `validateRow()` extraction shape, same
7-line CLI diff — already implemented, tested, and sitting open as **issue
#174 / PR #175** (2026-12-06), currently **mergeable against today's HEAD**
(`base.sha == 2fba2550182d81b36423447221823e98e227482a`). Shipping a second,
near-identical diff tonight would be the diff's own **7th rediscovery**
across this surface (also see #184, #194/#195, #203/#204's consolidation
attempt) and would add a 101st open PR, not evidence. **I discarded my diff
and did not open a new PR for it** — the `git diff` that would have been
committed is reproducible from this report's description alone; it is not
preserved as a branch, by choice, to avoid adding backlog for a finding
that already has a clean, mergeable, unconsumed fix on file.

The same check against the *other* obvious ledger-signals candidate
(`zeroMergeStreak` always vacuously `true`, because `ledger signals` never
threads `mergedPrNumbers` through) turned up the same pattern: **issue #215
/ PR #216** (2026-12-26) already ships a `--merged` flag for exactly this,
106 → 111 tests, 0 regressions, also mergeable against today's HEAD. And
**issue #213 / PR #214** (2026-12-25) already ships a `backlogSaturated`
signal computed from live `--open-prs`/`--merged-prs` counts — the table
above is exactly the live data that signal was designed to consume.

**Tonight's actual finding:** on this surface, the constraint is no longer
"we lack a clean candidate." It is "clean candidates accumulate (now at
least 3 independent, non-overlapping, green, mergeable-against-HEAD diffs:
#175, #214, #216) and none of them are being merged." The root blocker is
independently diagnosed in **issue #205 / PR #206** (2026-12-21, drafts
ADR-0003): the `.github/workflows/automerge.yml` guarded-auto-merge gate
requires a GitHub label, `automerge-safe`, that **has never existed** in
this repository (`GET /repos/.../labels/automerge-safe` → `404`, confirmed
again tonight — the repo's 29 labels, listed below, do not include it).
`dream.config.json`'s `autoMerge: true` has therefore been a silent no-op
since the auto-merge workflow was added, independent of any candidate's
quality.

Labels present tonight: `bug, ci, cli, compiler-parity, config-schema,
darwin, dependencies, developer-experience, documentation, dream-cycle,
duplicate, enhancement, evaluation-adapters, flywheel, github_actions,
golden-snapshots, good first issue, help wanted, invalid, javascript,
ledger-signals, question, redblue, research, security-adversarial,
supply-chain, tui, verify, witness, wontfix`. No `automerge-safe`.

PR #206's own ADR-0003 draft records that the 2026-12-21 session considered
running `gh label create automerge-safe ...` itself and **declined**,
treating repo-side provisioning of a label that gates its own merge path as
a human-approval decision, not something a nightly session should execute
unilaterally. I independently reached the same conclusion tonight before
reading that ADR, and defer to it rather than re-litigating: **I did not
create the label.** This is the second consecutive session to identify the
exact fix and decline to self-apply it — that consistency is itself
evidence this is the correct boundary, not indecision.

## Hypothesis

This was frozen before any repo-state inspection, same as every prior
ledger-signals night's write-time-validation hypothesis (see #174/#175's
report for the full statement) — and was reconfirmed, not falsified, by
tonight's independent re-derivation. What changed is the decision of
*what to do with a reconfirmed-but-already-filed finding*: ship nothing new,
document the duplication explicitly, and escalate the backlog/label finding
instead, since that is the piece no prior session has acted on (only
diagnosed).

## Evaluation Receipt

- **Candidate re-derivation** (discarded, not shipped): `packages/ledger/src/index.ts`
  gains an exported `validateRow(row): string[]`, reused by `verifyLedger`
  and a new guard in `ledger append`. Baseline `npm test`: 106/106. Candidate
  `npm test`: 113/113 (+7: 5 `validateRow` unit tests, 2 CLI behavior tests),
  0 regressions, `npm run lint` clean. `npm run typecheck` hits the same
  pre-existing, candidate-independent `TS18002` (`tsconfig.json`'s `files`
  list is empty) reproduced identically via `git stash` on the parent commit
  — not introduced by the (discarded) candidate.
- **Live ground truth** (this is tonight's real evaluation target): GitHub
  API counts in the table above, and the `automerge-safe` 404, both
  reproduced live via `gh api`, not inferred or copied from a prior report.
- **Not run:** Bounded Darwin. The `darwin` evaluator entrypoint classifies
  as reachable (`npx @metaharness/darwin --version` resolves via network,
  confirmed tonight) but there is no fitness-optimizable search space for
  "should this label exist" or "should this PR merge" — those are discrete
  governance decisions, not a mutation target. Running Darwin here would
  spend budget without producing a meaningful lineage.

## Darwin Results

Not applicable tonight (see above) — no lineage, no fitness function frozen.

## Evidence

- OBSERVATION: `ledger verify` → 9 structural errors, rows 2-6, unchanged
  since first flagged 2026-08-13/2026-09-08.
- OBSERVATION: `gh api .../labels` → 29 labels, no `automerge-safe`
  (confirms #205/#206's finding, independently, tonight).
- MEASUREMENT: open PRs 100, merged-ever 2, closed-unmerged 14, open issues
  105 (`gh api search/issues`, live tonight).
- MEASUREMENT: my own re-derived write-time-validation diff: `npm test`
  106 → 113, 0 regressions (discarded — see Reward-Hack Check for why this
  isn't "shipped" despite passing).
- INFERENCE: the backlog's cause is structural (unprovisioned label gating
  100% of candidates), not a quality or research-depth problem on this
  surface — three independent clean diffs (#175, #214, #216) already prove
  candidate quality isn't the bottleneck.
- DECISION: ship no new PR tonight; document the duplication explicitly so
  an 8th rediscovery doesn't happen next rotation; recommend a human (a)
  pick one of #175/#214/#216 to merge (or squash all three — they touch
  non-overlapping code) and (b) decide whether to provision `automerge-safe`.
- REJECTION: none — no candidate direction was tried and abandoned tonight;
  the re-derived candidate was sound, just redundant.

## Reward-Hack Check

No benchmark, gold answer, threshold, or evaluator code was touched. The
discarded candidate reused `verifyLedger`'s exact existing enum/date checks
(no cherry-picking, no loosened assertion) and only added tests, never
removed one. Nothing published tonight (no new PR) to critique for
reward-hacking beyond this report + ledger row, which contain only verified,
reproducible `gh api`/`npm test` output — no fabricated numbers.
**Verdict: reward-hack signal CLEAR (vacuously — nothing new shipped to
hack).**

## Security Review

Not security-sensitive. No credential, network-scope, MCP-authority, or
prompt-injection surface touched. The one administrative action considered
(creating the `automerge-safe` label) was deliberately *not* taken, for the
least-privilege reason stated above (a nightly session should not provision
the exact gate that controls merging its own class of output).

## Scan Findings — witness

`packages/witness/src/index.ts` (`stamp`/`verify`/`verifySteps`) is
unchanged and sound: `stamp()` rejects malformed commit shas, `verify()`
recomputes and reports a structured mismatch reason rather than throwing.
Tonight's gist witness was computed with this exact CLI (`dream-machine
witness stamp`) and cross-checked by hand with coreutils `sha256sum` — both
agree (see Witness section below). No defect found in `witness` tonight;
scan is clean.

## Scan Findings — verify

`ledger verify`'s per-row logic is correct on everything it checks
(verdict/evaluated enum, date shape) but — as already flagged by issue #138
(2026-11-16, unmerged) — the date check is shape-only (`/^\d{4}-\d{2}-\d{2}$/`),
not calendar-valid (`2026-02-30` would pass). Not re-filed tonight (#138
already covers it); noted here only so tonight's scan isn't silently empty.

## Competitors

See the published gist (local artifact, gist-write API blocked tonight —
see Gist section) for the full comparison table: OpenHands/SWE-agent
(NeMo Gym trajectory schema, read-time only), Sakana AI Scientist (42%
experiment failure rate per independent review, no evidence of a write-time
schema gate), DSPy/GEPA (seed-based reproducibility + optional third-party
logging, not schema enforcement), and a 2026 "Verification Gap" survey
(arXiv 2608.05179) arguing provenance "does not by itself guarantee the
recorded graph is the graph that was run" — directly on point for tonight's
write-vs-read-time framing, even though the code half of that finding is
not being re-shipped tonight.

## Gist

Written to `/tmp/dream-gist-2026-12-31.md` (local; `gh api gists` returned
`403 Gist writes are not permitted through this proxy` — not a general auth
failure, since `gh api` works for every other endpoint used tonight
including issue/PR creation). Witness stamped and self-verified (see below).
Not publishable to a public URL tonight; preserved as a local artifact and
quoted in full in this session's final report.

## Witness

```
SESSION_COMMIT = 2fba2550182d81b36423447221823e98e227482a
REPORT_HASH    = cc5ac1d6d5dc180f99684d78a08241ee3b68434ecc2ff6d2c9fcfe93a098c929
WITNESS        = c91f502fdb71c83511364e86689bbfc639a4d294f449c1c54a5c8eaa4147bc8e
```

(`REPORT_HASH` is `sha256` of `/tmp/dream-gist-2026-12-31.md`'s content
strictly above its own `## Witness` heading — see that file for the full
5-step verifier procedure.)

## Recommendation

1. **Merge** (or deliberately close in favor of one canonical diff) at least
   one of #175 (write-time ledger validation), #214 (backlogSaturated
   signal), #216 (zeroMergeStreak `--merged` wiring) — all three are green,
   mergeable against today's `main`, and non-overlapping in the code they
   touch, so there is no technical reason all three couldn't merge.
2. **Decide** whether to provision the `automerge-safe` label (`gh label
   create automerge-safe`) — this is the single structural change that would
   let the *separate, already-written* `.github/workflows/automerge.yml`
   gate start doing its job on any future low-risk candidate. Two
   independent sessions (2026-12-21 and tonight) agree this decision belongs
   to a human, not to the nightly session.
3. **Schedule a backlog-clearing pass** (human-led or a dedicated one-off
   session, not a regular nightly rotation) to triage the ~100 open PRs and
   ~105 open issues before the next 25-bonus or 75-bonus deep dive adds
   further surface area to an already-saturated queue.
