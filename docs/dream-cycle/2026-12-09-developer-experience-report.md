# Developer Experience SOTA Report — 2026

> Dream Cycle 2026-12-09 · repo `LLM-Dev-Ops/agentics-dream-machine` · session commit `2fba2550182d81b36423447221823e98e227482a`
> DEEP=developer-experience · SCAN=cli,tui · SLOT=4

## TL;DR

The dream-machine CLI's `tui` dashboard command only suppressed ANSI color
when a caller remembered to pass `--no-color` by hand. It ignored the
`NO_COLOR` environment-variable convention and did not detect a non-TTY
stdout, so piping `tui` output to a log file, CI artifact, or `less`
embedded raw escape codes by default. Worse: even the existing explicit
`--no-color` flag was only partially honored — a pre-existing bug in
`verdictColor()` leaked a raw ANSI color-start code (no matching reset) for
every verdict column regardless of the flag. Both are fixed in one small,
fully-tested, zero-regression candidate (71 lines, 4 files).

## What's new

- Added `NO_COLOR` (https://no-color.org — presence of the variable, any
  value, disables color) and non-TTY stdout auto-detection to `dream-machine
  tui`, with explicit `--color` / `--no-color` flags retaining override
  precedence in both directions.
- Discovered and fixed a pre-existing, undetected bug: `verdictColor()` in
  `packages/cli/src/tui.ts` read the always-colored module-level palette
  instead of the no-color-aware one threaded through the rest of
  `renderDashboard`, so `--no-color` never fully suppressed color.
- Added 6 unit tests covering all four quadrants of (TTY × NO_COLOR) plus
  both explicit-flag overrides and the verdict-column regression.

## Competitor / prior-art scan (graded)

| Source | Grade | Claim |
|---|---|---|
| [no-color.org](https://www.no-color.org) | A (official spec) | "Command-line software ... should check for a `NO_COLOR` environment variable that, if present (regardless of its value), prevents the addition of ANSI color." |
| [CMake 4.1 `NO_COLOR` docs](https://cmake.org/cmake/help/v4.1/envvar/NO_COLOR.html) | A (official, independent adopter) | Confirms `NO_COLOR` as "a common convention among command-line tools in general"; `NO_COLOR` takes precedence over `CLICOLOR`/`CLICOLOR_FORCE`. |
| Cursor community forum, agent-terminal `FORCE_COLOR` report | B (practitioner report, cross-checked against chalk/Node semantics) | `FORCE_COLOR=0` is ambiguous across tools (some treat any-set as force-on); this candidate deliberately does **not** implement `FORCE_COLOR` to avoid that ambiguity — `--color` is the unambiguous override instead. |
| `fastapi-output` Rust crate, `detection.rs` | B (OSS implementation, cross-checked) | Established pattern: explicit override > `NO_COLOR`/CI-env detection > TTY check > default-on. This candidate's `resolveNoColor` precedence mirrors that order. |
| AWS `agentcore-cli` GitHub issue #949 | B (real issue, single source) | TUI hangs/misbehavior can come from **stdin** not being a TTY, not just stdout — noted as a related-but-out-of-scope gotcha; this candidate only gates stdout color, does not touch stdin handling. |
| OpenHands CLI README | C (vendor docs, single source) | Ships separate interactive-TUI / headless / browser modes rather than auto-detecting within one mode — a heavier-weight pattern than this repo needs for a read-only dashboard command. |

No C-grade claim was used to justify implementation on its own; the core
behavior (NO_COLOR + TTY detection, explicit-flag precedence) is grounded in
the A-grade official spec and corroborated by an independent A-grade adopter
(CMake) and a B-grade reference implementation pattern.

## Frozen hypothesis (recorded before evaluation began)

> Given the `dream-machine tui` command, when ANSI-color gating is extended
> from "only an explicit `--no-color` flag" to "explicit `--color`/`--no-color`
> flag, else `NO_COLOR` env presence, else non-TTY stdout, else color-on",
> then piping `tui` output to a non-terminal consumer with no flags should
> emit zero ANSI escape sequences, while an interactive TTY with no flags
> continues to render color exactly as before, and `--color`/`--no-color`
> continue to force the respective behavior regardless of environment —
> subject to: all 106 pre-existing tests stay green, no new test flakiness,
> and no change to any evaluation/gate/safety file.

## Evaluation receipt (real, reproduced independently by a separate critic agent)

- **Baseline** (parent commit `2fba255`, `git stash`): `npm test --silent` → **106/106 passed**, 7 test files.
- **Candidate** (working tree, diff applied, `npm run build` clean): `npm test --silent` → **112/112 passed**, 7 test files (+6 new, 0 regressions).
- `npm run lint` → clean on candidate.
- `npm run typecheck` → identical pre-existing, unrelated `tsconfig.json` "files list is empty" error on **both** baseline and candidate (confirmed via `git log -1 -- tsconfig.json` pointing to an older, unrelated commit `8dce43e`) — not a regression.
- Manual smoke test: `node packages/cli/dist/bin.js tui --path docs/dream-cycle/LEDGER.md` piped to a file → **0** bytes matching `\x1b[`. Same invocation + `--color` → **17** matching lines (color forced on as designed).
- Independent critic reproduced every number above verbatim in a separate pass, including rebuilding a throwaway test against the *stashed-out* parent commit to confirm the pre-existing `verdictColor` bug fails the same assertion at baseline, independent of this candidate's own narrative.

## Darwin (bounded evolution) — not run, reasoned explicitly

`verify-entrypoints dream.config.json` classifies both `bench` (`npm test`)
and `darwin` (`npx @metaharness/darwin evolve --sandbox real`) as **live**
(exit 0, non-silent). Bounded Darwin was **deliberately not invoked**: this
candidate is a deterministic, single-conceptual-change correctness fix with
a binary fitness signal (tests pass + ANSI-leak byte count), not a
tunable-parameter search problem — the NO_COLOR/TTY precedence order is
dictated by the external spec, not something a mutation search should be
exploring. Running Darwin here would be evaluation theater rather than
evidence, so it was skipped and that reasoning is recorded rather than
fabricating a lineage.

## Evidence classification

- OBSERVATION: `verdictColor()` reads `C` not `c` (packages/cli/src/tui.ts, pre-candidate).
- MEASUREMENT: baseline 106/106, candidate 112/112, 0 ANSI bytes piped / 17 with `--color`, lint clean, typecheck delta = 0 (both independently reproduced).
- INFERENCE: the NO_COLOR/isTTY precedence order matches the A-grade no-color.org spec and the CMake adopter's precedence rules.
- DECISION: ship as a draft PR for human review; do not self-promote.
- REJECTION: none for this candidate (see ledger learning-signal note below for an off-slot candidate considered and not selected: a ledger cross-repo issue/PR-reference integrity check, scored lower on fit because it belongs to the `ledger-signals` surface, not tonight's `developer-experience` slot).

## Reward-hack check (independent critic)

No benchmark/gate/threshold/gold-data file touched (`git diff --name-only` confirmed, zero matches for bench/gate/threshold/gold/safety/darwin/witness paths). Tests cover both directions symmetrically; no cherry-picked favorable case; no hidden regression; no undocumented cache dependency. One disclosed nit: the diff bundles the new NO_COLOR/TTY feature with the adjacent pre-existing-bug fix it needed to pass its own regression test — disclosed explicitly here and in the PR, not hidden.

## Security review

No security-sensitive surface: only reads of `process.stdout.isTTY` (read-only Node API) and `process.env.NO_COLOR` (presence/value only, no execution, no path/credential handling). No new dependency, no filesystem/network scope change, no change to tool/MCP authority, no evaluation/gate/safety file touched.

## Next steps

1. Human review of the draft PR (small, 71-line diff).
2. If accepted upstream, consider auditing other CLI commands for the same "palette captured at module scope vs. threaded per-call" bug class — a one-time grep (`grep -n "C\\."` outside `tui.ts`) found none today, but it is a pattern worth a standing lint rule if a second colorized command is ever added.
3. The off-slot ledger-integrity finding (rows 2–6 of `docs/dream-cycle/LEDGER.md` reference issue/PR numbers that do not resolve in this repo — likely a lineage break from an org transfer) is **not** addressed tonight; it fits the `ledger-signals` DEEP slot (next due per the 5-slot rotation) and is flagged here so it isn't rediscovered from scratch.

## Witness

```text
session_commit : 2fba2550182d81b36423447221823e98e227482a
report_sha256  : 49c0b9286148364ad3940a9de8370294051c87d26bd0aac6cc55f806f3863c33
witness        : 9d3dc7bcf63b232ff02f6bd9512b11358151c401e70ccfec33763336d945825f
```

Computed with `dream-machine witness stamp`, equivalent to:

```bash
REPORT_HASH=$(sha256sum report.md | awk '{print $1}')
printf '%s%s' "$REPORT_HASH" "$SESSION_COMMIT" | sha256sum | awk '{print $1}'
```

**5-step verifier anyone can reproduce:**
1. Fetch this report's raw text (the raw gist URL) to `report.md`.
2. `REPORT_HASH=$(sha256sum report.md | awk '{print $1}')` — must equal the `report_sha256` above.
3. `SESSION_COMMIT=2fba2550182d81b36423447221823e98e227482a`
4. `printf '%s%s' "$REPORT_HASH" "$SESSION_COMMIT" | sha256sum | awk '{print $1}'`
5. The result must equal the `witness` value above — if it does, this report is cryptographically bound to the exact session commit it claims.
