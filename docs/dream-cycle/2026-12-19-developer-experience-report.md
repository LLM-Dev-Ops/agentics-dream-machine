# Developer Experience (CLI/TUI) SOTA Report — 2026

**Repo:** `LLM-Dev-Ops/agentics-dream-machine` · **Date:** 2026-12-19 · **Slot:** 4 (DEEP=developer-experience, SCAN=cli,tui)

## TL;DR

The Dream Machine's own `dream-machine tui --no-color` flag — the documented escape
hatch for piping the dashboard into logs, CI artifacts, or non-ANSI terminals — does
not do what it promises. `renderDashboard()`'s `verdictColor()` helper reads colors
from the module-level, always-colored `C` palette instead of the theme-aware `c`
binding that `--no-color` swaps to a no-op proxy. Every row with a verdict leaks raw
ANSI escape bytes into "plain" output. Fixed with a 10-line diff (thread the local
`c` into `verdictColor`) plus a new `tui.test.ts` — the file had **zero** test
coverage before tonight, across a package where every sibling module is tested.

## What's new tonight

- First-ever test file for `packages/cli/src/tui.ts` (104 LOC, dependency-free ANSI
  renderer used by every operator inspecting ledger history). It was the one
  untested surface in an otherwise fully-tested workspace (106/106 tests, 7/7 files).
- A real, currently-live bug, reproduced against the repo's own production
  `docs/dream-cycle/LEDGER.md` (not a synthetic fixture): `dream-machine tui
  --no-color --path docs/dream-cycle/LEDGER.md` emits 7 raw ESC bytes, one per
  ledger row — because every row has a `Verdict` cell.
- Two adjacent, **not implemented tonight**, scan findings (see Recommendation):
  (a) `learningSignals()` is called from the TUI with no `mergedPrNumbers`, so
  `zeroMergeStreak` is mathematically always `true` whenever any PR number exists in
  the window — the "⚠ zero merges" signal can never report otherwise from the TUI,
  independent of real GitHub state; (b) the CLI has no `NO_COLOR` env var or
  `isTTY` auto-detection — only the explicit `--no-color` flag disables color, so
  `dream-machine tui > out.log` embeds escapes by default.

## Competitor / prior-art scan (grade noted per claim)

| Project | Color/no-color handling | Grade |
| --- | --- | --- |
| no-color.org (community standard) | `NO_COLOR` env var, any value, must suppress color add-by-default; explicit `--no-color`/`--color` flags should take precedence over env vars; NO_COLOR is a color switch, not a general ANSI stripper, and is orthogonal to TTY detection | A — official spec |
| GitHub CLI (`gh`) | Documented accessibility work aligns its palette to the user's terminal config so `NO_COLOR`/terminal prefs are respected end-to-end | B — vendor engineering blog, not independently reproduced tonight |
| OpenHands CLI | No official documentation found describing `NO_COLOR`/non-TTY handling; the only color-constant code found was an unofficial third-party mirror, discounted | C — single/no source, informational only |
| Rust CLI ecosystem pattern (`flodl-cli`, `teamctl`, observed via docs.rs) | Common precedence: explicit flag > `NO_COLOR`/`FORCE_COLOR` env > TTY detection | B — cross-checked across multiple independent crates |
| Sakana AI Scientist / DSPy-GEPA / SWE-agent / AutoGPT lineage | No CLI dashboard color-handling claims found; out of scope for tonight's evidence (not reproducible, not graded) | — not graded, not used to justify the candidate |

No C-grade or ungraded claim above was used to justify tonight's implementation —
the candidate is justified entirely by the A-grade correctness contract
(`--no-color` must suppress color) and a direct, reproduced measurement against
this repo's own evaluator and corpus.

## Frozen hypothesis (frozen before implementation)

> Given the `dream-machine tui` command run against any ledger with ≥1 row, when
> `--no-color` is passed, then the rendered output should contain **zero** ANSI
> escape sequences (`\x1b[`), relative to the current baseline where the verdict
> cell always emits color regardless of the flag, subject to: all other visible
> dashboard content (text, spacing, box-drawing) must stay byte-identical between
> the colored and no-color renders once ANSI is stripped from the former, and the
> full `npm test` suite stays green with zero regressions.

## Evaluation receipt (real evaluator: `npm test`, real corpus: this repo's own
`docs/dream-cycle/LEDGER.md`)

- **Baseline (parent, commit `2fba255`):** `npm test` → 7 files, **106/106** passed.
  `node packages/cli/dist/bin.js tui --no-color --path docs/dream-cycle/LEDGER.md`
  → **7** raw ESC byte occurrences (measured, not inferred — `grep`/byte-count on the
  actual stdout).
- **Candidate (this branch):** `npm test` → 8 files, **113/113** passed (same 106
  baseline tests, +7 new `tui.test.ts` tests, 0 regressions, 0 skips, 0 weakened
  assertions). Same command against the same real ledger →
  **0** raw ESC byte occurrences.
- **Regression check:** `tui --path LEDGER.md` (colored) with ANSI stripped by a
  plain regex, diffed byte-for-byte against `tui --no-color --path LEDGER.md` →
  **identical** — the fix removes color only, no visible-content drift.
- LLM_EVAL: **blocked** (no `OPENROUTER_API_KEY`/model-calling credentials in this
  environment) — candidate selection was deliberately biased to a no-model-call,
  deterministic surface for this reason, consistent with the ledger's own
  2026-09-08 note that this repo has no redblue key configured either.
- Darwin: **not available** (`npx @metaharness/darwin` has no network access to
  install in this sandbox; recorded as a degradation, not a stop condition — bounded
  Darwin was skipped tonight).

## Evidence classification

- MEASUREMENT: baseline 7-ESC-byte leak against the real ledger; candidate 0-byte
  result; 106→113 passing tests; stripped-colored-vs-no-color byte diff is empty.
- OBSERVATION: `tui.ts` had no dedicated test file prior to tonight; `verdictColor`
  was the only function in the file reading the module-level `C` instead of the
  noColor-aware `c`.
- INFERENCE: the `zeroMergeStreak`-always-true behavior and missing `NO_COLOR`/TTY
  detection are real design gaps but their fix would need either real GitHub merge
  data wired into the TUI or a larger flag/env-precedence redesign — both out of
  tonight's <300-line, one-conceptual-change budget. Recorded as next steps, not
  implemented, not treated as measured.
- DECISION: ship the `verdictColor` fix + regression tests; do not touch
  `zeroMergeStreak`, env-var detection, or any evaluator/gate/threshold.

## Reward-hack / gaming check (independent self-critique)

- Benchmark/gold data: no test fixtures, gold answers, or thresholds were edited —
  only one new test file added and one existing non-test file changed.
- Cherry-picking: the corpus used is the repo's own live `LEDGER.md`, not a
  constructed best-case fixture; the regression test suite additionally covers a
  synthetic 3-row ledger exercising ACCEPT/REJECT/INCONCLUSIVE together.
- Evaluator exploitation: none — `npm test` (vitest) run unmodified, same command
  as `dream.config.json`'s `bench` entrypoint.
- Hidden cost: none; the diff is 10 lines in `tui.ts` plus a new test file.
- Threshold/gate/security-boundary changes: none.
- Verdict: **clear**.

## Security review

Change is confined to a local, dependency-free terminal-rendering function with no
network, filesystem, credential, or MCP/tool-authority surface. No prompt-injection,
supply-chain, or privilege-boundary relevance. **Not security-sensitive.**

## Recommendation (3 concrete next steps)

1. Wire real GitHub merged-PR state into `learningSignals()`'s `mergedPrNumbers` at
   the TUI call site (`packages/cli/src/index.ts`'s `tui` case) so `zeroMergeStreak`
   reflects actual merge history instead of being vacuously true whenever a PR
   number exists in the window.
2. Add `NO_COLOR`/`FORCE_COLOR` env-var and `process.stdout.isTTY` auto-detection
   to the `tui` command (precedence: explicit `--no-color`/`--color` flag > env
   vars > TTY check), per the A-grade no-color.org convention.
3. Audit `pad()` for ANSI-aware truncation: it slices the raw (possibly
   ANSI-embedded) string when `clean.length > n`, which is currently never
   triggered by `statLine`/`sigLine`/`row` on real data (`row`'s clean length is
   always exactly 76 by construction; `sigLine` could theoretically exceed the box
   width if 3+ learning-signal warnings fire simultaneously with a long
   `duplicateDirections` count) but is latent and should get an explicit test
   before it is next touched.

## Witness

- Session commit (parent, pre-fix): `2fba2550182d81b36423447221823e98e227482a`
- Report sha256: `1c6ff0a522be26e8632a766f2e874ed033dc61b6f5555bba5f0a00c6beb0faf0`
- Witness stamp: `d3482fc4d44e8a4a838146b01a12f59cde89840f3044dad6a4649440ef01fcab`

Verification procedure (reproduce independently, coreutils only):
1. `git checkout 2fba2550182d81b36423447221823e98e227482a`
2. `sha256sum <this-file>` → must equal `1c6ff0a522be26e8632a766f2e874ed033dc61b6f5555bba5f0a00c6beb0faf0`.
3. `printf '%s%s' "1c6ff0a522be26e8632a766f2e874ed033dc61b6f5555bba5f0a00c6beb0faf0" "2fba2550182d81b36423447221823e98e227482a" | sha256sum` → must equal `d3482fc4d44e8a4a838146b01a12f59cde89840f3044dad6a4649440ef01fcab`.
4. `npm ci && npm run build && npm test` on the parent commit → 106/106 passing,
   and `node packages/cli/dist/bin.js tui --no-color --path docs/dream-cycle/LEDGER.md | grep -c $'\x1b\['` → `7`.
5. Check out branch `dream/2026-12-19-developer-experience`, repeat step 4's
   commands → 113/113 passing, ESC-byte count → `0`.
