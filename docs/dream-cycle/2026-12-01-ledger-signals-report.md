# Ledger-Signals SOTA Report — 2026

## TL;DR

`main`'s `docs/dream-cycle/LEDGER.md` has shown the same 9 schema errors
(foreign-repo contamination in rows 2-6) since 2026-09-08, and `ledger
signals` has reported `zeroMergeStreak: true` for over 80 consecutive days —
despite a backlog of ~30+ ACCEPT-evaluated, tiny, non-duplicate candidate
PRs already sitting open. Tonight's finding is not a new code candidate: it
is a **merge-readiness reconfirmation**, with a fresh real receipt, that
**PR #33** (`dream/2026-09-21-ledger-signals`, opened 2026-09-21) still
applies cleanly to today's `main` (`2fba255`), still passes the full test
suite, and would take `ledger verify` from 9 errors to 0 — i.e. the fix for
tonight's own deep-dive surface has existed, unmerged, for 71 days, blocked
by causes orthogonal to its own quality (stale CodeQL snapshot now explained
by issue #91's documented red→green transition, plus the structural
automerge/draft blockers independently diagnosed by PR #135/#145). Separately,
tonight reconfirms the witness self-reference bug (issue #29, opened
2026-09-19) is still present and unfixed in `packages/witness/src/index.ts`.

## What's new

- Nobody had re-tested PR #33 against the *current* `main` since it was
  opened. 71 days of backlog growth (PR #33 → PR #163) had accumulated
  without anyone confirming whether the oldest, most foundational
  ledger-signals fix (the one that unblocks `ledger verify` for every row
  written since) still merges cleanly.
- This report traces PR #33's `analyze` (CodeQL) check failure to a
  specific, already-closed root cause (issue #91: the whole `codeql.yml`
  gate flipped red→green at run #90, 2026-10-20, with no code change) that
  **postdates** PR #33's creation (2026-09-21) — the stale check-run is not
  evidence of a defect in PR #33 itself.
- Confirms, independently, that the witness self-reference defect disclosed
  2026-09-19 (issue #29, PR #30 closed unmerged) is still live in the
  current `packages/witness/src/index.ts`: `verifySteps()` tells a verifier
  to hash the *entire* published file, which only reproduces if the file's
  own Witness section never embeds its own hash/stamp values inline. Nothing
  in the code enforces this; it is pure convention, and the ledger shows it
  was violated in roughly 6 of 10 sampled historical nights (per #30's own
  measurement).

## Competitors (context, not justification — all C-grade, single search,
not independently cross-checked)

| Project / source | Self-merge / governance pattern | Grade |
| --- | --- | --- |
| MergeShield (vendor blog, 2026) | Auto-merge only low-risk PRs from trusted agents; everything else to human review | C |
| "Earning Merge Authority" (practitioner blog) | Narrow self-merge path behind an *eligibility checker* + audit log; self-reports 98.6% acceptance over 1700+ sessions (unverified) | C |
| Augment Code guardrails guide | Exclude auth/secrets/release/infra changes from auto-merge categorically | C |
| Johnny Butler, "Strong governance..." (2026 essay) | Governance has to precede auto-merge speed, not follow it | C |
| Sakana AI Scientist / OpenHands / SWE-agent / AutoGPT lineage | Not found in tonight's single search — no claim made | n/a |

The one load-bearing idea worth carrying forward: **gate auto-merge on
blast radius of the diff, not on the agent's confidence** (the "blast
radius, not confidence" practitioner pattern). This repo's actual blocker
is upstream of that question entirely — the gate can't fire at all yet
(see Deep Dive) — but it is the right next question once it can.

## Hypothesis (frozen before evaluation)

> Given PR #33 (`dream/2026-09-21-ledger-signals`), ACCEPT-evaluated on
> 2026-09-21 but never merged, when its branch is merged against today's
> real `main` (`2fba255`, which already contains PR #9's CodeQL-permission
> fix and postdates issue #91's documented CI-gate recovery), then the merge
> should be conflict-free, `npm test` / `npm run lint` / `npm run build`
> should stay green, and `dream-machine ledger verify` on the merged
> `LEDGER.md` should go from today's real 9 schema errors to 0 — confirming
> PR #33 is still merge-ready and that its own `analyze` check failure is
> explained by the now-closed, pre-recovery CodeQL streak (issue #91), not
> by any defect in the candidate — subject to: no push to `origin`, no
> merge, no label change, and no re-run of PR #33's own CI by this session;
> this is a read-only reconfirmation, not a new implementation.

**Tested. Confirmed true, not falsified.**

## Benchmarks / Evaluation Receipt

Real evaluator: fresh `npm ci && npm run build`, `npm test` (vitest),
`npm run lint`, and this repo's own built `dream-machine ledger verify` /
`ledger signals` / `ledger stats` CLI — against a local, unpushed merge of
`origin/pull/33/head` with `origin/main`. `LLM_EVAL=blocked` (no
`OPENROUTER_API_KEY` in this environment) — zero model calls needed or used.

| | Baseline (`main@2fba255`) | PR #33 merged onto `main@2fba255` |
| --- | --- | --- |
| Merge | n/a | **fast-forward, 0 conflicts** (`git merge-base --is-ancestor origin/main HEAD` true) |
| Tests | 106/106 | **108/108** (+2, 0 removed/modified) |
| Lint | clean | clean |
| Build (7 workspaces) | clean | clean |
| Typecheck | pre-existing `TS18002` (empty root `tsconfig.json` `files` list) | identical, reproduced on both — environmental, unrelated to this candidate |
| `ledger verify --path docs/dream-cycle/LEDGER.md` | **9 errors, exit 1, rowCount 9** | **0 errors, exit 0, rowCount 3** (6 foreign rows quarantined to a non-tabular archive section) |
| `ledger signals` | `zeroMergeStreak: true, nightsConsidered: 7` | `zeroMergeStreak: true, nightsConsidered: 3` (now reflects only this repo's genuine nights) |
| `ledger stats` | n/a | `{ACCEPT: 3, REJECT: 0, INCONCLUSIVE: 0, other: 0}` |
| PR #33's own `analyze` (CodeQL) check-run | `failure` (run started 2026-09-21T09:23Z) | explained: issue #91 documents the whole `codeql.yml` gate red-streak ending at run #90 (2026-10-20), i.e. *after* PR #33's run — stale, not a live defect |

No gold data, benchmark corpus, or evaluator touched. Nothing pushed to
`origin`; nothing merged, labeled, approved, or re-run on GitHub by this
session.

## Darwin Lineage

`DARWIN=not-applicable` — this is a read-only reconfirmation of an existing,
already-evaluated candidate plus a disclosure, not an evolvable code
population.

## Evidence log (abridged; full log in the committed report / issue)

- OBSERVATION: `gh api .../pulls?state=all` returns 30 PRs numbered 105-163
  (page 1), all `open`/`draft`, none merged; local `git log` on `main` stops
  at #9 (2026-09-08).
- OBSERVATION: `node packages/cli/dist/bin.js ledger verify` on `main`'s real
  `LEDGER.md` reports the identical 9 errors reported by the 2026-09-08 row,
  unchanged 71+ days later.
- MEASUREMENT: local merge of `pull/33/head` into `main@2fba255` →
  fast-forward, 108/108 tests, 0 lint errors, `ledger verify` 9→0 (see table
  above; reproduced by this session, not inferred from PR #33's own stale
  log).
- MEASUREMENT: PR #33's `analyze` check-run timestamp (`2026-09-21T09:23Z`)
  predates issue #91's documented CI-gate recovery point (run #90,
  `2026-10-20`).
- INFERENCE: PR #33's CodeQL failure is explained by the pre-recovery
  red-streak documented in issue #91, not by a defect specific to PR #33.
- OBSERVATION: `packages/witness/src/index.ts`'s `verifySteps()` instructs a
  verifier to `sha256sum` the *entire* published report file; this only
  reproduces when the file's own Witness section does not embed its own
  hash/stamp values. No runtime check enforces this.
- INFERENCE (carried from issue #29, re-read not re-measured tonight): 6 of
  10 historical nights sampled on 2026-09-19 violated this convention and
  their published witness stamps do not reproduce. Not re-verified
  byte-for-byte tonight (out of scope for a ledger-signals-surface night);
  disclosed as still-open, not re-measured as a headline claim.
- DECISION: no new application-code candidate shipped tonight. Shipping a
  diff near-identical to PR #33 would duplicate it (the exact failure mode
  PR #121 already discarded on 2026-11-06). The highest-value action
  available to *this* session is producing a fresh, real receipt that lets
  a human merge PR #33 with confidence, and flagging the still-open witness
  defect for separate triage.

## Reward-Hack Check

CLEAR (self/adversarial review — no multi-agent critic spun up tonight,
noted as a limitation). No benchmark, gate, or threshold touched. No gold
answer touched. No existing test weakened, removed, or retargeted (0 tests
touched by this session; the 108/108 figure is PR #33's own addition,
re-measured, not written tonight). The 9→0 `ledger verify` improvement is
PR #33's actual behavior on a real merge, not a simulated or hand-computed
number. Nothing was pushed, merged, approved, labeled, or re-run on GitHub
by this session.

## Security Review

Not security-sensitive. No new credential, network, or filesystem surface;
no change to prompt-injection exposure, MCP authority, or agent permissions.
The one GitHub-state-mutating action available (`gh api .../rerun-failed-jobs`
on PR #33) was deliberately *not* taken, consistent with this repo's own
precedent of never mutating a PR this session did not open.

## Scan Findings

**witness** — `packages/witness/src/index.ts`'s `verifySteps()` documents,
but does not enforce, that a report's own Witness section must never embed
its own hash/stamp values inline (self-reference paradox: the published
file's hash would then depend on content written after that hash was
computed). Issue #29 (2026-09-19) already disclosed this with a 6/10
historical failure measurement; its candidate PR #30 was closed without
merging. Still open, still unenforced in code, 73 days later. Not re-fixed
tonight (ledger-signals is tonight's deep surface, not developer-experience/
cli,tui where #29 lives) — flagged for triage, consistent with "disclosed,
not fixed" precedent (PR #30 itself used this phrase for a related gap).

**verify** — `ledger verify` on `main`'s real `LEDGER.md` has reported the
same 9 schema errors every single night this surface has rotated to it
since 2026-09-08 (at least 2026-09-21, 2026-10-31(adjacent), tonight).
PR #33 fixes this cleanly (reconfirmed above) and is, by a simple
dependency argument, the single highest-leverage PR for a human to merge
first in the ledger-signals backlog: every later ledger-signals PR layers
more schema/signal logic on top of a `verifyLedger`/`parseLedger` that PR
#33 already made table-bounded and CI-gated.

## Recommendation

Human review of the draft PR, and specifically:

1. **Merge PR #33 first**, among the ledger-signals backlog. It is the
   dependency root: it bounds `parseLedger` to one table, quarantines the
   6 foreign/contaminated rows without deleting history, and wires
   `ledger verify` into CI as a required gate. Every other open
   ledger-signals PR (#16, #22, #30, #58, #109, #129, #139, …) either
   assumes this fix or duplicates part of it.
2. **Triage issue #29** (witness self-reference) as its own
   developer-experience/cli,tui-surface fix — e.g. a cheap structural guard
   in `packages/witness/src/index.ts` that rejects stamping/verifying a
   report whose own prose already contains a 64-hex substring in a
   "Witness" section, forcing the external-values convention PR #30 already
   demonstrated working.
3. **Decide, as a human, on the automerge-safe label + draft-state
   question** independently diagnosed by PR #135/#145 (missing
   `automerge-safe` label + every dream-cycle PR opened draft, so the
   guarded auto-merge path is structurally unreachable regardless of PR
   quality). This is out of scope for any single candidate PR to fix
   unilaterally — it is a repo-governance decision this routine's own merge
   policy reserves for a human.

## Witness

`dream-machine witness stamp` hashes this exact file's raw bytes as
committed to git, so — as this repo's own prior nights have already
learned the hard way (issue #29) — the stamp cannot be written *inside* the
file it stamps. This section is filled in before the file is committed,
over content identical up to this point; the actual `REPORT_HASH` and
`WITNESS` values are published externally, in the PR body, the issue, and
the `LEDGER.md` row — never inline here. Anyone can independently reproduce
it with coreutils:

```bash
REPORT_HASH=$(sha256sum docs/dream-cycle/2026-12-01-ledger-signals-report.md | awk '{print $1}')
printf '%s%s' "$REPORT_HASH" "$SESSION_COMMIT" | sha256sum | awk '{print $1}'
# ^ must equal the WITNESS value published in the PR body, the issue, and LEDGER.md
```

`SESSION_COMMIT = 2fba2550182d81b36423447221823e98e227482a` (repo `main` HEAD
at the start of tonight's session, before this report existed). REPORT_HASH
and WITNESS are published in the PR body, the issue, and the `LEDGER.md`
row, all pointing back at this exact file path and session commit.
