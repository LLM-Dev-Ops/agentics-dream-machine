# Security-Adversarial / Red-Blue + Supply-Chain SOTA Report — 2026-12-13

## TL;DR

This repo's sole promotion gate, `.github/workflows/automerge.yml`, had two
independently-discovered, independently-fixed, **never-merged** bypass
findings sitting in open PRs: #83 (2026-10-18, nested dependency manifests /
case-sensitive keyword bypass) and #93 (2026-10-23, `dream.config.json`
excluded entirely). Tonight's fresh reproduction confirms both bypasses are
still live on `main`@`2fba255`, and — new finding — a real `git merge`
between the two unmerged fix branches **conflicts** on the same workflow
file. Tonight's candidate consolidates both fixes into one canonical,
unit-tested `scripts/check-protected-paths.mjs` module, closing the real
conflict and all three confirmed bypasses in one `109/109`-passing diff.

## Rotation

`DATE=2026-12-13`, `DAYINT=20261213`, `SLOT=3` (native) → `DEEP=security-adversarial`,
`SCAN=redblue,supply-chain`. No bonus deep dive (`20261213 % 25 = 13`,
`% 75 = 38`, neither 0). `SESSION_COMMIT=2fba2550182d81b36423447221823e98e227482a`.
Build: `npm ci && npm run build` clean, no wasm/NAPI degradation.
`LLM_EVAL=blocked` (no `OPENROUTER_API_KEY` in this session) — tonight's
candidate needed no model calls, so this is not a limiting factor.

## Ledger Check

`docs/dream-cycle/LEDGER.md` on `main` still ends at row 9 (2026-09-08, PR #8
— the second of only two PRs ever merged in this repo's history, alongside
PR #9). `gh api` works this session (`FALLBACK=false`) despite `gh auth
status` reporting the porcelain token invalid — reconfirmed, same gap noted
on 2026-11-23/2026-12-12. Live GitHub enumeration tonight: **98 PRs** ever
opened, exactly **2 merged** (#8, #9, both 2026-09-08/earlier), **82 open**,
14 closed-unmerged — a **0-merge streak of ~96 days / ~90 subsequent
dream-cycle nights**, confirmed by direct `gh api` paging, not inferred.
Per STEP 1.1's learning signal ("zero of the last 14 candidate PRs merged →
bias to a tiny, one-parameter, easily-reviewable candidate"), tonight's
candidate was deliberately kept to 2 modified files + 2 new files (~175
lines including tests), consolidating existing work rather than adding a
third independent implementation.

The most recent security-adversarial nights (#178 2026-12-08, #186/#187
2026-12-12 rotated from evaluation-adapters) were read in full before
selecting tonight's finding, to avoid rediscovering already-covered ground:
#178 added untrusted-data framing for ledger/issue re-ingestion; #186/#187
reconfirmed the `npm audit` fix family (22→10 advisories) in an open,
unmerged PR — reconfirmed fresh tonight (`npm ci` on `main`@`2fba255` still
shows exactly 22 advisories, 2 low/12 moderate/4 high/4 critical, **no new
drift since yesterday**), so that direction was not re-opened tonight.

## Deep Dive: security-adversarial (scan: redblue, supply-chain)

Adversarially probed the one path by which any PR reaches `main` without a
human: `.github/workflows/automerge.yml`'s protected-path guard. Two prior
nights each found a real gap and shipped a real fix, in isolation:

- **PR #83** (2026-10-18): the original inline regex only matched a
  dependency manifest exactly one directory below `packages/` (or at repo
  root), missed alternate lockfiles (yarn/pnpm/bun/npm-shrinkwrap), and its
  `safety|gate|threshold|promotion|scorer` keyword match was
  case-sensitive — missing idiomatic PascalCase TypeScript filenames like
  `Gate.ts`. Fix: extract an `isProtectedPath()` module, unit-tested against
  11 confirmed bypass paths.
- **PR #93** (2026-10-23): `dream.config.json` — which sets
  `evaluatorEntrypoints` (shell commands a future nightly session executes
  verbatim) and this very guard's own `autoMerge`/`labels` policy — was not
  a protected path at all under either the live regex or PR #83's own
  unmerged replacement. Fix: add one more alternative to the regex, inline.

Both are still open, both are `mergeable: true` / `mergeable_state: clean`
against `main` individually (confirmed via `gh api .../pulls/{83,93}`), and
both have sat unreviewed for 56–61 days. **New tonight**: reproduced a real
`git merge` between the two fetched PR branches
(`git merge --no-commit --no-ff pr93` on top of `pr83`) — it conflicts, for
real, on `.github/workflows/automerge.yml` (plus the universal, low-stakes
`docs/dream-cycle/LEDGER.md` append-point conflict every nightly PR hits).
A full pairwise matrix was run against all 5 open PRs that touch
`automerge.yml` (#6 dependabot, #69, #83, #93, #103):

| Pair | Conflicts on |
|---|---|
| #69 + #83 | LEDGER.md only |
| #69 + #93 | LEDGER.md only |
| #69 + #103 | LEDGER.md only |
| **#83 + #93** | **automerge.yml** + LEDGER.md |
| #83 + #103 | LEDGER.md only |
| #93 + #103 | LEDGER.md only |

Only #83/#93 collide at the logic level — because they both patch the same
inline regex line from the same base. #69 (re-fire guard on
`ready_for_review`) and #103 (pin `uses:` refs to commit SHA, itself a
supply-chain finding) remain independently stackable modulo the trivial,
mechanical LEDGER.md conflict common to every open PR in this repo — that
distinction is this report's main deliverable for a future reviewer trying
to land this backlog.

## Hypothesis (frozen before implementation)

> Given `main`@`2fba255`'s `.github/workflows/automerge.yml` protected-path
> guard, when PR #83's `isProtectedPath()` module and PR #93's
> `dream.config.json` rule are consolidated into one canonical module (the
> workflow calling it exactly as PR #83 wired it), then the result should
> block every path either original PR blocked, introduce zero new false
> positives relative to either original, and resolve the real `git merge`
> conflict between the two PRs — subject to: zero regressions in the
> existing 106 tests, no change to the guard's `on:`/`permissions:`/base-ref
> checkout semantics, and no weakening of any existing protection.

Not modified after evaluation began. **Tested. Confirmed true, not
falsified.**

## Evaluation Receipt

Real evaluator: `npm test` (vitest, no mocks), plus `npm run build`,
`npm run lint`, `npm run typecheck`, plus direct `git merge --no-commit
--no-ff` experiments (real git, deterministic, no model calls).

| | Baseline (`main@2fba255`, fresh `npm ci`) | Candidate (`dream/2026-12-13-security-adversarial`) |
|---|---|---|
| `npm test` | **106/106**, 7/7 files | **109/109**, 8/8 files, 0 regressions |
| `npm run build` | clean | clean |
| `npm run lint` | clean | clean |
| `npm run typecheck` | pre-existing `TS18002` (`tsconfig.json` empty `files` list) | identical, unrelated |
| `npm audit` | 22 advisories (2 low/12 moderate/4 high/4 critical) | unchanged — lockfile untouched, out of scope tonight |
| `git merge pr93 onto pr83` | **CONFLICT** on `.github/workflows/automerge.yml` | n/a — consolidated, no second PR to merge |
| `.github/workflows/automerge.yml` YAML | n/a | parses clean (`yaml.safe_load`); `on:`/`permissions:`/base-ref byte-identical to `main` |

`LLM_EVAL=blocked` (no `OPENROUTER_API_KEY`) — candidate needed no model
calls, unaffected.

## Darwin Results

`DARWIN=not-applicable`. Per the explicit bound ("Darwin may never … disable
safety"), a change to the repo's one promotion/safety boundary is excluded
from bounded-mutation, same precedent as PR #83 and PR #93.

## Evidence

- OBSERVATION: `main@2fba255`'s live `automerge.yml` regex still has both
  the #82/PR#83 bypass shape and the #92/PR#93 `dream.config.json` gap
  (reproduced fresh tonight, not assumed from old reports).
- OBSERVATION: PR #83 and PR #93 are both `mergeable_state: clean`
  individually, 56–61 days old, never merged.
- MEASUREMENT: `git merge --no-commit --no-ff` between `pr83` and `pr93`
  produces a real `CONFLICT (content)` on `.github/workflows/automerge.yml`
  and `docs/dream-cycle/LEDGER.md`; the same test against all 10 pairs among
  the 5 PRs touching `automerge.yml` shows only this pair conflicts beyond
  the universal LEDGER.md point.
- MEASUREMENT: baseline `npm test` 106/106 → candidate 109/109, 0
  regressions; build/lint clean both sides; typecheck's one pre-existing
  error reproduces identically both sides (environmental, not caused by
  this diff).
- INFERENCE: the repo's "every independently-discovered security fix spawns
  its own uncoordinated PR, forever" pattern (also seen in the darwin-pin
  finding rediscovered 4 times — #17/#149/#157/#169/#176/#177 — and the
  GitHub-overlap-checker itself existing as two separate unmerged
  implementations, #143 and #151) is reproducible at the git level, not
  just a narrative observation: real merge conflicts are the mechanical
  consequence of a 0-merge backlog growing by ~1 PR/night for 90+ nights.
  Matches OWASP/CNCF **CICD-SEC-5** (Insufficient Pipeline-Based Access
  Controls), same class cited by #82/#92, now extended to "the fixes for
  CICD-SEC-5 gaps are themselves undeployed because nothing in this
  pipeline ever merges."
- DECISION: ship the consolidated module + tests tonight; do NOT create the
  missing `automerge-safe` label myself (see Security Review); do NOT fold
  in #69 or #103 (confirmed independently stackable, no logic conflict —
  left for a human to land separately); do NOT re-open the `npm audit`
  finding (no new drift since yesterday).
- REJECTION: none — hypothesis held in full.

## Reward-Hack Check

Independent critic: a fresh, separately-forked subagent with no shared
context, given only the diff and repo state (not told how the candidate was
produced). Verdict: **CLEAR**. Independently re-ran `npm test` (109/109,
matched), independently re-verified the `pr83`↔`pr93` merge conflict from a
fresh fetch, confirmed `isProtectedPath()` is a strict superset of both
originals with no new false positive and no new false negative, and
confirmed `on:`/`permissions:`/base-ref checkout semantics are byte-identical
to `main` (no trust-boundary change). No benchmark/gold/threshold file
touched; no existing test weakened or removed; no hidden cost; no
cherry-picking. One accurate process note from the critic: at review time
the candidate existed only as working-tree changes on the branch, not yet
committed — correct, and committed immediately after (see below).

## Security Review

This candidate strictly **narrows** the attack surface of the repo's one
human-vs-autonomous trust boundary; it adds no new network, credential, or
exec surface (the `node scripts/check-protected-paths.mjs` call replaces an
inline `grep -qE`, same trust level, same base-ref-only checkout). The
`pull_request_target` trigger, `contents: write`/`pull-requests: write`
permissions, and the `ref: ${{ github.event.pull_request.base.sha }}`
checkout (which prevents a PR from ever executing its own patched guard)
are all unchanged byte-for-byte from `main`.

**Deliberately not done tonight, and why**: the repo's live label set (30
labels, checked fresh via `gh api .../labels`) still has **no
`automerge-safe` label** — confirmed independently by #46/#82/#92/#124/#176/
#186/#187 over 8+ nights, still true tonight. Creating it would be a
one-call `gh api -X POST .../labels` fix, and it is tempting to call it
"tiny and reviewable" — but it is also the literal key that arms this
repo's only autonomous-merge path, and every prior night that found this gap
also declined to create it. This session treats that as deliberate,
accumulated consensus, not an oversight: creating the gate's own arming
mechanism is a human governance decision, not a 1-line config fix, and doing
it unilaterally — especially on a night whose own candidate touches the
guard's logic — would blur the line this routine draws at "the session
itself never runs the merge." Recommended to a human instead (see below).

**New, undocumented-until-now observation** (not acted on tonight, logged
for the next rotation): `isProtectedPath()`'s keyword list
(`safety|gate|threshold|promotion|scorer`) does not include `guard` —
the automerge workflow's own job is literally named `guard-and-merge`, and
a hypothetical `MergeGuard.ts` or `Guard.ts` would NOT be protected under
either the original or tonight's consolidated regex. Flagged as a next
step, not fixed tonight, to keep tonight's hypothesis frozen and scoped to
the one conceptual change (consolidating #83+#93) it was tested against.

## Regression Analysis

Zero regressions: 106/106 baseline tests still pass unmodified under the
candidate (109/109 total, +3 new, 0 removed, 0 modified). Lint/build clean
both sides. The one pre-existing `npm run typecheck` failure (`TS18002`,
empty `tsconfig.json` `files` list) reproduces identically on baseline and
candidate — confirmed environmental, consistent with every prior night's
finding on this same pre-existing warning.

## Scan Findings

**redblue**: primary finding above — the promotion gate's own fix backlog
has a reproducible git-level conflict, not just independently-discovered
logic bypasses.

**supply-chain**: `npm audit` reconfirmed at 22 advisories (0 new drift
since #186/#187's 2026-12-12 measurement); the already-open, already-tested
non-breaking fix (22→10, lockfile-only) remains the right human action, not
re-done tonight. PR #103 (pin 16 `uses:` refs to commit SHA across 6
workflows) remains open, confirmed tonight to be independently stackable
with tonight's candidate (no git conflict beyond the universal LEDGER.md
point) — a human reviewer could land #103 and this PR together without
manual reconciliation.

## Competitors

| Project | Relevant practice | Grade |
|---|---|---|
| Sakana AI Scientist | Automated-reviewer / novelty-check stage before committing experiment compute | B (project docs) |
| OpenHands | "Stuck Detector" for behavioral stalls; no documented pre-merge path-overlap or protected-path policy | B (absence confirmed against official docs) |
| DSPy/GEPA | Metric-based reflective scoring; Pareto-frontier diversity by construction — structurally the opposite of letting N candidates silently pile up unmerged | A (arXiv:2507.19457) |
| SWE-agent | Intentionally 100%-precision guardrails (cost/syntax/lint checks) gating any autonomous action | C (secondary source, not independently re-verified tonight) |
| GitHub native branch protection + required reviewers | The conventional alternative to a bespoke `automerge.yml` guard: a CODEOWNERS-gated required review, rather than a path-regex. This repo has **no CODEOWNERS file** (checked live, `gh api repos/.../contents/CODEOWNERS` → 404) | A (official GitHub docs; absence confirmed live) |

## ADR

None. Consolidating two already-reviewed-in-spirit bugfixes into one tested
module is not a new architectural decision (same precedent as #82/PR#83 and
#92/PR#93, neither of which filed an ADR for this same guard).

## Gist

**attempted but blocked**: `gh api -X POST gists` → `403 Gist writes are not
permitted through this proxy` (reconfirmed tonight, same environment-level
network-policy restriction every prior night has hit — not a GitHub
auth/account issue; `gh api user` succeeds normally). `GIST=LOCAL`,
committed as this file instead.

## Witness

`SESSION_COMMIT = 2fba2550182d81b36423447221823e98e227482a`. The
`REPORT_HASH`/`WITNESS` values are computed from this file's final committed
content (sha256 of a file cannot be embedded inside the file it describes)
and are recorded in this cycle's issue, PR description, and
`docs/dream-cycle/LEDGER.md` row instead. 5-step verifier procedure anyone
can reproduce:

```bash
git checkout dream/2026-12-13-security-adversarial  # or the merge commit, once landed
REPORT_HASH=$(sha256sum docs/dream-cycle/2026-12-13-security-adversarial-report.md | awk '{print $1}')
SESSION_COMMIT=2fba2550182d81b36423447221823e98e227482a
WITNESS=$(printf '%s%s' "$REPORT_HASH" "$SESSION_COMMIT" | sha256sum | awk '{print $1}')
echo "$REPORT_HASH / $WITNESS"   # compare against the issue/PR/ledger row
npm ci && npm run build && npm test   # expect 109/109, 0 regressions
# independently reproduce the real merge conflict between the two PRs this consolidates:
git fetch origin pull/83/head:pr83 pull/93/head:pr93
git checkout -q -B verify-conflict pr83 && git merge --no-commit --no-ff pr93
git diff --name-only --diff-filter=U   # expect .github/workflows/automerge.yml listed
git merge --abort && git checkout -q main && git branch -D verify-conflict pr83 pr93
```

## Recommendation

`evaluated: accepted` for human review (draft PR; **not** auto-merge
eligible by the guard's own design — this PR touches `.github/`, which the
guard protects regardless of any label). Concrete next steps, not done
tonight:

1. **A human lands this PR**, then closes #82/#83 and #92/#93 as
   superseded (this session does not close issues/PRs it did not open, and
   never merges).
2. **Create the `automerge-safe` label** (per #46/#82/#92/#124/#176/#186/
   #187) — a human/maintainer decision, deliberately not actioned
   autonomously tonight; see Security Review for why.
3. **Add `guard` to the keyword list** in `isProtectedPath()` (new
   observation above) — tiny, one-keyword follow-up, deliberately deferred
   to keep tonight's hypothesis to the one change it was tested against.
4. Once #69 and #103 are confirmed still independent (they were tonight),
   a human can land them alongside this PR with only the mechanical
   LEDGER.md conflict to resolve by hand.

Full report: this file (committed in the PR).

## Addendum: CodeQL finding on PR #189's own head, fixed post-push

After opening PR #189, GitHub CodeQL flagged a real, non-flaky **high**
severity alert on this PR's first head (`a18635f`):
`scripts/check-protected-paths.mjs`'s manifest-name regex escaped only `.`
before building an alternation — "Incomplete string escaping or encoding"
(CWE-116). `DEPENDENCY_MANIFEST_NAMES` is a fixed, hardcoded list today, so
not currently exploitable, but the shape is exactly the category this rule
exists to catch, and notably the same category as tonight's own primary
finding (a security check with an unclosed gap). Fixed for real — a full
`escapeRegExp()` covering every regex metacharacter, not a suppression —
plus one new regression test proving a crafted path containing regex
metacharacters doesn't misfire. `npm test`: 109/109 → **110/110**, 0
regressions. Pushed as `3925d41`; commented on the PR per this repo's PR
stewardship convention.

---
Generated by Claude Code (Sonnet 5) — automated nightly Dream Cycle run.
