# Evaluation Adapters SOTA Report — 2026

**Dream Cycle 2026-12-27 · `LLM-Dev-Ops/agentics-dream-machine` · DEEP=evaluation-adapters · SCAN=flywheel,darwin**

## TL;DR

This repo's `dream.config.json` names `bench` and `darwin` as real evaluator
entrypoints but has never configured `flywheel`, even though README.md and
ADR-0001 name `@metaharness/flywheel` as the designated STEP 13-14
promotion-gate / evidence-retention backend. Tonight's candidate closes that
gap with the *correct* dispatch form — `npx metaharness flywheel`, via the
sibling host CLI — after confirming live that the scoped package
`npx @metaharness/flywheel ...` is not independently invocable at all (no
`bin` field; npm exits 1 with "could not determine executable to run").
`verify-entrypoints` now classifies all three configured entrypoints `live`.
Grade A (reproduced live, twice, in this session) — no fabricated output.

## What's new

- `@metaharness/flywheel` 0.1.15 ships `./cli` as a package export subpath
  (`dist/cli.js`, exporting `dispatch(sub, args)`) but **no `bin` field**, so
  neither `npx @metaharness/flywheel` nor `node node_modules/@metaharness/flywheel/dist/cli.js`
  does anything useful — the latter silently exits 0 with zero output,
  because `cli.js` only exports `dispatch()` for a host to call; nothing in
  the module invokes it at the top level.
- The working path is the sibling `metaharness` host CLI's subcommand
  dispatch: `npx metaharness flywheel` prints the real usage banner
  (`run`/`replay`/`graph`/`analyze`), confirmed live, exit 0, non-empty
  output — this is the form that should go in `evaluatorEntrypoints.flywheel`.
- This is the same *family* of footgun ADR-0002 found for `redblue` on
  2026-08-13 (an entrypoint that looks wired but isn't reachable the way a
  naive config would invoke it) — but a different mechanism: redblue's own
  bin silently no-ops via the `import.meta.url` isMain idiom through npx's
  symlink; flywheel's scoped package has no bin at all, so the broken form
  fails *loudly* (exit 1), which `classifyEntrypointResult` already handles
  correctly as `blocked`, not `suspicious-silent`.

## Competitors (grade B/C, context only — no direct prior art for this exact bug)

| System | Relevance |
|---|---|
| Sakana AI Scientist | Multi-phase agentic research loop; no public CLI-dispatch/promotion-gate parity issue found (grade C, no direct source). |
| Darwin Gödel Machine (Sakana + UBC) | Self-modification + evaluation + selection + archiving loop; SWE-bench 20%→50%, just behind OpenHands+CodeAct v2.1 (51%). Conceptually the nearest analogue to this repo's own "lineage" promotion-gate model (grade B, per public coverage). |
| OpenHands + CodeAct v2.1 | Current best open agent on SWE-bench per the same source (grade B). |
| GEPA (ICLR 2026 Oral) / DSPy | Reflective prompt optimizer with DSPy/MLflow adapters — same "adapter" pattern class as tonight's finding, different domain (prompt optimization, not CLI dispatch) (grade B). |
| ASI-EVOLVE | Agentic AI-for-AI research framework reported to outpace OpenEvolve/GEPA per its own abstract (grade C, single-source/self-reported). |

None of the above describe a CLI-dispatch/bin-resolution adapter bug; this
finding is original engineering observation from this session, not literature
replication.

## Hypothesis (frozen before implementation)

> Given this repo's `dream.config.json` omits `evaluatorEntrypoints.flywheel`
> despite README/ADR-0001 naming `@metaharness/flywheel` as the STEP 13-14
> promotion-gate backend, when `flywheel` is set to `npx metaharness flywheel`
> (the real host-CLI dispatch form, not the unexecutable scoped-package
> form), then `verify-entrypoints dream.config.json` should classify the new
> entry `live` via the existing generic `classifyConfiguredEntrypoints`
> machinery (ADR-0002) with zero source-code changes to the classifier —
> relative to the baseline where `flywheel` is absent from `verify-entrypoints`
> output entirely — subject to: zero regressions in the existing test suite,
> lint/build staying clean, and the broken-vs-correct invocation distinction
> demonstrated with real captured output, not asserted from memory.

## Benchmarks / Evaluation

Real evaluator: `npm test` (vitest, no mocks) + live invocation of the
installed `metaharness` / `@metaharness/flywheel` packages (not mocked).
`LLM_EVAL=blocked` — no `OPENROUTER_API_KEY` this session; candidate needed no
model calls.

| | Baseline (`main@2fba255`) | Candidate |
|---|---|---|
| `verify-entrypoints dream.config.json` | `bench: live`, `darwin: live` (2 entries; `flywheel` absent) | `bench: live`, `darwin: live`, `flywheel: live` (3/3) |
| `npx metaharness flywheel` (real, live) | n/a (unconfigured) | exit 0, usage banner, non-empty stdout → classifies `live` |
| `npx @metaharness/flywheel` (scoped package direct) | n/a | exit 1, `npm error could not determine executable to run` → correctly classifies `blocked`, not silent |
| `node .../@metaharness/flywheel/dist/cli.js` (direct require of the lib) | n/a | exit 0, **zero stdout/stderr** — would classify `suspicious-silent` if ever misconfigured this way; documented as a trap to avoid |
| Full test suite | 106/106 | **110/110** (+4 new, 0 regressions) |
| Lint / build | clean | clean |

All reproduced fresh and independently tonight, in this session, against the
real published packages — not copied from a prior report.

## Darwin Lineage

Not run. No fitness landscape to search for a one-site, binary-correct config
wiring fix (same justification as the 2026-12-17 autoMergeLabel candidate,
PR #198). Bounded Darwin is reserved for genuinely tunable/continuous
candidates.

## Witness

`GIST=LOCAL` tonight — gist writes are blocked by this session's network
proxy ("Gist writes are not permitted through this proxy", HTTP 403 from the
GitHub API). This exact file is committed instead at
`docs/dream-cycle/2026-12-27-evaluation-adapters-report.md` on branch
`dream/2026-12-27-evaluation-adapters`, and is the artifact of record the
witness binds to. `session_commit = 2fba2550182d81b36423447221823e98e227482a`
(the parent commit this session ran against). The report sha256 and witness
stamp are computed over the exact git blob of that committed file and
recorded in the Dream Cycle issue and the ledger row for this night (not
embedded here, to avoid the self-reference a hash-of-this-file-containing-
its-own-hash would require).

Reproduce (5 steps, coreutils only, once the committed file is pushed):

```bash
git show <this-branch>:docs/dream-cycle/2026-12-27-evaluation-adapters-report.md > report.md
REPORT_HASH=$(sha256sum report.md | awk '{print $1}')
SESSION_COMMIT=2fba2550182d81b36423447221823e98e227482a
printf "%s%s" "$REPORT_HASH" "$SESSION_COMMIT" | sha256sum | awk '{print $1}'
# ^ this value MUST equal the WITNESS recorded in the issue / ledger row
```

## 3 concrete next steps

1. **Give the flywheel entrypoint something real to evaluate.** `npx metaharness flywheel` alone only confirms liveness (prints usage); a future night should author a minimal `FlywheelConfig` module (proposer/evaluator/suites) so `flywheel run <config.mjs>` can actually produce a signed receipt/lineage bundle for this repo's own candidate evaluation step, replacing the hand-rolled prose evidence classification every dream-cycle night currently does in STEP 13-14.
2. **Pin all three `npx @metaharness/*`-family entrypoints to exact versions.** `darwin` and now `flywheel`'s correct form are both unpinned; this is the same class of supply-chain concern already raised for `darwin` on 2026-12-23 (PR #209/#210) and not yet merged — do not re-propose a 3rd/4th time; wait for that PR or consolidate once, covering all entrypoints together.
3. **Do not re-litigate the darwin `<repo>` positional-argument bug or the `autoMergeLabel` prompt-wiring fix.** Both are independently rediscovered ≥2 times already (darwin: ≥4 times — PRs referenced as #18/#149/#157/#169/#176/#177/#207/#208; autoMergeLabel: PR #197/#198) and sit unmerged in the 96-open/2-merged PR backlog. Tonight deliberately rotated to a fresh angle within the same DEEP surface instead of adding a 3rd/5th duplicate.
