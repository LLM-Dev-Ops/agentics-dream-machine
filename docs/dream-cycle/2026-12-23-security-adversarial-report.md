# Security-Adversarial / Supply-Chain SOTA Report — 2026-12-23

## TL;DR

This repo's own `dream.config.json#evaluatorEntrypoints.darwin` has read
`npx @metaharness/darwin evolve --sandbox real` — no `@version` pin — since
the first security-adversarial night (2026-08-13), which flagged it as a
risk and explicitly did not fix it ("out of scope for this candidate").
Tonight: `@metaharness/darwin` is confirmed a real, actively-published
package (0.10.2 on 2026-08-13 → **0.16.1** tonight, 8 releases in between).
Running this repo's literal, unmodified configured command for real (no
`--no-install` guard — exactly as the nightly cron would) performed a live,
unattended, non-interactive `npm install` of a third-party package and
executed it, confirming the exposure is not theoretical. Candidate: pin
`dream.config.json`'s `darwin` entrypoint to `@metaharness/darwin@0.16.1`,
plus a new pure `checkEntrypointPinned()` (`packages/cli/src/entrypoint.ts`)
that statically flags any unpinned/floating-dist-tag `npx` entrypoint,
wired as an additive warning into `verify-entrypoint`/`verify-entrypoints`
(zero change to existing exit-code/verdict semantics). An independent critic
agent reviewing this candidate found a real false-negative bug in the first
draft of `checkEntrypointPinned` (`@latest` reported as "pinned") — fixed
before evaluation closed; see Reward-Hack Check and Evidence.

## What's new

- Reproduced tonight: `npm view @metaharness/darwin versions` lists 0.9.3
  through 0.16.1 — a real, live-maintained package, not a placeholder.
  The 2026-09-08 report could only observe it as `blocked` (not installed,
  `npx --no-install` deliberately used to avoid a real fetch). Tonight, the
  literal configured command (no `--no-install` guard) was run for real via
  `dream-machine verify-entrypoints` against the pre-fix config and **did
  perform a real network install and execution** of `@metaharness/darwin`,
  non-interactively, with no confirmation prompt — this environment's
  `npm`/`npx` auto-proceeds when stdin is not a TTY, which is exactly the
  nightly cron's execution context every night.
- Side effects observed from that real, live run (not part of the
  candidate's claimed fix — flagged as open findings, not fixed tonight):
  (a) it created a stray top-level directory named literally `--sandbox/`
  in the repo working tree — a `@metaharness/darwin` CLI arg-parsing
  artifact, cleaned up before this candidate's diff was committed; (b) a
  second identical invocation failed with `autonomous or generated child id
  already exists: g1_v0` — some cross-invocation state collision, exact
  storage location not located in `$HOME`/`$XDG_CONFIG_HOME` tonight; (c)
  the package's own stderr says `--sandbox real` scored against *this
  repo's* `npm test` "cannot distinguish between mutated harness surfaces —
  every variant will score identically and evolution will not converge on
  anything" — i.e. even once "live", this repo's configured Bounded Darwin
  entrypoint may not be measuring anything meaningful. Recorded as
  OBSERVATION, not re-verified as a controlled MEASUREMENT tonight.
- `npm ci` on this repo's own devDependency toolchain now reports **23**
  `npm audit` advisories (2 low / 13 moderate / 3 high / 5 critical) versus
  8 (2 critical) on 2026-09-08 — all still dev-only (vitest/vite/eslint
  chain), zero runtime deps in any shipped `@dream-machine/*` package. Not
  this candidate's scope (would require bumping across major versions —
  too large/risky a diff for tonight's one-conceptual-change target); left
  as a next step.
- `LEDGER.md` on `main` has not been appended to since 2026-09-08
  (`git log -1 docs/dream-cycle/LEDGER.md` → Sep 8), despite ~100 further
  nightly dream-cycle issues existing on GitHub (`#189`–`#208`, dated up to
  2026-12-22): every one of the last 14+ candidate PRs is still **open**,
  none merged (confirmed via `gh api .../issues?state=all`), so every
  night's ledger-row commit lives on an unmerged branch and never reaches
  `main`. Per this routine's own STEP 1.1 learning signal ("zero of the
  last 14 candidate PRs merged → bias to a tiny, one-parameter,
  easily-reviewable candidate"), tonight's candidate was deliberately kept
  to a single, minimal, one-parameter-style change (one version pin) plus
  a small additive detection primitive — not a sprawling fix.
- Every GitHub Actions workflow in this repo (`ci.yml`, `automerge.yml`,
  `pages.yml`, `release.yml`, `dream-nightly.yml`, `codeql.yml`) pins
  actions by floating major-version tag (`@v4`, `@v5`, `@v3`), never an
  immutable commit SHA — the same trust class as the entrypoint pin gap,
  and the exact mechanism of a real, named 2026 incident (see Competitors).
  Not fixed tonight (separate conceptual change) — next step #1.
- The guarded-automerge workflow's protected-path regex
  (`.github/workflows/automerge.yml`) does not match `dream.config.json` —
  so a future PR that re-introduces an unpinned evaluator entrypoint into
  that file would NOT be blocked from auto-merge by the existing guard,
  even though `evaluatorEntrypoints` is exactly the kind of
  gate/safety-boundary config the guard's own stated policy says must stay
  human-review-only. Not fixed tonight — next step #2.

## Hypothesis (frozen before implementation)

> Given this repo's own `dream.config.json#evaluatorEntrypoints.darwin`
> command, when it is rewritten to pin an exact, currently-published
> semver version of `@metaharness/darwin` instead of an unpinned/floating
> reference, and when a new pure `checkEntrypointPinned()` function is added
> to statically classify any `npx`-invoked entrypoint command as
> pinned/unpinned (treating a missing version AND a floating dist-tag such
> as `@latest` as unpinned), then: (a) the real, currently-published
> package name/version used in the fix should exist and be installable
> (verified via `npm view`); (b) the new classifier should correctly
> classify this repo's own pre-fix and post-fix `darwin` command strings
> against ground truth verified by hand; (c) wiring the classifier into
> `verify-entrypoint`/`verify-entrypoints` as an additive warning line
> should not change either command's existing exit-code/verdict semantics
> for any pre-existing test — subject to: no pre-existing test
> weakened/removed/modified, the new function stays pure (no I/O, no
> clock, no randomness), and the diff stays small enough (~150 changed
> lines) to be one reviewable conceptual change.

## Benchmarks / Evaluation

Real evaluator: `npm test` (vitest), this repo's own `bench` entrypoint.
Baseline = parent commit `2fba255` (working tree, before this candidate).

| | Baseline (parent) | Candidate (working tree) |
|---|---|---|
| Test files | 7 | 7 |
| Tests | 106 | 118 (+12, 0 removed, 0 modified*) |
| Result | 106 passed | 118 passed |
| Build (`tsc -b`, all 6 packages) | clean | clean |
| Lint (`eslint packages`) | clean | clean |
| `npm audit` | 23 advisories (dev-only) | 23 advisories (unchanged — out of scope) |

\* Two of the 12 new tests had their own expected-string literal adjusted
mid-session, after an independent critic found a bug in the function those
very tests exercise (see Reward-Hack Check) — this only touched assertions
on brand-new tests written tonight, never a pre-existing one.

Diff: 5 files, **145 insertions / 3 deletions** (148 changed lines), one
conceptual change (treat unpinned/floating-tag `npx` evaluator entrypoints
as a flagged supply-chain risk, and fix this repo's own instance of it).

Live receipt — real commands run tonight against the real, now-fixed
`dream.config.json`:

```
$ node packages/cli/dist/bin.js verify-entrypoints
bench: live (exit 0) — produced output
darwin: live (exit 0) — produced output
$ echo $?
0
```

(Pre-fix, the identical command against the unpinned config also reported
`darwin: live` — the pin does not change *liveness*, which is the point:
it was already silently resolving and executing an undeclared version.
The fix changes WHICH exact, known version gets trusted, not whether one
runs.)

```
$ node -e "require('./packages/cli/dist/entrypoint.js').checkEntrypointPinned('npx @metaharness/darwin evolve --sandbox real')"
{ pinned: false, reason: 'npx package "@metaharness/darwin" has no exact semver @version pin — …' }

$ node -e "require('./packages/cli/dist/entrypoint.js').checkEntrypointPinned('npx @metaharness/darwin@0.16.1 evolve --sandbox real')"
{ pinned: true }
```

## Darwin Results

Bounded Darwin not run tonight as a generations×candidates lineage search
— this candidate is a direct, hand-designed fix (one conceptual change,
already small), not a search problem. Per STEP 10-14, Darwin runs only
after basic evaluation clears and only where it adds value; a 1-parameter
config pin plus a ~60-line pure function has no meaningful mutation space
to explore profitably tonight. Skipped deliberately, not blocked.

## Evidence

- OBSERVATION: `npm view @metaharness/darwin versions --json` → real
  package, 14 published versions, latest `0.16.1`. Grade A (fetched
  directly from the npm registry tonight).
- MEASUREMENT: `npm test` 106→118, 0 regressions, build/lint clean. Grade A
  (run directly, this session).
- MEASUREMENT: live CLI receipt above (darwin: live pre- and post-fix;
  `checkEntrypointPinned` classifies both the real pre-fix and post-fix
  command strings correctly). Grade A.
- OBSERVATION: real unattended install+exec of `@metaharness/darwin`
  occurred this session when running the literal unmodified (pre-fix, no
  `--no-install`) entrypoint — confirms the exposure is live, not
  hypothetical, in this exact non-interactive execution context. Grade A.
- OBSERVATION (not a controlled measurement — recorded as such): stray
  `--sandbox/` directory created; second-run state collision
  (`g1_v0`); package's own stderr says its `--sandbox real` mode cannot
  discriminate variants against this repo's `npm test`. Grade A for the
  raw facts; the *implication* ("Bounded Darwin here may not measure
  anything") is INFERENCE, not re-verified independently tonight — flagged
  as next step #3, not claimed as a finding.
- INFERENCE: this repo's `LEDGER.md` staleness (no `main` commit since
  2026-09-08) is explained by 0/14+ candidate PRs having merged, so every
  ledger-row commit lives on an unmerged branch. Grade A for the GitHub
  state observed (`gh api`); the causal explanation is INFERENCE, stated
  as such.

## Reward-Hack Check

An independent critic agent (a freshly spawned, context-free reviewer, not
this candidate's author) was asked to adversarially review the diff for:
weakened benchmarks/gold data, cherry-picked tests, touched
thresholds/gates/scorers, hidden cost, undocumented caches, and — because
this candidate IS a security-classification function — correctness
bypasses in `checkEntrypointPinned` itself.

**Verdict: CLEAR**, with one real, now-fixed bug: the first draft reported
`pinned: true` for `npx @metaharness/darwin@latest` and other floating
dist-tags (`@next`, `@canary`, `@beta`) — exactly the bypass the function
exists to catch, since `@latest` still resolves at execution time, same as
no tag at all. Fixed before this candidate closed (semver-shaped suffix
required, not merely "contains `@`"); regression tests added
(`entrypoint.test.ts`: "a floating dist-tag (@latest) is NOT pinned" ×2,
"other floating dist-tags" ×1). The critic separately noted a minor,
safe-direction imprecision: `npx --package=foo@latest evolve` and
`npx -p foo@latest -c evolve` pick the wrong token as "the package" in
their warning text, but still correctly report `pinned: false` in both
cases tested — no dangerous false negative found after the fix. No
benchmark, gold data, threshold, scorer, or safety-gate file was touched;
confirmed via `git diff` file list and the test-diff review above.

## Security Review

- **Agent impersonation / cross-agent trust**: n/a, no agent-to-agent
  comms changed.
- **Credential exposure**: none — no secrets touched; `npm ci`/`npx` ran
  against public registries only.
- **Filesystem/network scope**: the real `npx @metaharness/darwin` run
  tonight *did* reach the network and write to the filesystem (npm's own
  cache, plus the stray `--sandbox/` directory) — this is exactly the
  blast radius this candidate's fix narrows (from "whatever is latest" to
  "exactly 0.16.1"), but does **not** eliminate — the entrypoint still
  auto-installs non-interactively with no `--no-install` guard. That
  tradeoff (availability vs. a stricter "never auto-install" policy) is a
  maintainer policy decision, not something this session decided
  unilaterally; stated as a limitation, not hidden.
- **Supply-chain**: this is the whole candidate. Mitigates "trust whatever
  `latest` is right now" → "trust exactly 0.16.1, visibly, in version
  control." Does not add package-integrity/provenance verification
  (no `--integrity` hash available for an `npx`-resolved package); that
  remains an open gap.
- **Memory/benchmark poisoning**: the 2026-09-08 report's own flag that
  several `LEDGER.md` rows (dated 2026-08-22 through 2026-08-26) reference
  issues/PRs/repos (`portfolio`, `RuVector`, `openAVO`, `RuField`, …) that
  do not exist in *this* repository remains uncorrected — a live instance
  of cross-repository memory contamination in this engine's own durable
  ledger, now in its third consecutive report flagging it (2026-08-13,
  2026-09-08, 2026-12-23) without remediation. Out of scope for tonight's
  single-conceptual-change candidate; escalated explicitly below as a
  recommendation, not re-deferred silently.
- **Least-privilege**: no MCP/tool permission changed.

## Scan Findings

**redblue**: `@metaharness/redblue`'s symlink-dispatch silent-exit bug
(2026-08-13 finding) was not re-probed tonight (unchanged scope, no new
evidence collected); `classifyConfiguredEntrypoints`'s `suspicious-silent`
detection for it remains in place and untouched by this diff.

**supply-chain**: see TL;DR/What's new — this is tonight's deep-dive
surface, not a separate lighter scan; `npm audit` re-run (23 advisories,
dev-only, unchanged scope) and GitHub Actions tag-pinning gap (see next
steps) are the two supporting observations.

## Competitors

- **GitHub Security Lab / GitHub Blog** — "Disrupting supply chain attacks
  on npm and GitHub Actions" (2026): official guidance that removing
  long-lived credentials and pinning to immutable references are the two
  highest-leverage mitigations. Grade A (official, fetched tonight).
- **Trivy GitHub Action compromise (March 2026)** — attacker force-pushed
  75 of 76 version tags of `aquasecurity/trivy-action`, affecting >10,000
  workflow files that referenced the action by mutable tag rather than
  commit SHA — the exact trust-model gap this repo's own `.github/
  workflows/*.yml` still has (`@v4`/`@v3`/`@v5` everywhere, confirmed via
  `grep` tonight). Grade B (Unit 42 / Palo Alto Networks reporting,
  cross-checked against contemporaneous coverage).
- **TanStack npm compromise (May 2026)** — 84 malicious versions published
  across 42 packages via a compromised CI pipeline, not a stolen npm
  token — underscores that the pipeline's own trust boundary (what it
  executes unattended, not just what it depends on) is the attack surface
  this candidate targets. Grade B.
- **Socket.dev / Sakana-AI-Scientist-class tooling** — static
  supply-chain linters (Socket, npm-audit-ci) exist as whole products for
  exactly the "unpinned/floating dependency" class this candidate's
  ~30-line `checkEntrypointPinned` approximates in miniature, scoped to
  this engine's own evaluator-entrypoint strings rather than its full
  dependency graph. Grade B (vendor positioning, not independently
  benchmarked against this repo).

## Gist

Attempted tonight via `gh gist create --public`; blocked by this session's
network proxy: `HTTP 403: Gist writes are not permitted through this
proxy.` (`gists` specifically — `gh api` against
`repos/LLM-Dev-Ops/agentics-dream-machine` and `issues` worked fine
moments earlier in the same session, so this is a scoped write-policy
block, not a general GitHub-auth failure/`FALLBACK`). No URL fabricated.
This report is instead committed into the repo at
`docs/dream-cycle/2026-12-23-security-adversarial-report.md` as the
durable, witnessed copy.

## Witness

- Session commit (`SESSION_COMMIT`): `2fba2550182d81b36423447221823e98e227482a`
- Report SHA-256 (`REPORT_HASH`): `f3d987ab40ca2d286b01116c7fdb0ac3657ef2b8d8b21b40a57fa530c5f9f5fc`
  — of this document from its title through the end of the "Recommendation"
  section, **not including this Witness section itself** (a witness cannot
  hash its own hash — see verifier step 2).
- Witness stamp (`sha256(REPORT_HASH + SESSION_COMMIT)`, concatenated as
  raw hex strings, no separator): `4596a14b94ce919357a29ae32a8d1ecd4f5adb7b68acc4301d03fbb71f4b057d`

Verifier procedure (reproducible by anyone):

1. Fetch this exact gist/report text.
2. Delete everything from the `## Witness` heading onward (inclusive);
   `sha256sum` the remainder → must equal `REPORT_HASH` above.
3. Confirm `SESSION_COMMIT` (`2fba255`) is a real commit in
   `LLM-Dev-Ops/agentics-dream-machine` reachable from `main` at or before
   this report's date.
4. `printf '%s%s' "<REPORT_HASH>" "<SESSION_COMMIT>" | sha256sum` → must
   equal the witness stamp above.
5. Cross-check the candidate branch/PR named in the issue this report is
   attached to: its diff must match the "Benchmarks / Evaluation" section's
   claimed file list and line counts.

## Recommendation

1. **Pin GitHub Actions to immutable commit SHAs**, not floating major-
   version tags, across all 6 workflow files — directly motivated by the
   March 2026 Trivy GitHub Action incident and structurally identical to
   tonight's fix. Candidate for a future security-adversarial night.
2. **Close the `automerge.yml` protected-path gap**: add `dream\.config
   \.json$` (and arguably any `*.config.json`) to the guard's protected
   regex, so a future PR re-introducing an unpinned evaluator entrypoint
   cannot slip through auto-merge even with the `automerge-safe` label.
3. **Investigate and correct the `LEDGER.md` cross-repository
   contamination** flagged in three consecutive security-adversarial
   reports now (2026-08-13, 2026-09-08, tonight) — this is memory
   poisoning of the engine's own durable cross-night record, squarely
   inside this discipline's remit, and has gone unfixed for over four
   months purely because it keeps being judged "out of scope" for
   whatever else that night's candidate already was.
