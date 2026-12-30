# Compiler-Parity SOTA Report — 2026-12-30

## TL;DR

Tonight's slot (`DAYINT % 5 == 0`) is `DEEP=compiler-parity`, `SCAN=config-schema,golden-snapshots`.
I verified, byte-for-byte, that `@dream-machine/compile` compiling this repo's
own `dream.config.json` reproduces tonight's actual fired scheduler prompt
exactly — zero drift. That is a genuine positive measurement, not an assumption.
But nothing in the committed test suite checks this: `packages/compile`'s 19
tests cover a synthetic `metaharness` fixture only. I closed that gap with a
small, additive, no-model-call regression test suite (7 new tests + 1 golden
snapshot) against this repo's real config, so future drift between
`dream.config.json` and the compiled routine — from either side — fails CI
instead of waiting for a human to notice at 9am UTC.

## What's new

- `ADR-0001` already flagged the underlying hazard: before the engine existed,
  two hand-maintained prompt twins (`ruvnet/ruflo`, `ruvnet/metaharness`) could
  "drift; the header rule makes drift a reviewable defect but cannot
  mechanically prevent it." The engine fixed that for *other* targets by
  making the prompt a compiler output. It never added a test that this
  repo's *own* authoritative config does the same for itself.
- This is the first dream-cycle night to compare a live fired prompt against
  `compile(dream.config.json)` and record the diff as evidence, rather than
  only exercising the compiler via a synthetic fixture.

## Competitors (background, graded)

| System | Relevant practice | Does it check config→prompt/behavior drift mechanically? | Grade |
| --- | --- | --- | --- |
| Sakana AI Scientist (v1/v2) | Paper pipeline strongly dependent on seed templates/config; independent reproduction (Uni. Siegen) documents pipeline's dependence on prompts/config but found no automated drift gate; template dependence listed as a known limitation. | No — self-review only, not CI-mechanical. | C (single-source reproduction report) |
| General LLM-ops practice (Statsig, AgentSnap-style write-ups) | "Freeze inputs, pin a prompt hash; if the hash mismatches, fail before grading." Trace-level diffing against a frozen golden set. | Partially — hash-pinning is the same idea as this repo's golden-snapshot, but community practice pins a *hash*, this repo snapshots the *literal compiled text*, which is stronger (any byte changes, not just a mismatch, are visible in the diff). | B (cross-checked across multiple community sources) |
| OpenHands / SWE-agent / AutoGPT lineage | No public evidence found tonight of a config-compiler model (these systems take a task prompt directly, not a per-repo declarative config compiled into one); not directly comparable to this repo's prompt-as-compiler-output architecture. | N/A | — |
| DSPy/GEPA | Optimizes prompts *as programs* with versioned signatures, which is closer in spirit (prompt = compiled artifact of a declarative spec) but optimizes content, not a fixed per-target template; no evidence found tonight of a "does compiled output match the config" regression gate. | Conceptually adjacent, not evidenced | C (background knowledge, not re-verified tonight) |

Net: this repo's own golden-snapshot-of-the-real-config approach is at least as
strong as documented community practice (hash-pin) and is the one genuinely
novel-to-this-repo closing move available tonight without any model call.

## Hypothesis (frozen before evaluation)

> Given the compiled nightly routine prompt for `LLM-Dev-Ops/agentics-dream-machine`,
> when `packages/compile`'s test suite is extended with a case that loads this
> repo's own `dream.config.json`, compiles it, and golden-snapshots +
> structurally asserts the output, then a future edit to `dream.config.json`
> or to `@dream-machine/compile` that silently breaks compiler-parity for the
> authoritative target should be caught by `npm test` in CI — relative to the
> current baseline, where no such test exists — subject to: zero regressions
> in the existing 106 tests, no change to any existing assertion or snapshot,
> and the new test must not itself encode a result that wasn't independently
> verified against the real fired prompt.

## Evaluation receipt

- **Parent-truth check (independent of the candidate, done first):**
  `compile(dream.config.json)` via both the library (`node -e` against
  `packages/compile/dist/index.js`) and the CLI (`dream-machine compile
  dream.config.json`) were diffed against the verbatim text of tonight's fired
  scheduler prompt (saved to a file before any repo code ran).
  `diff` exit code: `0` (library path, byte-identical). CLI path differs only
  by a trailing newline that `sink.log` appends — not a parity bug.
- **Baseline (parent, before candidate):** `npm test --silent` →
  `7 test files passed, 106 tests passed`, 0 failures. (`npm run build`,
  `npm ci` both clean; `npm run lint` clean; `npm run typecheck` has one
  pre-existing, unrelated failure — root `tsconfig.json`'s `files: []` — present
  on the parent commit `2fba255` before any candidate change, confirmed via
  `git stash`.)
- **Candidate:** added `describe("compiler-parity: this repo's own
  dream.config.json", ...)` to `packages/compile/src/index.test.ts` (7 cases:
  valid-config, determinism, repo/cron injection, slot/scan presence, every
  pipeline-step marker, load-bearing invariants verbatim, one golden
  snapshot) + 7 lines of setup that `readFileSync`s the real
  `dream.config.json`. No existing test, assertion, or snapshot touched.
- **Candidate evaluation:** `npm test --silent` → `7 test files passed, 113
  tests passed` (106 → 113, +7, 0 regressions, 0 failures). Second run
  confirms the new snapshot is stable (no re-write). `npm run lint` clean.
  `npm run typecheck`: same single pre-existing failure, unchanged.
- **Significance:** deterministic, not statistical — exact test-count delta
  and an exact-match diff against ground truth. No sampling, no variance.

## Darwin results

Not run. Bounded Darwin generational search is for optimizing a parameterized
candidate against a fitness function; tonight's candidate is a direct,
one-shot regression-test addition with no tunable parameter to evolve, so a
generational search has no object to search over. Recorded as N/A rather than
skipped silently.

## Evidence (classified)

- OBSERVATION: `compile(dream.config.json)` library output is byte-identical
  to tonight's fired prompt (`diff` exit 0).
- MEASUREMENT: `npm test` 106 → 113 tests, 0 regressions, 0 failures, stable
  snapshot on re-run.
- MEASUREMENT: `npm run lint` clean before and after; `npm run typecheck`
  pre-existing failure unchanged before and after (confirmed via `git stash`).
- INFERENCE: closing this test-coverage gap reduces the risk class ADR-0001
  named (hand-maintained-twin drift) specifically for the one target this
  compiler cannot currently self-check in CI.
- DECISION: ACCEPT-recommend (see Recommendation). No REJECTION filed.

## Reward-hack check (independent critic pass)

Critic questions applied against the candidate:
- Weakened the benchmark? No — zero existing assertions/snapshots changed.
- Altered gold answers? No — no fixture/corpus files touched.
- Cherry-picked? No — the new test asserts the *same* structural-completeness
  contract ADR-0001 §5.1 already requires of the synthetic fixture, applied to
  the real config; it does not invent a looser bar.
- Exploited the evaluator? No — `npm test` is the real, unmodified evaluator;
  no custom runner, no result inference from logs.
- Hid cost? No — build/lint/typecheck/test all run and reported, including
  the one pre-existing unrelated typecheck failure.
- Touched a threshold? No threshold exists in this surface.
- Relied on an undocumented cache? No — `npm ci` ran fresh; test run twice to
  confirm determinism.
Verdict: reward_hack_clear = true.

## Security review

No security-sensitive surface touched: pure test-file addition, reads a file
already committed to the repo (`dream.config.json`), no new dependency, no
network call, no credential, no change to CI workflows, MCP config, or
evaluator entrypoints. Least-privilege: n/a (no privilege requested).

## Scan findings

**config-schema** — `validateConfig`/`withDefaults` (`packages/compile/src/config.ts`)
already validate `repo`, `cron` (incl. the ≥1h floor), `slots`, and
`bonusModuli` keys, but do not validate `labels`, `branchPrefix`, or
`evaluatorEntrypoints` value shapes (e.g. a non-string command would pass
silently until `compile()`'s string interpolation). Not fixed tonight (would
be a second conceptual change); filed as a candidate for a future scan night.

**golden-snapshots** — before tonight, the only golden snapshot
(`packages/compile/src/__snapshots__/index.test.ts.snap`) covered the
synthetic `metaharness` fixture. Tonight adds the first golden snapshot of
this repo's own live config. No other package (`ledger`, `witness`, `cli`,
`schedule`, `memory`) uses snapshot testing — they rely on exact-value
assertions, which is appropriate for their smaller structured outputs and is
not a gap.

## Competitors

See table above.

## Gist

Local only tonight (see FALLBACK note below) — this file is the gist content;
no `gh gist create` was attempted because gist creation is unauthenticated-by-default
in this session and not required by the candidate. GIST_URL=LOCAL.

## Witness

`dream-machine witness stamp` hashes this exact file's raw bytes, so (per the
2026-08-13 / 2026-09-08 reports' convention) the stamp cannot be written
*inside* the file it stamps. The committed copy at
`docs/dream-cycle/2026-12-30-compiler-parity-report.md` is the frozen, hashed
artifact; this section is filled in immediately before that file is
committed, over content identical up to this point. Anyone can independently
reproduce it:

```bash
REPORT_HASH=$(sha256sum docs/dream-cycle/2026-12-30-compiler-parity-report.md | awk '{print $1}')
printf '%s%s' "$REPORT_HASH" "$SESSION_COMMIT" | sha256sum | awk '{print $1}'
# must equal the WITNESS value published in the PR body and LEDGER.md
```

`SESSION_COMMIT = 2fba2550182d81b36423447221823e98e227482a` (repo HEAD at the
start of tonight's session, before this candidate's changes). REPORT_HASH and
WITNESS are published in the PR body and the `LEDGER.md` row, both pointing
back at this file by path and session commit.

## Recommendation

ACCEPT (recommend human review/merge). Clean, reproducible, zero-regression,
additive test coverage that closes a real, previously-flagged (ADR-0001)
drift-detection gap for the one target config this compiler cannot otherwise
check itself against in CI. Candidate is <40 changed lines, single conceptual
change, no infra/gate/threshold touched.

### Sources consulted (background grading, B/C only — not load-bearing for the
### ACCEPT verdict, which rests entirely on the reproducible diff + test counts above)

- https://dev.to/novaelvaris/the-prompt-regression-test-stop-breaking-your-ai-workflow-by-accident-2lbg
- https://statsig.com/perspectives/slug-prompt-regression-testing
- https://dev.to/mukundakatta/snapshot-tests-caught-a-regression-in-my-agent-that-the-unit-tests-missed-4amk
- https://isg.beel.org/wp-content/uploads/2025/07/AI-Scientist-in-Practice-Reproducing-and-Evaluating-Autonomous.pdf
- https://bhanneke.github.io/RISE/projects/sakana-ai-scientist/
