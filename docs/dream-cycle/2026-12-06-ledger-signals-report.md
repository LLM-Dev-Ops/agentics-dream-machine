# Ledger Write-Time Validation SOTA Report — 2026

## TL;DR

`dream-machine ledger append` — the only code path that writes the Dream
Machine's durable cross-night memory — builds a `LedgerRow` straight from CLI
flags and calls `appendRow()` with **zero validation**. `ledger verify` exists
and correctly enforces the `Verdict ∈ {ACCEPT, REJECT, INCONCLUSIVE}` /
`Evaluated ∈ {yes, no, blocked}` enum, but nothing calls it on the write path.
Running `ledger verify` against this repo's own `docs/dream-cycle/LEDGER.md`
tonight found **9 real schema errors**, all in rows 2–6, each written by
`fix(compile): enforce documented hourly cron floor (#24)` on 2026-08-22-26.
Those rows also carry findings from unrelated repositories (RuVector, RuView,
Ruflo, WorldGraph, BatVu, LatentMesh, etc.) — evidence that a broader
portfolio-wide nightly run wrote a cross-repo summary row directly into this
repo's ledger, bypassing the CLI's own schema. The 2026-09-08 ledger row
already flagged this ("ledger verify found 9 schema errors in rows 2-6, not
fixed tonight") — it has now sat unaddressed for 90 days.

## What's new

Nothing novel is claimed; this is a repo-internal correctness defect in the
Dream Machine's own evidence substrate, found via tonight's `ledger-signals`
deep-dive rotation (slot 1) and the `verify` scan surface.

## Hypothesis (frozen before implementation)

> Given the existing `ledger append` CLI and a verdict/evaluated value outside
> the `LedgerRow` enum, when that value is passed to `dream-machine ledger
> append`, then the command should refuse to write (non-zero exit, ledger file
> byte-for-byte unchanged) instead of silently persisting malformed data —
> subject to: the existing 106-test suite stays green, `ledger verify` gains
> no new errors on the committed ledger, and the change touches no evaluation
> gate, threshold, or safety boundary.

## Evidence grading

| Claim | Grade | Source |
|---|---|---|
| `ledger append` performs no validation before `appendRow()` | A | `packages/cli/src/index.ts:209-226`, read directly |
| 9 schema errors exist in the committed ledger today | A | `node packages/cli/dist/bin.js ledger verify`, reproducible |
| Rows 2–6 were introduced by PR #24, not by `ledger append` | A | `git log -p -- docs/dream-cycle/LEDGER.md`, commit `df9ff40` |
| Write-time (schema-on-write) validation is the standard mitigation for this class of defect in append-only/event-sourced logs | B | Microsoft Azure Architecture Center, "Event Sourcing" pattern docs |
| Sakana AI Scientist / Darwin Gödel Machine gate self-modifications on an empirical benchmark archive, not free-text verdicts | A | arXiv:2505.22954 (DGM), sakana.ai/dgm |

No C-grade claim is used alone to justify the implementation; the implementation is justified by the A-grade internal evidence alone.

## Competitors / prior art (how others structure the evidence-gate record)

- **Darwin Gödel Machine (Sakana AI)** — appends each self-modification to an
  archive only after empirical benchmark scoring; the archive schema is fixed
  by code, not free text. Directly analogous to what `LedgerRow` should be.
- **AI Scientist (Sakana)** — logs experiment results as structured JSON
  consumed by downstream code, not hand-written markdown cells.
- **OpenHands** — trajectory/evaluation harnesses persist typed result objects
  (success/fail + metrics), validated by the harness before scoring.
- **SWE-agent** — evaluation reports are generated programmatically from the
  SWE-bench harness, never hand-authored per run.
- **DSPy / GEPA** — optimizer traces are typed Python objects serialized by
  the framework; a mutation that doesn't conform to the expected signature
  fails fast rather than silently entering the optimization trace.

The common pattern: **the record a self-improvement loop trusts is written by
code, not free text, and rejected at the boundary if it doesn't conform.**
This repo already has that check (`verifyLedger`) — it just isn't wired to the
one place that writes.

## Benchmarks / evaluation

- Baseline (parent, before candidate): `npm test` → 7 files, **106/106** passed.
- `ledger verify` on current `docs/dream-cycle/LEDGER.md` → **9 errors** (pre-existing, rows 2–6; not touched by tonight's candidate — historical rows are immutable evidence, not something the candidate is allowed to rewrite).
- Candidate adds `validateRow()` to `@dream-machine/ledger` and wires it into
  `ledger append`; a bad verdict/evaluated now exits 1 with no write.
- Evaluator: `npm test` (deterministic, no model calls — `LLM_EVAL=blocked`,
  `OPENROUTER_API_KEY` absent tonight).

## Reward-hack check

Candidate touches no benchmark corpus, no gold answer, no existing threshold,
no evaluation gate. It does not rewrite or delete the 9 pre-existing schema
errors (that would be erasing evidence, not fixing the defect) — it only
prevents *new* ones. Independent critic pass: see issue/PR body.

## Security review

Low risk: input validation added to a CLI that writes a markdown file inside
the repo. No new filesystem/network scope, no credential handling, no change
to MCP/tool authority.

## 3 concrete next steps

1. Decide whether to **repair** rows 2–6 of `LEDGER.md` (requires a human call
   on whether the cross-repo content is accurate/retainable) or leave them as
   immutable historical evidence with a documented caveat.
2. Wire `dream-machine ledger verify` into CI (`npm run lint`/a dedicated job)
   so a future malformed append fails the build, not just a future nightly
   run's manual check.
3. Investigate whether the portfolio-wide nightly process that wrote rows 2–6
   writes to other downstream repos' ledgers the same way, and if so, add the
   same write-time guard there.

## Witness

```text
session_commit : 2fba2550182d81b36423447221823e98e227482a
report_sha256   : 9fd2fc83f128fd894a55cd0f03a57010a9212b37f565a237d3750d68d0341416
witness         : 16372661df01d9873fbe52e86c348824cedef4c48bb70cc21255e41f19adc150
```

5-step verifier (coreutils only):

```bash
curl -sL <RAW_GIST_URL> -o report.md
REPORT_HASH=$(sha256sum report.md | awk '{print $1}')
# REPORT_HASH must equal 9fd2fc83f128fd894a55cd0f03a57010a9212b37f565a237d3750d68d0341416
SESSION_COMMIT=2fba2550182d81b36423447221823e98e227482a
printf "%s%s" "$REPORT_HASH" "$SESSION_COMMIT" | sha256sum | awk '{print $1}'
# must equal 16372661df01d9873fbe52e86c348824cedef4c48bb70cc21255e41f19adc150
```
