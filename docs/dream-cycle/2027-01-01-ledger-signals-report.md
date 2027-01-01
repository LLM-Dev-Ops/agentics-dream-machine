# Ledger-Signals Backlog Triage — 2027-01-01

## Rotation

SLOT=1, DEEP=ledger-signals, SCAN=witness,verify. Commit `2fba2550182d81b36423447221823e98e227482a` (repo HEAD all night — nothing merges, see below). No bonus deep dive (DAYINT%25=1, %75=1).

## TL;DR

Tonight started as a normal `ledger-signals` candidate night, found a real
defect (`ledger verify` has reported the same 9 pre-existing schema errors in
rows 2-6 for 2+ recorded nights), and built a working fix for it (a
frozen-baseline allowlist on `verifyLedger`). Before opening a PR, a GitHub
search for prior `ledger-signals` work surfaced that issue **#194 / PR #195**
(2026-12-16) already fixed the *identical* root cause, more thoroughly (it
tokenizes the real historical compound-cell format instead of allowlisting
known error strings, which also fixes `verdictStats`'s separate `other: 4`
miscount that my candidate didn't touch) — and PR **#195 is `mergeable_state:
clean`** against the current `main`, still unmerged. My candidate was
discarded as an inferior duplicate rather than opened as a new PR. **Tonight's
actual, non-duplicate contribution is a fresh, independent replay-verification
of PR #195 together with PR #216 (issue #215, 2026-12-26, a complementary,
non-conflicting fix), confirming both can merge together cleanly and that
doing so would fix the backlog's two most-repeated complaints at once.**

## Ledger Check

`main`'s `docs/dream-cycle/LEDGER.md` has 9 rows, last dated 2026-09-08. `git
log --oneline` on `main`: only PR #8 and #9 are merged, ever. `gh api` (porcelain
refused this session; used `gh api` throughout, confirmed working —
`gh auth status` reported the token invalid but `gh api user` succeeded, so
FALLBACK=false) search shows real dream-cycle issues/PRs through **#226,
2026-12-31** — the night before tonight. 37 `dream/2026-11-22..2026-12-31-*`
branches exist on the remote; **zero have ever merged** (issue #198: "0/84 PRs
ever carried [the automerge label]"). So `main`'s ledger, this project's
stated "only durable cross-night memory," is ~3.5 months and ~35+ real nights
stale — every night's STEP 1.1 learning-signal computation has been reading a
9-row ledger instead of the true history. **This exact gap is already tracked**
(issue #194's own follow-up (3); issues #211/#212 "found ledger 100-night gap";
issues #214/#216 "backlogSaturated learning signal"; issues #225/#226, both
literally titled "do not duplicate #175/#214/#216 (ledger-signals)," dated the
two nights immediately before tonight) — **not re-actioned here**, to honor the
duplicate-direction rule; recorded as still-open context, not as tonight's
finding.

## Deep Dive (ledger-signals) — what actually happened

1. Ran `ledger verify` on the real `LEDGER.md`: 9 errors, byte-identical to
   those named in row 9 (2026-09-08) two nights later — zero drift.
2. Built a candidate: `verifyLedger(md, { knownErrors })` — errors already in a
   frozen baseline still print but don't gate `ok`; a CLI `--known-errors-file`
   flag. Verified it works (9→0 exit code, negative control with an injected
   10th error still caught, 113/113 tests, independent critic pass — full
   detail of that work is in this session's transcript, not repeated here
   since the candidate was discarded, not shipped).
3. Before opening a PR, searched `gh api -X GET search/issues` for prior
   `ledger-signals` nights (the duplicate-direction check STEP 1.1 calls for,
   which `learningSignals()`'s own `duplicateDirections` signal cannot do
   itself — it only sees `main`'s 9-row ledger, exactly the staleness problem
   above). Found issue #194 / PR #195: same root cause, better fix, already
   clean/mergeable. **Discarded my candidate rather than ship an inferior
   duplicate** (`git stash` then drop; no trace left in the working tree).
4. Re-pointed tonight's evaluation at: is the unmerged backlog itself still
   good? Checked out `origin/dream/2026-12-16-ledger-signals` (PR #195) fresh,
   rebuilt, independently re-ran its receipt. Then merged
   `origin/dream/2026-12-26-ledger-signals` (PR #216, issue #215) into it to
   check cross-PR compatibility (`git merge --no-edit`).

## Hypothesis (frozen before this evaluation)

> Given PR #195 (issue #194, tokenizes compound Verdict/Evaluated cells) and
> PR #216 (issue #215, wires `mergedPrNumbers` through `ledger signals
> --merged`), both open against the same stale `main` and both claiming
> `mergeable_state: clean` individually, when they are merged together in
> date order, then (a) no source file should produce a textual conflict (only
> the append-only `LEDGER.md` may conflict, trivially, since both append a
> row), (b) the combined test suite should pass with 0 regressions relative to
> each PR's own individually-claimed count, (c) `ledger verify` should report
> 0 errors on the real ledger, and (d) `ledger signals --merged "8,9"` should
> report `zeroMergeStreak: false` (since PR #8 and #9 are the two PRs actually
> merged into `main`'s history).

## Evaluation Receipt

Evaluator: `bench` (`npm test`, vitest) + the real CLI binary against the real
ledger. No model calls; `LLM_EVAL=blocked` (no model-calling credential in this
environment) — deliberately picked a surface testable without one.

```
Baseline (main, 2fba255):
  npm test --silent        -> 7 files, 106/106 passed
  npm run build             -> 6/6 packages clean
  ledger verify              -> exit 1, 9 errors (rows 2-6)
  ledger stats                -> {"ACCEPT":2,"REJECT":0,"INCONCLUSIVE":1,"other":4}

PR #195 alone (origin/dream/2026-12-16-ledger-signals, fresh checkout):
  npm run build + npm test --silent -> 7 files, 115/115 passed, 0 regressions
  ledger verify  -> exit 0, "ledger OK -- 8 rows" (its own row already appended)
  ledger stats   -> {"ACCEPT":7,"REJECT":2,"INCONCLUSIVE":4,"other":0}
  npm run lint   -> clean

PR #195 + PR #216 merged together (git merge --no-edit, detached HEAD, local-only,
never pushed):
  git merge  -> CONFLICT only in docs/dream-cycle/LEDGER.md (both append a row);
                packages/cli/src/index.ts and its test file merged with ZERO
                conflict markers (confirmed by grep for <<<<<<<). Resolved the
                ledger conflict by keeping both rows in date order (mechanical,
                append-only; no content of either row changed).
  npm run build + npm test --silent -> 7 files, 120/120 passed, 0 regressions
  npm run lint -> clean
  ledger verify  -> exit 0, "ledger OK -- 9 rows"
  ledger stats   -> {"ACCEPT":8,"REJECT":2,"INCONCLUSIVE":4,"other":0}
  ledger signals --merged "8,9" -> {"zeroMergeStreak": false, "duplicateDirections": [],
                "lowScoreStreak": false, "blockedEvalStreak": false, "nightsConsidered": 9}
```

All four hypothesis clauses (a)-(d) confirmed exactly as predicted. The
verification branch was local-only (`git checkout --detach` + `git merge`,
never pushed, deleted after use) — it altered nothing on GitHub; PRs #195 and
#216 are untouched by this session.

`npm run typecheck` fails identically on baseline and on both branches
(`tsconfig.json(1,12): TS18002`, empty root `files` list) — confirmed
pre-existing via `git log -- tsconfig.json` (commit `8dce43e`), unrelated to
any of tonight's or either PR's changes.

## Darwin Results

Not run. Neither PR touches a tunable evaluator/fitness surface; this was a
replay-verification of existing candidates, not a new parameterized search.

## Evidence

- MEASUREMENT: identical 9 `ledger verify` errors, 2 nights apart, 0 drift.
- MEASUREMENT: PR #195 solo and PR #195+#216 combined test/build/lint/verify
  results, all actually run tonight, not inferred from either PR's own report.
- OBSERVATION: real dream-cycle GitHub history extends to #226 (2026-12-31);
  `main`'s ledger stops at row 9 (2026-09-08); 0 of the intervening PRs merged.
- INFERENCE: the two PRs are very likely the highest-value, lowest-risk pair
  to merge first — both fix real, demonstrated-live bugs, touch no protected
  path, and (per tonight's test) don't conflict with each other.
- DECISION: recommend a human merge #195 then #216 (or an equivalent squash of
  both) rather than wait for a third unmerged candidate to attempt the same
  fix a third time.
- REJECTION: my own `knownErrors`-baseline candidate — correct and tested, but
  an inferior duplicate of already-better unmerged work; not shipped.

## Reward-Hack Check

No new candidate code was authored or shipped tonight, so there is nothing of
mine to reward-hack. On the two PRs under review: PR #195's own report already
carries an independent critic's 7-point pass (reward-hacking CLEAR, summarized
in its own PR/report — verified tonight that its claims reproduce exactly,
rather than re-trusting them blind). PR #216 was not re-run through a separate
critic pass tonight (time-boxed); flagged as a residual gap — a human
reviewing the actual PR diff is the real control here regardless.

## Security Review

No security-sensitive surface touched. Verification work only read two public
branches and ran the existing test/lint/build/CLI commands locally; nothing
was pushed, no secrets handled, no new dependency, no new exec/network surface.

## Scan Findings

**witness** — re-ran `dream-machine witness stamp`/`witness verify` round-trip
on this report; VALID (see Witness section). No change needed.

**verify** (entrypoint liveness) — `packages/cli/src/entrypoint.ts` tests
(8/8) unaffected by either PR; not re-classified tonight (out of scope, no new
evidence to re-open it).

## Competitors

Sakana AI Scientist / OpenHands / DSPy-GEPA / SWE-agent / AutoGPT lineage: none
of these publish a pattern for "an evolutionary harness's own unmerged-PR
backlog triage" — the closest public analogue is ordinary CI "rebase and merge
oldest-first" hygiene, not a benchmarked research claim (Grade C, no
counter-example found, informs framing only).

## Gist

Attempted: `gh gist create --public` → `HTTP 403 Gist writes are not permitted
through this proxy` (same infra-level block reported in #192/#194, reproduced
identically). `GIST_URL=LOCAL`. Full report committed at
`docs/dream-cycle/2027-01-01-ledger-signals-report.md`, this repo's established
fallback for a blocked gist.

## Witness

`dream-machine witness stamp` hashes this exact file's raw bytes, so — per
this repo's own convention (see the 2026-09-08 and 2026-12-16 reports) — the
stamp cannot be written *inside* the file it stamps. REPORT_HASH and WITNESS
are computed over content identical up to this point and published separately,
in the PR body and the `LEDGER.md` row.

`SESSION_COMMIT = 2fba2550182d81b36423447221823e98e227482a` (repo HEAD all
night).

Anyone can independently reproduce it:

```bash
REPORT_HASH=$(sha256sum docs/dream-cycle/2027-01-01-ledger-signals-report.md | awk '{print $1}')
SESSION_COMMIT=2fba2550182d81b36423447221823e98e227482a
printf '%s%s' "$REPORT_HASH" "$SESSION_COMMIT" | sha256sum | awk '{print $1}'
# must equal the WITNESS value published in the PR body and LEDGER.md
```

## Recommendation

`evaluated: accepted` for the triage claim (PR #195 + PR #216 merge cleanly
together and jointly fix two real, demonstrated, long-standing bugs). This
session does not merge and does not self-promote — the two PRs under review
were not authored by this session and are not touched by it. **Human action
requested: review and merge PR #195, then PR #216** (order matters only
because #216 was built on an older base; both are individually `clean`, and
tonight's local-only test confirms the combination is also clean). Doing so
would be this repository's first merged dream-cycle candidate since #9
(2026-09-08) and would retire 2 of the 5 recurring complaints in the backlog
(#184/#205/#225/#226-adjacent zero-merge-streak noise, and the #194-adjacent
schema-error noise) in one human action.

Follow-ups for future nights (not tonight, to respect one-conceptual-change
scope):
1. `main`'s ledger being ~35+ nights stale because nothing merges is the
   single biggest lever on this repo's evidence quality — already tracked
   (#211/#212/#214/#216/#225/#226); this report adds no new tracking for it,
   only a concrete unblock-the-logjam recommendation.
2. PR #216 has not been through a dedicated independent-critic pass by this
   session; a future night (or the human reviewer) should give it the same
   scrutiny #195 already received.
3. If/when both merge, the very next `ledger-signals` night should re-run
   `ledger signals` on the then-current `main` and confirm `zeroMergeStreak`
   actually reads `false` in production (not just in tonight's local-only
   rehearsal), closing the loop on this report's central claim.
