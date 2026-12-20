# Ledger-Signals / Witness+Verify SOTA Report — 2026

## TL;DR

Native rotation tonight was `SLOT=0` → `DEEP=compiler-parity`. Rotated to
`DEEP=ledger-signals` (`SCAN=witness,verify`) per the STEP 1.1 learning
signal: compiler-parity's finding ("the compiled prompt is byte-identical to
the live scheduler-fired prompt") has repeated far past the ≥3-night
threshold (at minimum #23, #31, #41, #67, #76, #97, #127, #137, #146, #162,
#172, #182, #190 — 13 nights), and #146 (2026-11-20) already shipped the
exact self-referential dogfood-snapshot candidate this session would
otherwise have duplicated — confirmed byte-identical (`sha256
74d99dad720bfeb20a432710c795c1c021d0daf685d94a05a272c74114a7ac3d`) against
tonight's own literal invocation prompt before this session moved on.
Ledger-signals, by contrast, has produced a genuinely new, distinct
sub-finding on each of its last three nights (#184/PR#185: `zeroMergeStreak`
false-positive; #192/PR#193: witness unverifiable when gist is blocked;
#194/PR#195: compound Verdict/Evaluated cell tokenization) — a healthy,
non-saturated surface. Tonight's candidate: **consolidate all three unmerged,
overlapping PRs (#185, #193, #195) into one clean, integration-tested diff**
— the same backlog-reduction move as this repo's own precedent (#137, #182,
#189) — rather than opening a 4th parallel draft. All three report
`mergeable_state: clean` individually against `main`; two
(`packages/ledger/src/index.ts`, `docs/dream-cycle/LEDGER.md`) had real,
line-level text overlap between #185 and #195 that a naive sequential
auto-merge would not resolve correctly on its own. Hand-resolved, built, and
independently critic-reviewed tonight: **138/138 tests pass** (106 baseline +
6 + 17 + 9, matching each PR's own independently-reported delta exactly — no
test lost, duplicated, or silently dropped by the merge).

## What's new

- Confirmed live tonight (STEP 0.5): `npm ci && npm run build` clean (6/6
  workspaces); `node packages/cli/dist/bin.js version` → `0.1.1`; `npm test`
  on unmodified `main@2fba255` → **106/106**, 7/7 files. `LLM_EVAL=blocked`
  (no `OPENROUTER_API_KEY`/`ANTHROPIC_API_KEY` in this session) — candidate
  selection correctly biased to a no-model-call, deterministic surface.
- `gh api -X POST gists` → `403 Gist writes are not permitted through this
  proxy` (reproduced identically to 2026-11-20/2026-12-15/2026-12-16).
  `GIST=LOCAL`.
- `gh api repos/.../labels` (29 labels) still has no `automerge-safe` /
  low-risk label, reconfirming #135 (2026-11-14) — not created tonight (a
  repo-configuration/merge-authority decision left to a human).
- Live GitHub state (not reused from any prior night's cached numbers):
  issues/PRs run to **#202**; only **#8 and #9** have ever merged into `main`
  (confirmed via `git log --oneline main`, matching every recent night's
  finding back to 2026-11-14). `main`'s `LEDGER.md` (7 rows before tonight)
  is consequently ~103 nights stale relative to the real GitHub history —
  already flagged as a distinct, separate finding by #194 (2026-12-16,
  recommendation #3) and not re-litigated tonight.
- `node packages/cli/dist/bin.js verify-entrypoints dream.config.json`:
  `bench` (`npm test`) classifies live immediately. The configured `darwin`
  entrypoint (`npx @metaharness/darwin evolve --sandbox real`, unpinned, no
  `--no-install` guard) did not return within 30s and was stopped — a more
  severe manifestation of the unpinned-`npx` supply-chain hazard first flagged
  2026-09-08 (that night's `--no-install` substitution got a fast `blocked`;
  tonight's literal unmodified command instead hangs attempting a network
  resolve). Not this session's candidate (evaluation-adapters surface,
  tracked at #168/#169/#176/#177); recorded here only as a scan-adjacent
  observation.

## Hypothesis (frozen before implementation)

> Given the three real, independently-authored, individually-`clean`-mergeable
> open PRs #185 (`dream/2026-12-11-ledger-signals`), #193
> (`dream/2026-12-15-ledger-signals`), and #195
> (`dream/2026-12-16-ledger-signals`) — two of which (#185, #195) edit the
> same `learningSignals()` lines in `packages/ledger/src/index.ts` — when all
> three are merged in date order into one integration branch and the
> resulting conflicts are hand-resolved to preserve **both** overlapping
> fixes (`mergeStatusUnknown` honesty from #185 **and** multi-id
> `extractIds()` PR-cell parsing from #195) rather than silently picking one
> side, then: (a) the combined test suite should pass with exactly the sum of
> each PR's own independently-reported test-count delta (106+6+17+9=138), zero
> regressions; (b) `ledger verify`/`ledger stats` on the real, now-10-row
> `LEDGER.md` should report 0 schema errors and 0 rows miscounted as `other`
> (inherited from #195); (c) `ledger signals --merged "#8,#9"` against that
> real ledger should report `mergeStatusUnknown: false, zeroMergeStreak:
> false` (ground truth correctly overrides the default-unknown state); subject
> to zero pre-existing tests weakened, zero gold/ledger historical content
> rewritten, and an independent critic (not this candidate's author) finding
> no reward-hacking in the hand-resolved conflict.

**Tested. Confirmed true, not falsified.**

## Candidate

Three-way `git merge --no-ff` of `origin/dream/2026-12-11-ledger-signals`,
then `origin/dream/2026-12-15-ledger-signals`, then
`origin/dream/2026-12-16-ledger-signals`, onto `main@2fba255`. Two conflicts,
both hand-resolved:

1. `docs/dream-cycle/LEDGER.md` — both #185×#193 and (separately) the
   combined branch×#195 appended a new row at the same position; resolved by
   keeping all three new rows in date order (2026-12-11, 2026-12-15,
   2026-12-16). No row content lost from either side.
2. `packages/ledger/src/index.ts`, inside `learningSignals()` — #185 and #195
   both rewrote the `prsInWindow` computation immediately above
   `zeroMergeStreak`. Resolved by keeping **both** improvements together:

   ```ts
   const merged = opts.mergedPrNumbers;
   const prsInWindow = recent.flatMap((r) => extractIds(r.pr)); // #195: multi-id aware
   const mergeStatusUnknown = prsInWindow.length > 0 && merged === undefined; // #185: honest "unknown"
   const zeroMergeStreak =
     prsInWindow.length > 0 && merged !== undefined && prsInWindow.every((n) => !merged.has(n));
   ```

   #185's original single-match `prNumber()` helper is dropped entirely (it
   was superseded by #195's `extractIds()`, which is already covered by
   #195's own regression test for a merge "buried" in a multi-id cell).

Diff vs. `main`: 13 files, **1092 insertions(+) / 22 deletions(-)** — this is
a consolidation of three already-individually-reviewed nights' diffs, not a
single new ≤300-line candidate; the one net-new conceptual change tonight is
the conflict resolution itself (4 lines). No file outside what #185/#193/#195
already touched was modified.

## Evaluation Receipt

Real evaluator: `bench` (`npm test`, vitest), per `dream.config.json`. No
`darwin`/model-calling evaluator used (`LLM_EVAL=blocked`).

| | Baseline (parent, `main@2fba255`) | Candidate (`scratch/consolidate-ledger-signals`) |
|---|---|---|
| Test files | 7 | 7 |
| Tests | 106 | **138** (+32 = +6 from #185, +17 from #193, +9 from #195 — exact sum, 0 lost/duplicated) |
| Result | 106 passed | 138 passed, **0 failures, 0 skipped** |
| Lint (`eslint packages`) | clean | clean |
| Build (`tsc -p`, all 6 workspaces) | clean | clean |
| Typecheck | pre-existing `TS18002` (empty root `tsconfig.json`) | identical, reproduced on parent — environmental, unrelated |

Live receipts against the real, merged `docs/dream-cycle/LEDGER.md` (now 10
rows) tonight:

```
$ node packages/cli/dist/bin.js ledger verify --path docs/dream-cycle/LEDGER.md
✓ ledger OK — 10 rows

$ node packages/cli/dist/bin.js ledger signals --path docs/dream-cycle/LEDGER.md
{ "zeroMergeStreak": false, "mergeStatusUnknown": true, "duplicateDirections": [],
  "lowScoreStreak": false, "blockedEvalStreak": false, "nightsConsidered": 10 }

$ node packages/cli/dist/bin.js ledger signals --path docs/dream-cycle/LEDGER.md --merged "#8,#9"
{ "zeroMergeStreak": false, "mergeStatusUnknown": false, "duplicateDirections": [],
  "lowScoreStreak": false, "blockedEvalStreak": false, "nightsConsidered": 10 }

$ node packages/cli/dist/bin.js ledger stats --path docs/dream-cycle/LEDGER.md
{ "ACCEPT": 9, "REJECT": 2, "INCONCLUSIVE": 4, "other": 0 }
```

`ledger verify` went from the long-standing 9 pre-existing schema errors
(open since 2026-09-08, reconfirmed unfixed on five separate nights) to 0,
inherited correctly from #195. `mergeStatusUnknown`/`zeroMergeStreak`
correctly flip with real `--merged` ground truth supplied, inherited
correctly from #185.

## Darwin Results

Not run. `DARWIN=not-applicable` — tonight's candidate is a hand-resolved
3-way merge integration audit, not an evolvable population; bounded Darwin's
generations×children search has nothing to mutate here. (Separately, the
literal `darwin` evaluator entrypoint hung >30s tonight — see What's New —
itself a reason bounded Darwin was not attempted as a side exploration.)

## Evidence

- OBSERVATION: #185 and #195 both modify the same 3-line region of
  `learningSignals()`; #193 has zero file overlap with either (confirmed via
  `git diff main --stat` per branch before merging).
- OBSERVATION: `git merge --no-ff` of all three in date order produces
  exactly 2 conflicts (`LEDGER.md`, `packages/ledger/src/index.ts`), both
  reproduced and hand-resolved this session.
- MEASUREMENT: `npm test` 106/106 (parent) → 138/138 (candidate), diff
  +32/+0 removed, matches 6+17+9 exactly.
- MEASUREMENT: `ledger verify` 9 errors → 0 errors on the real, unmodified
  (pre-existing historical rows unchanged) `LEDGER.md`.
- INFERENCE: the two independently-authored fixes to `prsInWindow` compose
  without semantic conflict — `extractIds()` only changes *which* ids are
  collected (multi- vs. single-match), and `mergeStatusUnknown` only changes
  *how absence of ground truth* is reported; neither touches the other's
  invariant.
- DECISION: ship the 3-way consolidation as one draft PR rather than leaving
  #185/#193/#195 open and unconsolidated, or opening a 4th parallel PR;
  explicitly do not close #185/#193/#195 (this session does not resolve a
  larger ask on, or close, a PR it did not open — a human reviewer's call,
  same restraint as #137/#182/#189's own precedent, all three of which also
  remain open rather than self-closing their consolidated inputs).
- REJECTION: did not re-open the compiler-parity direction (byte-parity
  reconfirmed clean once more at session start, see What's New) — 13th+
  repeat, correctly rotated away per STEP 1.1.

## Reward-Hack Check

Independent critic: a **fresh general-purpose subagent with no shared
context**, given only the diff and the two conflict-resolution descriptions,
instructed to adversarially check for dropped fixes, weakened assertions,
gold-data tampering, and new attack surface.

**Verdict: CLEAR of reward-hacking. No correctness defects found in the
hand-resolved conflicts.** Critic independently re-derived that
`mergeStatusUnknown` and `zeroMergeStreak` are mutually exclusive by
construction (one requires `merged === undefined`, the other requires
`merged !== undefined`) and that neither #185's nor #195's fix was silently
dropped; independently re-ran `npm test` (138/138, 0 skipped, no `.skip`/
`.only`/`xit` found in any touched test file); confirmed the `LEDGER.md`
resolution lost no row from either input branch; confirmed `packages/cli`'s
`--merged` flag plumbing and `packages/witness`'s additive, non-overlapping
changes are each intact and independently tested; confirmed no new
`exec`/network/credential surface in production code (the one
`execFileSync` use found is test-only, against a self-generated script in an
isolated tmpdir, not an external-input sink); confirmed lint clean and
typecheck shows only the pre-existing, already-documented `TS18002`.

## Security Review

- **Tool/command authority**: no new `io.exec`/subprocess/network call sites
  in production code; this candidate is pure data merge + string/regex logic
  over already-in-memory ledger text, identical trust boundary to #185/#193/
  #195 individually.
- **Credential exposure**: none; `LLM_EVAL` untouched, no model calls.
- **Supply chain**: unchanged by this candidate; the unpinned `darwin`
  `npx` entrypoint (flagged 2026-09-08, reconfirmed hanging tonight) remains
  open and unfixed, tracked separately.
- **Merge-authority boundary**: this session created no label, closed no PR
  it didn't open, approved nothing, and did not merge the scratch branch —
  it exists only as the new draft PR's source branch.
- **Prompt injection / cross-agent poisoning**: N/A, no LLM calls in this
  candidate; the three input branches are this repo's own prior
  automated-but-evidence-gated nightly sessions, each individually witnessed
  and critic-reviewed at the time.

## Scan Findings (witness)

#193's self-verifying local-witness mechanism (for nights when
`gh api -X POST gists` is blocked, as it is again tonight) is now part of the
consolidated candidate and its own tests pass unchanged (114 witness tests
total, 0 regressions). Tonight's own report uses the same `witness
stamp`/`witness verify` round-trip below — healthy.

## Scan Findings (verify)

This *is* tonight's headline integration result: `ledger verify`'s
long-standing 9-error finding (open 2026-09-08 → 2026-12-16) is retired in
the consolidated candidate, reconfirmed live against the real ledger above
(0 errors, 10/10 rows OK).

## Competitors

| System | Automated consolidation of duplicate/overlapping in-flight changes before human review | Grade |
|---|---|---|
| OpenHands | Issue-resolver workflows target one issue→one PR; no located feature that detects and merges multiple overlapping open PRs from its own prior runs into one diff | A (docs searched, not found) |
| SWE-agent | Same single-issue→single-patch design; no cross-run backlog-consolidation step documented | A |
| Dependabot | Does ship exactly this pattern for version-bump PRs ("grouped updates" superseding individual bump PRs) — the closest real-world precedent for tonight's move, applied here to hand-authored findings instead of dependency bumps | A (official docs) |
| DSPy/GEPA | Reflective mutation keeps a Pareto frontier of candidates rather than merging overlapping diffs textually; not the same problem shape | B |
| Sakana AI Scientist / AutoGPT lineage | No public documentation of a backlog-consolidation safeguard against runaway duplicate-PR accumulation — the failure mode this repo has been living for ~103 nights | C (absence, not found) |

## Gist

`gh api -X POST gists` → `403 Gist writes are not permitted through this
proxy` (reproduced). `GIST=LOCAL`. Full report committed at
`docs/dream-cycle/2026-12-20-ledger-signals-report.md`.

## Witness

```bash
REPORT_HASH=$(sha256sum docs/dream-cycle/2026-12-20-ledger-signals-report.md | awk '{print $1}')
printf '%s%s' "$REPORT_HASH" "$SESSION_COMMIT" | sha256sum | awk '{print $1}'
# must equal the WITNESS value published in the PR body and LEDGER.md
```

`SESSION_COMMIT = 2fba2550182d81b36423447221823e98e227482a` (repo `HEAD` at
the start of tonight's session). `REPORT_HASH`/`WITNESS` computed via
`dream-machine witness stamp` immediately before commit and published in the
PR body and `LEDGER.md` row, pointing back at this file by path and commit —
not inside this file itself, to avoid a self-referential hash (same
convention as every prior report).

## Recommendation

`evaluated: accepted`. Draft PR for human review; this session does not
merge, self-promote, or close #185/#193/#195. Concrete next steps, not done
tonight:

1. **Merge this consolidation (or #185/#193/#195 individually, in date
   order) first** — it is the smallest, most-reviewed path to retiring 3 of
   the ~190 open backlog PRs at once.
2. **The structural auto-merge blocker remains the single highest-leverage
   human action outstanding** (#135, 2026-11-14: no `automerge-safe` label
   exists in this repo's 29-label set) — unchanged tonight, not actioned by
   this session (repo/label configuration is a human decision).
3. **`main`'s `LEDGER.md` is ~103 nights stale** relative to real GitHub
   history because candidate branches never merge (#194's own flagged
   follow-up) — a future `ledger-signals` night should give this its own
   frozen hypothesis and a deterministic `nightsSinceLastMainMerge`-style
   signal, distinct from `nightsSinceLastRow` (#16), rather than re-describing
   the staleness in prose again.
4. Compiler-parity is now confirmed clean on its 14th+ independent night;
   recommend this surface stay rotated-away until `dream.config.json` or the
   compile template actually changes, per STEP 1.1's own intent.
