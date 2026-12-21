# ADR-0003: Config flags that depend on repo-side provisioning (labels, branch protection, secrets) must be verified live, not assumed

- **Status**: Proposed
- **Date**: 2026-12-21
- **Related**: ADR-0001 §"guarded auto-merge policy"; `.github/workflows/automerge.yml`; issue #197 / PR #198 (compiled-prompt label-naming gap, unmerged); issue #199 / PR #200 (ledger-durability root cause)
- **Deciders**: dream-cycle nightly session (ledger-signals, SCAN=witness/verify), 2026-12-21
- **Tags**: dream-cycle, ledger-signals, evaluation-adapters, evaluation-is-not-promotion

> **Numbering note**: PR #204 (unmerged, branch `dream/2026-12-20-ledger-signals`)
> already contains a file at this same path/number
> (`ADR-0003-dream-cycle-ledger-signals-merge-status-unknown.md`). Both were
> branched from `main` before either merged, so both legitimately claim
> `ADR-0003`. Whichever merges first keeps the number; the other renumbers to
> `ADR-0004` at merge time. Flagged here rather than silently resolved, per
> this repo's existing pattern for PRs #185/#193/#195 (PR #204's own body).

## 1. Context

`dream.config.json` sets `autoMerge: true`. `.github/workflows/automerge.yml`
implements ADR-0001's guarded auto-merge policy by checking
`contains(github.event.pull_request.labels.*.name, 'automerge-safe')`. PR
#198 (2026-12-17, unmerged) found that the *compiled prompt* never named
this literal string, so no nightly session could have known to apply it.

Tonight's session checked the other half of the contract directly:
`GET /repos/LLM-Dev-Ops/agentics-dream-machine/labels/automerge-safe` →
`404`. The label itself has never existed in this repository. Two
artifacts — `dream.config.json`'s boolean flag and the workflow's hardcoded
label string — assume a third thing (a repo-level label resource) that
neither of them provisions, and nothing in `packages/compile` or `packages/cli`
checks for it. The result: `autoMerge: true` has been silently a no-op for
its entire existence, independent of and in addition to the #198 defect.
This is a general class of problem, not specific to this one label — any CI
gate keyed off a label, branch-protection rule, environment, or secret that
a config flag silently assumes exists has the same failure mode, and this
repo currently has no mechanism to catch it before the gate goes live.

## 2. Decision

Record, as a documented architectural gap (not fixed in-repo tonight,
because the fix is a repo-setting action, not a code change):

1. A config flag that depends on a GitHub-side resource (label,
   environment, branch-protection rule, required secret) must have that
   dependency verified — ideally by an automated check this repo can run
   (e.g. `dream-machine doctor` or an extension of `verify-entrypoints`)
   that queries the live repo and reports `provisioned: true/false` per
   dependency, analogous to how `classifyEntrypointResult` (ADR-0002)
   already refuses to trust a bare exit code.
2. Until that check exists, any `autoMerge: true` config carries an
   implicit, unverified precondition. This ADR makes that precondition
   explicit so the next session (or a human) does not have to rediscover
   it a third time.
3. The actual provisioning action for *this* repo
   (`gh label create automerge-safe ...`) is a **human-approval request**,
   not something this session executed — see tonight's report/issue. This
   session's own auto-mode policy blocked the attempt as a destructive/
   unwanted action, which this ADR treats as confirming evidence for
   "evaluation is not promotion," not as a failure to route around.

## 3. Consequences

- **No code shipped tonight.** This ADR documents a finding and a design
  gap; it does not implement the `doctor`/provisioning-check command
  described in §2.1 — that is explicitly deferred, not silently dropped.
- **Two independent, additive blockers now on record** for the guarded
  auto-merge path: PR #198 (prompt never names the label) and tonight's
  finding (the label was never created). Fixing only one still leaves the
  path inert; both must land before the path can be tested end-to-end for
  the first time in this repo's history.
- **Generalizes beyond this one label.** Any future `dream.config.json`
  flag that assumes a GitHub-side resource should be checked against this
  ADR before shipping.

## 4. Alternatives Considered

- **Create the label directly tonight.** Attempted; blocked by this
  session's auto-mode classifier ("Destructive or Unwanted Actions"). Not
  retried via another tool, script, or workflow edit, per the explicit
  instruction not to route around a blocked action. Recorded as a pending
  human-approval request instead (see issue, Recommendation section).
- **Have the `automerge.yml` workflow auto-create the label on first use.**
  Rejected for tonight: would be a CI/workflow-file change, which this
  repo's own merge policy (`automerge.yml`'s protected-path regex) already
  classifies as human-review-only (`.github/` is a protected path) — not a
  decision for this session to make unilaterally, and out of scope for a
  zero-code candidate night.
- **Silently note the 404 and move on without an ADR.** Rejected: this is
  exactly the kind of structural, repeatable-failure-mode finding
  `witness-every-quantitative-claim` and the ledger's "durable cross-night
  memory" goal exist to capture — a bare issue comment would be lost the
  moment the issue is closed or the ledger goes stale again.

## 5. Test Contract

No code changed tonight, so no new unit tests. The live measurement
constituting evidence for this ADR:

1. `GET /repos/LLM-Dev-Ops/agentics-dream-machine/labels/automerge-safe` →
   `404` (direct API query, this session, timestamped by this PR's commit).
2. `GET /repos/LLM-Dev-Ops/agentics-dream-machine/labels` → 30 labels
   returned, none named `automerge-safe` (same session).
3. `GET /repos/LLM-Dev-Ops/agentics-dream-machine/pulls?state=all` (paginated
   to exhaustion, 106 PRs) → 0 PRs ever carried `automerge-safe`; 2 merged,
   90 open, 16 closed-unmerged.
4. `npm test` 106/106 before and after this PR (no application code
   touched) — regression check only.

A future PR that implements §2.1's provisioning-check command should add:
a test asserting the check reports `provisioned: false` against a fixture
repo state matching tonight's measurement, and `provisioned: true` once the
label (or other dependency) exists.

## 6. References

- `.github/workflows/automerge.yml` (this repo) — the hardcoded gate.
- ADR-0001 — the guarded auto-merge policy this gate implements.
- ADR-0002 — the prior art for "don't trust a bare success signal," which
  this ADR extends from evaluator entrypoints to repo-provisioning checks.
- Issue #197 / PR #198 (2026-12-17, unmerged) — the compiled-prompt half of
  this defect.
- Issue #199 / PR #200 (2026-12-18, unmerged) — the ledger-durability
  finding this night's research depended on to reconstruct real PR history.
- `github-label-sync` (Financial-Times) — Grade A example of treating
  labels as provisioned infrastructure rather than an assumed constant.
