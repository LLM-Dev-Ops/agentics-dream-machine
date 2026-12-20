# Ledger-Signals SOTA Report — 2026

## TL;DR
`docs/dream-cycle/LEDGER.md`'s own `ledger verify` has reported 9 schema errors against historical rows 2-6 since 2026-09-08, reconfirmed unfixed on 2026-12-11, and reconfirmed unfixed again tonight. Root cause: those rows were inherited from an earlier, broader multi-repo "portfolio" deployment of this tool and legitimately encode a federation night's several sub-findings in one compound cell (`"ACCEPT / INCONCLUSIVE"` for Verdict, `"partial"` for Evaluated) — a real historical meaning the single-repo schema was never extended to recognize. The schema's strict single-token validation, plus `verdictStats`'s and `learningSignals()`'s single-value counting, were never updated for this inherited format, so every night since has computed `ledger stats`/`ledger signals` against a corpus where 4 of 7 real rows (57%) silently fell into an `other` bucket or had their PR ids under-counted. Tonight's candidate recognizes the real format (tokenizes `/`-delimited cells, adds `'partial'` as a 4th legitimate `Evaluated` value, and generalizes PR-id extraction to capture every `#id` in a cell) without rewriting a single byte of the ledger file itself or weakening rejection of genuinely invalid values.

## What's new
- `verifyLedger`'s Verdict check now validates each `/`-delimited sub-verdict independently instead of the whole cell as one opaque string.
- `Evaluated` gains a 4th legitimate value, `'partial'`, documented as a federation-night mixed-outcome marker.
- `verdictStats` counts every sub-verdict in a compound cell (bucket sums can now exceed `rowCount` for ledgers containing such rows — intentional, documented).
- `learningSignals()`'s PR-id extraction (`extractIds`, replacing the old first-match-only `prNumber()`) now captures every `#id` in a cell via `matchAll`, so a merged id buried behind others in a compound PR cell is no longer invisible to `zeroMergeStreak`.

## Competitors
- **GEPA (DSPy)**: argues richer, non-scalar feedback needs fewer rollouts than sparse pass/fail — relevant analogy for recognizing a legitimate third value (`partial`) instead of forcing binary classification (Grade B).
- **"Self-Evolving Agents with Anytime-Valid Certificates"** (arXiv, NeurIPS 2026): treats commit decisions as sequential hypothesis tests rather than greedy accept/reject on partial evidence — supports keeping `verifyLedger` strict on truly out-of-range tokens even while widening what counts as in-range (Grade A).
- **Sakana AI Scientist / AutoGPT lineage**: no public documentation distinguishing a metadata/schema-migration fix (evolving the harness to match real historical data) from loosening an evaluation gate — this report explicitly draws that line to avoid conflating the two (Grade C, no counter-example found).
- **OpenHands / SWE-agent**: typical workflows treat structured run logs as append-only and immutable; this candidate follows the same discipline — the historical ledger rows are never rewritten, only the reader's schema is widened to match what was always there (Grade B).

## Hypothesis (frozen before implementation)
Given the real `docs/dream-cycle/LEDGER.md` (7 rows, with rows 2-6 encoding compound multi-sub-finding nights as slash-delimited Verdict cells and the literal Evaluated value `"partial"`), when `verifyLedger`/`verdictStats`/`learningSignals` are extended to tokenize and validate each `/`-delimited sub-value independently (within the existing + one added enum member) instead of treating the raw cell as one opaque string, then (a) `ledger verify`'s error count on the real ledger should drop from 9 to 0 while still rejecting any cell containing a token outside `{ACCEPT,REJECT,INCONCLUSIVE}`/`{yes,no,blocked,partial}`, and (b) `ledger stats`'s `other` bucket on the real ledger should drop from 4 to 0 with each sub-verdict counted, subject to: all existing unit tests continue to pass with their original assertions unmodified, no historical `LEDGER.md` content is rewritten, and the out-of-range rejection path (e.g. verdict `"MAYBE"`) remains an error.

## Benchmarks / Evaluation Receipt
Evaluator: `bench` (`npm test`, per `dream.config.json`). `darwin`/LLM-eval entrypoints not used — `LLM_EVAL=blocked` (no `OPENROUTER_API_KEY`/`ANTHROPIC_API_KEY` in this session).
- **Baseline** (parent, commit `2fba2550182d81b36423447221823e98e227482a`): `npm test` → 106/106 passed, 7/7 files. `ledger verify --path docs/dream-cycle/LEDGER.md` → exit 1, 9 errors (rows 2,4,5,6 verdict; rows 2,3,4,5,6 evaluated). `ledger stats` → `{"ACCEPT":2,"REJECT":0,"INCONCLUSIVE":1,"other":4}`.
- **Candidate**: `npm test` → 115/115 passed, 7/7 files, **0 regressions**, 9 new tests. `ledger verify --path docs/dream-cycle/LEDGER.md` → exit 0, `✓ ledger OK — 7 rows`. `ledger stats` → `{"ACCEPT":6,"REJECT":2,"INCONCLUSIVE":4,"other":0}` (sum 12 > 7 rows — expected, documented: compound rows count toward every sub-verdict). `ledger signals` unchanged (`zeroMergeStreak: true` — this candidate does not touch that pre-existing false-positive; see Scan Findings / prior work).
- Diff: `packages/ledger/src/index.ts` + `packages/ledger/src/index.test.ts`, 118 insertions / 13 deletions (well under the 300-line target), nothing else touched.
- Lint: clean (`npm run lint`). Typecheck: root `tsc -b` fails on a pre-existing empty `tsconfig.json` (`{"files":[],"include":[]}`, introduced in commit `8dce43e`, untouched by this diff, confirmed via `git log -- tsconfig.json`); each package's own `tsc -p` (what `npm run build` actually runs) is clean.

## Independent Critic (adversarial, fresh agent, no shared context)
Verdict: **CLEAR**, no blocking issues.
1. Reward-hacking: CLEAR — a compound cell with any invalid sub-verdict (e.g. `"ACCEPT / MAYBE"`) is still rejected; `'partial'` is additive, not a removal of any existing check.
2. Existing-row semantics: CLEAR — single-token cells are unaffected.
3. `verdictStats` bucket-sum-exceeds-rowCount: CLEAR, no caller assumes equality (checked `packages/cli/src/tui.ts` and the CLI's JSON output) — flagged as a cosmetic, non-blocking follow-up (TUI could label sums as "sub-verdicts" for clarity).
4. `extractIds` correctness: CLEAR on real data (verified against all 7 real PR cells); flagged a pre-existing, not-introduced data-model gap — `mergedPrNumbers` is a flat `Set<string>` with no repo qualifier, so cross-repo bare-number collisions (e.g. two different repos both using `#8`) are a latent, un-amplified-but-not-newly-introduced risk. No range-syntax (`#12-14`) exists anywhere in the real ledger, so that edge case is theoretical only.
5. Test meaningfulness: CLEAR, verified empirically — checked out the old `index.ts` with the new tests in place; 7 of the new tests fail against pre-diff code.
6. Scope: CLEAR — one conceptual change, 118(+)/13(-), nothing unrelated smuggled in.
7. Weakened assertions: CLEAR — zero existing assertions deleted or had expected values changed; all changes additive.

## Reward-Hack Check
See Independent Critic above — same pass, same CLEAR verdict. No benchmark/gate/threshold was touched; no evaluation gold data exists for the ledger (it is a free-text record of past nights, not an answer key) and none was altered — only the *reader's* schema was widened to match a real historical format, with the out-of-range rejection path independently re-verified to still fire.

## Darwin Results
Not run, deliberately. Bounded Darwin requires basic evaluation to clear first and a safe-to-repeat `darwin` entrypoint; this candidate doesn't touch the evolutionary-search surface, and the `evaluation-adapters`/`darwin` entrypoint's own known positional-arg and repeat-invocation hazards (flagged on an earlier `ledger-signals` night, 2026-12-11) are out of scope for a `ledger-signals` surface change. Skipped deliberately, not silently.

## Evidence
- OBSERVATION: live `ledger verify` exit 1 / 9 errors on the real ledger before this diff; live exit 0 / 0 errors after.
- OBSERVATION: live `ledger stats` `other: 4` before, `other: 0` after, on the real, unmodified `LEDGER.md`.
- MEASUREMENT: baseline `npm test` 106/106; candidate `npm test` 115/115; diff stat 118(+)/13(-).
- INFERENCE: this schema gap has silently truncated/miscounted the `ledger-signals` learning-signal input corpus (4 of 7 real nights) since the gap was first flagged on 2026-09-08, i.e. for every `ledger-signals` night since.
- HYPOTHESIS: as frozen above, before implementation.
- DECISION: adopt the compound-cell-tokenization fix now, as the explicit, previously-recommended ("tiny, low-risk follow-up", 2026-12-11) scope for tonight; defer the TUI sub-verdict labeling cosmetic and the `zeroMergeStreak` cross-repo-id-collision latent risk to a future night.

## Security Review
No new network, filesystem, exec, or credential surface. `splitMultiValue`/`extractIds` are pure string/regex functions operating on already-in-memory ledger text — no shell interpolation, no subprocess, no path construction from user input, no new imports (`git diff` confirms). The one security-relevant item on this surface remains unchanged by tonight's candidate: `dream.config.json`'s `darwin` evaluator entrypoint still runs unpinned `npx @metaharness/darwin` (flagged 2026-09-08, unrelated to this diff).

## Scan Findings (witness)
`dream-machine witness stamp`/`witness verify` round-trip correctly on this report (see Witness below) — no change to the witness package tonight; this surface is healthy.

## Scan Findings (verify)
This *is* tonight's finding: `ledger verify`'s 9-error backlog, open since 2026-09-08 and reconfirmed on 2026-12-11, is retired tonight by recognizing the real historical federation-night format rather than by loosening the check (the `"ACCEPT / MAYBE"` rejection path was independently re-verified to still fire, both by the author and by the independent critic).

## Recommendation
`evaluated: accepted`. Human review requested on the PR — this session does not merge and does not self-promote. Suggested next steps: (1) a future `developer-experience`/`cli,tui` night could label the TUI's verdict-bucket row as "sub-verdicts" when a ledger contains compound cells, to pre-empt a maintainer reading `sum > nights` as a bug; (2) a future night should consider whether `mergedPrNumbers` needs a repo-qualified id format now that `extractIds` surfaces every id in a cell, given the real ledger's cross-repo bare-number collisions (e.g. `#8`, `#24` reused across different repos in rows 4-6); (3) the long-standing `zeroMergeStreak` always-true-in-production gap and the `darwin` entrypoint's missing `<repo>` positional remain tracked on separate surfaces/nights per the one-conceptual-change rule.

## Witness
The actual `session_commit` / `report_sha256` / `witness` triple for this exact file (hashed in this frozen form, before this Witness section's procedure-only text was finalized) is published separately in the issue, the PR description, and the ledger row — never embedded in this file itself, since embedding a hash of the file inside the file would make the hash self-referential and unreproducible.

```
# Verify this Dream Machine report (5 steps, coreutils only):
curl -sL <RAW_GIST_URL_OR_COMMITTED_FILE_PATH> -o report.md
REPORT_HASH=$(sha256sum report.md | awk '{print $1}')
printf "%s%s" "$REPORT_HASH" "$SESSION_COMMIT" | sha256sum | awk '{print $1}'
# ^ this value MUST equal the published WITNESS
```
`SESSION_COMMIT` for tonight is `2fba2550182d81b36423447221823e98e227482a`. `report.md` is this file as committed at `docs/dream-cycle/2026-12-16-ledger-signals-report.md`.
