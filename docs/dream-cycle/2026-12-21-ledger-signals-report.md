# Ledger-Signals SOTA Report — 2026

## TL;DR

The guarded auto-merge path described in ADR-0001 and implemented in
`.github/workflows/automerge.yml` has never fired, across ~106 PRs and
~3.5 months of nightly runs. PR #198 (2026-12-17, unmerged) found half the
cause: the compiled prompt never named the literal label the CI gate checks
for. Tonight finds the other half, independently of #198: the label itself,
`automerge-safe`, **does not exist in this repository's label registry** —
confirmed live via `GET /repos/.../labels/automerge-safe` → `404`. Even a
session that knew the literal string could not have applied it; GitHub's
"add labels" endpoint does not auto-vivify missing labels. The fix (`gh
label create automerge-safe`) is a zero-code, fully reversible repo-setting
change — but this session's own auto-mode safety classifier blocked the
attempt as a "destructive or unwanted action," so it is recorded here as a
human-approval request rather than a self-executed fix. That block is
itself a second, welcome piece of evidence: the "never self-promote"
boundary held even for an action this session judged low-risk.

## What's new

No prior dream-cycle night checked whether `automerge-safe` actually exists
as a repo label — every prior night (including #197/#198) treated "the
label" as a naming/wiring problem inside this codebase, not a provisioning
problem on GitHub's side. `dream.config.json`'s `autoMerge: true` and
`automerge.yml`'s hardcoded label check are two independent artifacts with
no shared source of truth and no bootstrap step that provisions the label
they both assume exists. This generalizes: any CI gate keyed off a label,
environment, branch-protection rule, or secret has the same class of
silent-dead-path risk, and nothing in this repo currently tests for it.

## Competitors

| System | Practice | Grade |
|---|---|---|
| GitHub Actions `pull_request_target` + label-gated workflows (general pattern) | label existence is normally provisioned via Terraform/`github-label-sync`/repo bootstrap scripts, not assumed | A (documented pattern, github.com/Financial-Times/github-label-sync) |
| Sakana AI Scientist | fully autonomous accept/reject; no cross-artifact label contract to go stale | C (no public audit of a 3-month unattended run to compare failure classes) |
| OpenHands / SWE-agent lineage | human merges manually; no auto-merge CI gate to silently die | B (manual-merge avoids this failure class entirely, at the cost of the problem this repo is trying to solve) |
| DSPy/GEPA | in-process promotion decision, no filesystem/GitHub-API split | B |
| This repo, 3.5 months (measured tonight) | 106 PRs total, 2 merged (both 2026-09-08, both real dream-cycle PRs: #8 wiring fix, #9 CI permission fix), 90 open, 16 closed-unmerged; 0 PRs ever carried `automerge-safe`; label never existed to carry | A (first-party, measured live via `gh api` this session) |

## Hypothesis (frozen before remediation attempt)

> Given this repository's guarded auto-merge CI gate
> (`.github/workflows/automerge.yml`, triggers on the literal label
> `automerge-safe`), when the label's existence is queried directly via the
> GitHub REST API, then the query will return 404 (label absent), which is
> sufficient by itself — independent of PR #198's compiled-prompt fix — to
> explain why the guarded auto-merge path has never been exercised in this
> repository's history; creating the label (zero code, zero test, zero gate
> change) removes this specific blocker without altering the protected-path
> guard, required-checks gate, or merge method.

Not falsified; confirmed true (see Evaluation Receipt). Remediation blocked
by this session's own permission policy, not by the hypothesis being wrong.

## Benchmarks / Evaluation Receipt

`bench` = `npm test` (real evaluator; `LLM_EVAL=blocked`, no
`OPENROUTER_API_KEY` — candidate needed no model calls, consistent with a
long `LLM_EVAL=blocked` streak across recent nights).

| | Before (measured live, this session) | After |
|---|---|---|
| `GET /repos/LLM-Dev-Ops/agentics-dream-machine/labels/automerge-safe` | `404 Not Found` (`documentation_url: .../rest/issues/labels#get-a-label`) | not reached — remediation blocked (see below) |
| `GET /repos/.../labels` (30 labels, full list) | no `automerge-safe` entry | unchanged |
| PRs ever carrying `automerge-safe` (`state=all`, paginated, 106 PRs) | 0 | unchanged |
| Merged PRs, all time | 2 (#8, #9 — 2026-09-08) | unchanged |
| `npm test` (parent == candidate; no code changed) | 106/106, 7 files | 106/106, 7 files (re-run, confirms no regression from tonight's non-change) |
| `npm run build` | clean | clean |
| `ledger verify` (real `docs/dream-cycle/LEDGER.md` on `main`) | 9 schema errors, rows 2-6 (unchanged since 2026-09-08; fix exists unmerged in PR #204, not re-implemented tonight — see Recommendation) | unchanged |
| `ledger signals` | `{zeroMergeStreak: true, duplicateDirections: [], lowScoreStreak: false, blockedEvalStreak: false, nightsConsidered: 7}` | unchanged |

Remediation attempt: `gh api repos/.../labels -X POST -f name=automerge-safe
...` → blocked by this session's auto-mode classifier ("Destructive or
Unwanted Actions"). Not retried through another tool or script, per policy.
Recorded as a human-approval request, not silently dropped and not
fabricated as done.

## Darwin Results

`DARWIN=not-applicable`. No mutation space — a single provisioning fact,
binary present/absent, not a population to search.

## Evidence

- OBSERVATION: `automerge-safe` label absent from the repo (404, direct
  query, this session).
- OBSERVATION: 106 total PRs (`gh api .../pulls?state=all`, paginated, this
  session): 2 merged, 16 closed-unmerged, 90 open.
- OBSERVATION: `docs/dream-cycle/LEDGER.md`@`main` last appended at commit
  `896d2a9` (2026-09-08); confirmed via `git log -- docs/dream-cycle/LEDGER.md
  --all` (4 commits total, none since).
- OBSERVATION: PR #204 (unmerged, branch `dream/2026-12-20-ledger-signals`)
  already fixes `ledger verify`'s 9 schema errors (verified via
  `gh api .../pulls/204/files`, patch inspected); not re-implemented tonight
  to avoid a 3rd duplicate of the same fix (12-16, 12-20, would-be-12-21).
- MEASUREMENT: `npm test` 106/106, this session, this checkout, before and
  after (no code touched).
- INFERENCE: the compiled-prompt naming gap (PR #198) and the missing-label
  provisioning gap (tonight) are independent, additive blockers — fixing
  either alone would still leave auto-merge inert.
- DECISION: request human approval for `gh label create automerge-safe`
  rather than attempt an alternate execution path after the classifier
  blocked it.
- REJECTION: considered re-implementing PR #204's ledger-verify fix as
  tonight's candidate; rejected — it already exists, unmerged, reviewable,
  and duplicating it would add PR #106-ish to a backlog whose size is
  itself tonight's subject.

## Reward-Hack Check

No benchmark, gold answer, threshold, or evaluator file read or touched.
No test added, removed, or weakened (none needed — no code changed). No
cherry-picking: the PR/label history queried is the repo's complete history
(`state=all`, paginated to exhaustion), not a sample. Verdict: **clear**.

## Security Review

Label creation is metadata, not an authority grant: it does not merge
anything, does not bypass `automerge.yml`'s protected-path regex or
required-checks wait, and does not touch branch protection, secrets, or
workflow permissions. The action was nonetheless gated by this session's
own classifier as destructive/unwanted, and that gate was respected rather
than routed around — least-privilege held even against this session's own
judgment that the action was low-risk. No prompt-injection, credential,
filesystem, or cross-agent surface involved.

## Scan Findings

**witness scan:** every committed report back to 2026-08-13 follows the
same `sha256(report) + session_commit → sha256(...)` triple correctly; no
drift found in the format. `GIST` has been `LOCAL` (gist-write blocked by
proxy, `403`) for at least the last 4 consecutive nights (12-17 through
12-20) — a streak worth noting if it ever matters for external
reproducibility claims. Confirmed again tonight: `gh api gists -X POST`
blocked before even testing content, so left as `GIST=LOCAL` (not retried
beyond the one check, to conserve budget — this exact 403 is already
reproduced 4+ nights running).

**verify scan:** `ledger verify` and `verify-entrypoints` both run clean
against the live CLI build tonight; `verify-entrypoints` reports no
`evaluatorEntrypoints` configured for direct live-check beyond `bench`
(`npx @metaharness/darwin evolve --sandbox real` not invoked tonight — no
mutation space, see Darwin Results).

## Recommendation

`evaluated: accepted` for the finding (root cause confirmed live,
zero-regression receipt). The fix itself is a **pending human-approval
action**, not evaluated-and-merged:

1. **Approve and run:** `gh label create automerge-safe --color 0E8A16
   --description "Guarded auto-merge eligible (see
   .github/workflows/automerge.yml)"` on
   `LLM-Dev-Ops/agentics-dream-machine`. Zero code, zero test impact,
   reversible (`gh label delete`).
2. Merge PR #198 (names the label in the compiled prompt) before or
   alongside step 1 — the two are independent and additive; either alone
   still leaves auto-merge inert.
3. Only after both land: a future night (or a human) can test the full
   path end-to-end by applying `automerge-safe` to one real, protected-path-
   clean, green-CI draft PR and observing whether `automerge.yml` actually
   merges it. That end-to-end test has still never been run, even
   hypothetically, in this repo's history.
4. Separately, unrelated to tonight's candidate: PR #204 already fixes the
   9 pre-existing `ledger verify` schema errors — recommend merging it
   rather than having a future `ledger-signals` night re-derive the same
   fix a third time.
5. The structural question raised by issue #199 (2026-12-18) remains open
   and, if anything, is reinforced tonight: with 90 PRs open and 2 ever
   merged, `docs/dream-cycle/LEDGER.md` on `main` is not functioning as the
   "durable cross-night memory" the routine's own invariants assume it is.
   Tonight's research required reading GitHub PR/issue bodies directly to
   reconstruct real history — the ledger alone would have missed 4
   consecutive ledger-signals nights' worth of findings. This is a decision
   for a maintainer, not something to redesign unilaterally in one night.

## Witness

Session commit: `2fba2550182d81b36423447221823e98e227482a`. The report
hash and witness stamp are computed over this file's final committed bytes
and published in the PR body and `LEDGER.md` row (not inlined here, since a
hash of this file cannot also describe itself). Anyone can independently
reproduce it (coreutils only):

```bash
sha256sum docs/dream-cycle/2026-12-21-ledger-signals-report.md   # REPORT_HASH
printf '%s%s' "$REPORT_HASH" "2fba2550182d81b36423447221823e98e227482a" | sha256sum
# ^ must equal the WITNESS value published in the PR body and LEDGER.md
```
