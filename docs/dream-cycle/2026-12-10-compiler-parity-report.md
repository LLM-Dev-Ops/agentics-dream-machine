# Compiler-Parity / Config-Schema SOTA Report — 2026

## TL;DR

Tonight's slot: `DEEP=compiler-parity`, `SCAN=config-schema,golden-snapshots`
(`SLOT=0`). Byte-for-byte diffing tonight's `compile(dream.config.json)`
against the literal scheduler prompt this session was fired with found **zero
drift** — the compiler is currently faithful. But the real finding is
upstream of that: this repo already has **four independent, individually-clean,
mutually-conflicting open PRs** targeting this exact surface —
PR #127 (2026-11-10, bonusModuli value-type check), PR #163 (2026-11-30,
bonusModuli `"0"` divide-by-zero guard), PR #173 (2026-12-05, cron-hour range
check), and PR #147 (2026-11-20, the dogfood golden-snapshot test this report
would otherwise have re-proposed). #127/#163/#173 all patch the same
~15-line `validateConfig()` block in `packages/compile/src/config.ts` from
different base commits, so each is individually "clean" against `main` per
GitHub's mergeability check, but applying them in sequence produces manual
conflicts — a textbook instance of the agentic-PR same-function pile-up
documented at scale in Lu et al. (AgenticFlict, arXiv:2604.03551, 27.67%
conflict rate across 29,609 agent-authored PRs). Candidate tonight: a single
consolidated PR that (a) hand-merges all three `validateConfig` checks into
one non-conflicting diff, (b) revalidates PR #147's dogfood test still passes
against today's `main` (confirmed, unchanged), and (c) adds coverage for the
new checks — collapsing 4 stale branches into 1 reviewable PR instead of
adding a 5th.

## What's new

- Verified byte-exact parity: `node packages/cli/dist/bin.js compile
  dream.config.json` vs. the literal delivered nightly prompt → `diff -u`
  exit 0, 0 lines of difference (319/319 lines identical). [MEASUREMENT]
- `gh api repos/.../pulls?state=all` shows 90+ open `dream/*` PRs going back
  to 2026-08, essentially all `mergeable_state: clean`, **0 merged** —
  confirming the `zeroMergeStreak` signal `dream-machine ledger signals`
  already reports, and matching prior nights' own findings (#135: "97-day
  zero-merge streak explained"; #171: "zero-merge signal was structurally
  unfalsifiable"). [OBSERVATION]
- `docs/dream-cycle/LEDGER.md` has not been appended to since 2026-09-08
  despite 90+ later dream-cycle issues/PRs existing on GitHub (#121-#181) —
  the ledger is stale by ~3 months of real activity. Out of scope for
  `compiler-parity` (this is squarely `ledger-signals`, tomorrow's slot-1
  surface) — flagged, not fixed, so it isn't rediscovered as new. [OBSERVATION]
- PR #147's `packages/compile/src/dogfood.test.ts` + its `.snap` file were
  copied onto today's `main` tip (`2fba255`) and run standalone:
  `npx vitest run packages/compile/src/dogfood.test.ts` → 3/3 pass, snapshot
  matches unchanged. [MEASUREMENT] This repo's real `dream.config.json` has
  not changed since commit `cbc82e6`, well before PR #147's branch point, so
  no drift to reconcile.
- PR #127 vs PR #163 diffs confirm they are **not duplicates**: #127 adds a
  `bonusModuli` *value*-type/non-empty check, #163 adds a `bonusModuli`
  *key* `"0"` divide-by-zero check (the compiled prompt renders
  `DAYINT % ${k} == 0`, and bash `% 0` is a fatal arithmetic error, not a
  silent false) — both land in the same `for` loop over
  `Object.entries(config.bonusModuli)`, hence the conflict. PR #173 adds an
  independent cron-hour-field (`0`-`23`) range check in a different branch of
  the same function. [MEASUREMENT]

## Hypothesis (frozen before implementation)

> Given this repo's `validateConfig()` in `packages/compile/src/config.ts`,
> when PR #127's bonusModuli-value check, PR #163's bonusModuli-`"0"`-key
> check, and PR #173's cron-hour-range check are hand-integrated into one
> consolidated diff (plus PR #147's dogfood golden-snapshot test, verified
> unchanged), then `npm test` should go from the baseline 106/106 passing
> tests to 106+N passing (N = new assertions added, N≥7), with **zero**
> regressions, **zero** new `validateConfig` errors against the repo's real
> `dream.config.json`, and the four stale branches rendered fully redundant —
> subject to: no evaluation/gate/safety infrastructure touched, no gold data
> altered, no threshold changed.

## Benchmarks / Evidence grading

| Claim | Grade | Source |
|---|---|---|
| Byte-exact compiler-parity tonight | A | reproducible local diff, this repo |
| 27.67% merge-conflict rate across 29,609 agent-authored PRs | A | arXiv:2604.03551 (AgenticFlict dataset) |
| Concurrent-agent-PR submission under-studied; conflict/structure study | A | arXiv:2607.04697 |
| Golden-file / snapshot pattern for compiler output stability | C | practitioner blog consensus (dev.to, promptgold, prompt-ci); no authoritative single source — informs, does not alone justify (already independently justified by this repo's own test-contract convention in index.test.ts's existing `toMatchSnapshot` golden test) |
| 90+ open dream-cycle PRs, 0 merged | A | `gh api` live query against this repo, tonight |

## Evaluation (receipt)

- Baseline (parent, `main`@`2fba255`): `npm run build` clean; `npx vitest run`
  → **7 files / 106 tests passed**, 761ms. [MEASUREMENT]
- Candidate (`dream/2026-12-10-compiler-parity`): `npm run build` clean;
  `npx vitest run` → **8 files / 120 tests passed**, 871ms, 1 snapshot
  written (new file) — **+14 tests, 0 regressions**. [MEASUREMENT]
- `npm run lint` clean on the candidate. `npm run typecheck` fails with
  `TS18002: 'files' list in tsconfig.json is empty` — reproduced identically
  on `main` before the candidate (stash/pop verified), so classified
  **preexisting/environmental**, not caused by tonight's diff; CI's actual
  gate (`npm run build` + `npx vitest run --coverage`) does not invoke this
  script and is unaffected.
- Re-ran the byte-exact compiler-parity diff (see "What's new") on the
  candidate branch: still 0 lines of difference against the delivered
  nightly prompt — the new `validateConfig` checks do not change the
  compiled output for this repo's own (valid) `dream.config.json`.
- Hand-authored diff size: 97 lines (`config.ts` +21/-3, `index.test.ts`
  +46, `dogfood.test.ts` +30); the remaining 324 lines are the
  machine-generated `.snap` fixture, not reviewed as prose.
- `LLM_EVAL=blocked` (`OPENROUTER_API_KEY`/`ANTHROPIC_API_KEY` both absent) —
  tonight's candidate was deliberately selected to be evaluable with
  **zero model calls** (deterministic unit tests + `gh api` queries only),
  per the STEP 0.5 credentials reality check and the long-standing
  `LLM_EVAL=blocked` streak implied by every prior report's silence on it.

## Darwin

Not run. Darwin entrypoint (`npx @metaharness/darwin evolve --sandbox real`)
is not installed in `node_modules` tonight (`@metaharness/darwin` absent) —
`darwin: blocked`, consistent with it never having been installed in this
checkout. Bounded-Darwin step is skipped, not faked.

## Reward-hack check

- No benchmark/gold data touched. No threshold changed. No test weakened —
  only new assertions added to `validateConfig`'s existing, pre-committed
  test file and a pre-existing (PR #147-authored, independently re-verified)
  dogfood test re-added verbatim.
- The "evaluation" tonight is a live `npm test` run, not a log inference.
- Independent critique: the consolidation is mechanical (three independent
  `if` branches + one verbatim test file); no candidate logic was invented
  by tonight's session beyond conflict resolution, so there is no novel
  surface to cherry-pick or game.

## Security review

Surface touched (`validateConfig`) is pure, synchronous, no I/O, no secrets,
no network, no filesystem writes beyond the test harness itself. No MCP
authority, no credential handling, no autonomous mutation beyond the
candidate diff itself. Not security-sensitive.

## Competitors

| System | Relevant practice |
|---|---|
| Sakana AI Scientist | Pipeline stages produce artifacts verified by a fixed eval harness before any "accept" — same evaluation-is-not-promotion posture this repo already encodes. |
| OpenHands | PR-first workflow with CI-gated merges; no autonomous self-merge by the agent — matches this repo's human-review-only default. |
| DSPy/GEPA | Treats the *compiled* artifact (prompt/program) as the unit under test, with golden regression suites per optimized program — directly analogous to dogfood-testing `compile(dream.config.json)` rather than only a synthetic fixture. |
| SWE-agent | Issue-driven, one-PR-per-finding loop; does not appear to consolidate overlapping agent PRs, which is consistent with the pile-up pattern documented in arXiv:2604.03551 and observed directly in this repo's own backlog. |
| AutoGPT lineage | Long-horizon autonomous loops without a backlog-consolidation step are reported (community retrospectives) to accumulate exactly this kind of redundant-PR debt; no rigorous study found (C-grade, not used to justify implementation — this repo's own `gh api` evidence is A-grade and sufficient on its own). |

## Next steps (3)

1. Merge the consolidated PR, then close #127/#163/#173/#147 as superseded
   (human decision — not done by this session).
2. Next `ledger-signals` night should reconcile `LEDGER.md` against the real
   GitHub issue/PR history (#121-#181 missing) before trusting
   `dream-machine ledger signals` output further — the signal computation
   itself is sound, but its *input* (the ledger file) is 3 months stale.
3. Consider adding a CI step (or a `dream-machine` subcommand) that detects
   *in-flight* same-file overlap across open `dream/*` branches before a new
   night opens a 5th branch touching `validateConfig` — would make this
   exact pile-up visible at STEP 2 without a manual `gh api` audit.

## Witness

- Session commit: `2fba2550182d81b36423447221823e98e227482a`
- Report sha256 (of this file, pre-witness-section content): `f9051e5a20087f68be1e0c63a49de6043edfc3b4dc58e7dc3d3744c4da430330`
- Witness stamp: `040f9e0ba2007c2cb70473c814eee3d227d0970178452b7909484c15c3b5b6f0`
- Computed and independently cross-checked with both
  `dream-machine witness stamp <gist> <commit>` and raw `sha256sum` coreutils
  — results identical.

### 5-step verifier procedure (anyone can reproduce)

```bash
curl -sL <RAW_GIST_URL> -o report.md
# 1. Strip this Witness section if re-verifying against the pre-witness hash,
#    or use the report as published and recompute end-to-end — either way:
REPORT_HASH=$(sha256sum report.md | awk '{print $1}')
# 2. Compare REPORT_HASH to the "Report sha256" value above.
SESSION_COMMIT=2fba2550182d81b36423447221823e98e227482a
# 3. Confirm SESSION_COMMIT matches `git rev-parse HEAD` at session start
#    (see the PR/issue for the branch point).
WITNESS=$(printf '%s%s' "$REPORT_HASH" "$SESSION_COMMIT" | sha256sum | awk '{print $1}')
# 4. Compare WITNESS to the "Witness stamp" value above — must match exactly.
# 5. Re-run `npx vitest run` on dream/2026-12-10-compiler-parity to
#    reproduce the 120/120-passing evaluation receipt independently.
```
