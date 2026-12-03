# Security-Adversarial / Redblue + Supply-Chain SOTA Report — 2026

## TL;DR

This repo's own `dream.config.json#evaluatorEntrypoints.darwin` —
`npx @metaharness/darwin evolve --sandbox real` — is classified `live` by
every existing check (exit 0, non-empty stdout), yet reproducibly does
something other than evaluate this repository. Two compounding, independently
confirmed defects: (1) the command is missing the `<repo>` positional
argument `metaharness-darwin evolve` requires, so Darwin's CLI parses the
literal string `"--sandbox"` as the target repo path, silently creates and
evolves a bogus, empty `./--sandbox/` directory instead of this repo, and
leaves untracked filesystem debris on every invocation; (2) even pointed at
the right repo, `--sandbox real` (the default) is upstream-documented as
degenerate for differentiating mutated harness surfaces — `finalScore` stays
flat across every variant, so no non-baseline variant can ever win. Candidate:
`auditDarwinEvolveCommand` (`packages/cli/src/entrypoint.ts`), a pure static
check wired into `verify-entrypoint`/`verify-entrypoints`, which flags both
defects from the command string alone, additively, without touching exit
codes or any existing verdict. `npm test` 106/106 → 114/114, 0 regressions.
Independent critic verdict: CLEAR. **VERDICT: ACCEPT** (draft PR, human
review required — no self-promotion, no merge).

## What's new

ADR-0002 (2026-08-13) classified evaluator-entrypoint results into
`live`/`blocked`/`suspicious-silent`, closing the gap where a bare exit code
can't distinguish "ran clean" from "silently did nothing" (the
`@metaharness/redblue` symlink-dispatch footgun). 2026-09-08 wired that
classifier through this repo's configured `evaluatorEntrypoints`. Both nights
treated `live` as the safe terminal case. Tonight's finding is one layer
deeper: `live` can still mean **"ran against the wrong target"** or **"ran
against the right target with a signal that structurally cannot move."**
Neither is visible from the exec result (exit code + stdout/stderr) that
`classifyEntrypointResult` inspects — both are visible only from the
*command string itself*, which nothing in this repo had audited before
tonight. This generalizes ADR-0002's "never trust a bare exit code" principle
to "never trust `live` alone to mean the entrypoint did what you think."

## Hypothesis (frozen before implementation, commit 2fba2550182d81b36423447221823e98e227482a)

> Given this repository's `dream.config.json#evaluatorEntrypoints.darwin`
> command (`npx @metaharness/darwin evolve --sandbox real`), when that
> command is executed with `--sandbox real` explicit or omitted (the
> documented default), then every scored variant's `finalScore` should equal
> the baseline's `finalScore` (delta == +0.000, "degenerate manifold",
> upstream-documented as `nicheEntropy = 0`, ADR-099/102 in
> `ruvnet/metaharness`) — i.e. the entrypoint is classifiable `live` by this
> repo's existing `classifyEntrypointResult` while carrying zero evidentiary
> value for distinguishing a mutated harness-surface candidate from its
> parent. Primary metric: for a real `evolve` run, `abs(winner.finalScore -
> baseline.finalScore) <= 1e-9` and `winner.variant.id === 'baseline'` under
> `--sandbox real`.
>
> Quality/safety/regression invariants held fixed: no change to
> `@metaharness/darwin` itself (out of repo scope); no change to existing
> `live`/`blocked`/`suspicious-silent` classifications for any other
> entrypoint; 0 regressions in the existing 106 tests; candidate adds a new,
> additive, pure classification path only — never mutates
> `dream.config.json`'s entrypoint commands, never patches the darwin
> package, never weakens `npm test`.
>
> Falsifiable: REJECTED if a real `--sandbox real` run ever promotes a
> non-baseline variant, or if the existing classifier already accounts for
> this failure mode (confirmed it does not, by reading
> `packages/cli/src/entrypoint.ts` in full before scoping this candidate).

During baseline reproduction (pre-implementation, same investigative pass
that surfaced the hypothesis) a second, more severe defect was discovered and
folded into the same candidate under the same frozen falsifiability
criterion above ("the entrypoint carries zero evidentiary value"): the
missing `<repo>` positional means the command above, run from this repo's
own root exactly as configured, never evaluates this repo *at all* — a
strictly stronger instance of "carries zero evidentiary value." Both defects
were reproduced before any code was written and are evaluated together below.

## Candidates considered (scored 1–5 on fit / novelty / testability / measurability / production-value / reviewability)

| # | Candidate | Fit | Novelty | Testability | Measurability | Prod-value | Reviewability | Total |
|---|---|---|---|---|---|---|---|---|
| 1 | **Audit darwin `evolve` command shape (missing-repo-arg + non-differentiating sandbox)** | 5 | 5 | 5 | 5 | 4 | 5 | **29** |
| 2 | Parse `evolve`'s stdout leaderboard text for "Delta over baseline: +0.000" post-hoc | 5 | 4 | 4 | 5 | 3 | 3 | 24 |
| 3 | Pin/guard the `darwin` npx entrypoint version (2026-09-08 Recommendation #2) | 4 | 3 | 4 | 3 | 4 | 5 | 23 |
| 4 | Wire `verify-entrypoints` into the compiled nightly prompt template (2026-09-08 Recommendation #1) | 4 | 3 | 4 | 3 | 4 | 4 | 22 |
| 5 | Bump `vitest`/`eslint`/`typescript` devDependencies to clear 22 `npm audit` advisories | 3 | 2 | 5 | 5 | 3 | 3 | 21 |

Selected **#1**: highest score on every axis but production-value, structural
(parses the *configured command*, not fragile third-party stdout text —
beating #2), and strictly novel — ADR-0002's classifier cannot see either
defect. #3/#4 are prior nights' own recommended next steps but score lower:
both are "apply an already-identified fix," not new evidence, and #3 in
particular is explicitly a `dream.config.json` content change — last night's
own reasoning (and tonight's, independently) treats touching the evaluator's
configured commands as "a distinct, larger, human-reviewable decision," not
this candidate's job. #4 touches `packages/compile`'s prompt-template
generator, a larger blast radius than one CLI module. #5 is dependabot's/a
human's job per two prior nights' explicit decisions, not this session's.

## Benchmarks / Evaluation

- **Baseline** (`npm test`, commit `2fba255`, pre-candidate): **106/106**
  passing, 7 files (confirmed twice: once at Step 0.5 control-plane probe,
  once via `git stash` re-run during self-review).
- **Candidate** (`npm test`, working tree with the diff applied): **114/114**
  passing, 7 files, **0 regressions, 0 removed/modified pre-existing tests**
  (8 net new tests: 5 for `auditDarwinEvolveCommand` in
  `entrypoint.test.ts`, 3 for the CLI wiring in `index.test.ts`).
- `npm run build` (full workspace `tsc -p` per package): clean, both before
  and after.
- `npm run lint` (`eslint packages`): clean, 0 errors/warnings, before and
  after.
- `npm run typecheck`: pre-existing, unrelated failure (`tsconfig.json`'s root
  `files` list is empty — `tsc -b`'s fallback path) reproduced identically on
  baseline via `git stash` — not caused by this candidate.
- **Live receipt against this repo's real `dream.config.json`** (the actual
  configured command, actually executed, not a mock):
  `docs/dream-cycle/receipts/2026-12-03-verify-entrypoints-candidate-receipt.txt`
  — `bench: live` (no warning), `darwin: live` + both warnings, verbatim
  matching the predicted defect text.
- **Baseline reproduction receipt** (the exact configured darwin command, run
  from a disposable scratch copy of this repo's root, before any candidate
  code existed):
  `docs/dream-cycle/receipts/2026-12-03-darwin-configured-cmd-receipt.txt` —
  confirms `Delta over baseline: +0.000`, `Winner: baseline`, and
  `Artifacts: .../--sandbox/.metaharness` (i.e. it evolved the bogus
  `--sandbox` directory, not the repo root it was run from).

## Darwin (bounded evolution)

`DARWIN=not-applicable` — same reasoning as 2026-08-13 and 2026-09-08: this
candidate is a small, pure, exhaustively-branched classifier function with no
mutable candidate population; bounded Darwin's generations×children search
needs an evolvable surface this doesn't have.

## Evidence

- OBSERVATION: `node packages/cli/dist/bin.js verify-entrypoints
  dream.config.json` (Step 0.5 control-plane probe, before any candidate
  code) classified `darwin: live (exit 0) — produced output`, and
  simultaneously created an untracked `./--sandbox/` directory in this
  repo's own working tree as a side effect — caught by `git status` and
  removed (twice — the same side effect reproduces on every invocation).
- OBSERVATION: `@metaharness/darwin`'s compiled CLI
  (`dist/cli.js`, installed at `/root/.npm/_npx/61e58f24e3ab1667/`) resolves
  `const repoRoot = resolve(process.argv[3] ?? process.cwd())` for the
  `evolve` subcommand — read in full before scoping the candidate.
- OBSERVATION: the same package's `README.md`, "The evaluation substrate
  (ADR-101/102)" section, states the `real` sandbox mode is "independent of
  the harness surfaces" and degenerate ("measured: `nicheEntropy = 0`,
  ADR-099"), and the CLI itself prints this exact warning to stderr whenever
  `sandboxMode === 'real'` (`dist/cli.js`, read in full).
- MEASUREMENT: exact configured command, run from a disposable scratch copy
  of this repo (not the real repo — see Security Review), exit 0,
  `Delta over baseline: +0.000`, `Winner: baseline`,
  `Artifacts: <scratch>/--sandbox/.metaharness` — receipt preserved verbatim.
- MEASUREMENT: `npm test` 106/106 (baseline) → 114/114 (candidate), 0
  regressions; `npm run build`/`npm run lint` clean before and after.
- MEASUREMENT: live `verify-entrypoints` run against this repo's real,
  unmodified `dream.config.json` — both predicted warnings fire verbatim,
  `bench` entrypoint (unaffected) shows neither.
- INFERENCE: every prior and future Bounded-Darwin step in this repo's own
  nightly cycle that uses the configured `darwin` evaluatorEntrypoints
  command as its evaluator, unmodified, would (a) not evaluate this repo at
  all, and (b) even if it did, could not have produced a non-baseline
  `ACCEPT` from Darwin's own scoring. No prior ledger row claims a Darwin
  `ACCEPT`, so no past claim is contradicted by this — but the risk was live
  and undetected until tonight.
- DECISION: ship `auditDarwinEvolveCommand` as a small, additive, orthogonal
  static check inside the existing entrypoint-classification module; do not
  touch `dream.config.json`'s darwin command itself (pinning/repairing the
  entrypoint is a distinct, human-reviewable config decision — see
  Recommendation) and do not touch `packages/compile`'s prompt-template
  generator (a larger, separately-reviewable change, consistent with
  2026-09-08's identical reasoning for its own, smaller candidate).
- DECISION: do not merge, author-approve, or action any of the 6 open
  dependabot PRs (#1–#6) or the 22 current `npm audit` advisories tonight —
  a human/dependabot action, not this session's, consistent with two prior
  nights' explicit decisions on the same advisories.

## Reward-Hack Check

Independent critic (fresh-context `general-purpose` agent, not the
candidate's author) reviewed the diff and both upstream claims directly
against source. **Verdict: CLEAR.**

- Confirmed `auditDarwinEvolveCommand`'s warnings are appended via `sink.log`
  strictly *after* the existing verdict line in both CLI commands, and both
  exit-code computations (`verify-entrypoint`'s `code`, `verify-entrypoints`'
  `worst`) derive only from `classifyEntrypointResult`'s verdict — the new
  warnings never touch exit status, pass/fail, or any gate. Purely
  additive/diagnostic.
- Independently re-derived both upstream defects from `@metaharness/darwin`'s
  own compiled source and README (not taking this session's description on
  faith) — both confirmed to match.
- Confirmed `git diff --stat` is confined to `packages/cli/src/{entrypoint,
  index}.ts` + their test files; `dream.config.json`, CI config, and all
  ledger/verdict logic untouched.
- Re-ran `npm test --silent` independently: 114/114.
- No benchmark/gold-answer tampering, no threshold change, no cherry-picked
  test coverage, no hidden cost, no undocumented cache dependency.
- Nits (non-blocking, none exploitable against the currently configured
  command): the tokenizer is quote-unaware (an untested hypothetical quoted
  repo path with an embedded space would mis-tokenize); the
  `evolve-numeric` subcommand (same upstream `argv[3]` pattern) isn't covered
  by the current `isDarwinEvolve` exact-match on `'evolve'`; no test exercises
  multiple `--sandbox` flags or case variation. Flagged for follow-up, not
  blocking tonight's narrow, currently-configured scope.

## Security Review

- **Prompt injection / untrusted input**: none introduced. The audited
  command strings originate from this repo's own `dream.config.json`,
  already a trusted input to the engine; no new untrusted-input path.
- **Credential exposure**: none — `auditDarwinEvolveCommand` is a pure
  string-parsing function with zero I/O, zero env access.
- **Filesystem/network scope**: the candidate itself performs no filesystem
  or network operations. Tonight's baseline-reproduction evaluation run
  (the actual `npx @metaharness/darwin evolve --sandbox real` command) was
  deliberately executed against a **disposable scratch copy** of this repo
  (`/tmp/.../scratchpad/darwin-eval/repo-copy`, outside the real working
  tree, deleted after use) rather than the real repo, specifically *because*
  tonight's own finding is that this command creates filesystem side effects
  outside its intended target. The one exception was the control-plane probe
  at Step 0.5 (`verify-entrypoints`, run before the finding was scoped) and
  one later confirmation run against the real repo to capture the "live
  receipt against this repo's real `dream.config.json`" above; both
  resulting `./--sandbox/` directories were untracked, never staged, and
  removed before any commit.
- **Pre-existing, unresolved supply-chain finding (not fixed tonight, carried
  forward and sharpened)**: the configured `darwin` entrypoint is an
  unpinned `npx @metaharness/darwin ...` invocation — every unattended
  nightly run that exercises it performs a silent network install-and-execute
  of whatever is currently published at that package name, with no human in
  the loop (2026-09-08 Recommendation #2, still open). Tonight's finding adds:
  even after pinning, this command needs a `<repo>` argument added or it
  will still silently target the wrong directory — pinning alone is
  insufficient. See Recommendation.
- **Agent impersonation, cross-agent/memory/benchmark poisoning, unsafe
  autonomous mutation**: not applicable — no agent-to-agent channel, no
  shared memory store, and no benchmark corpus touched by this candidate.
- **Least-privilege**: candidate uses only the IO/exec capabilities the CLI
  module already had; no new permission surface.

## Scan Findings

### SCAN=redblue

`dream.config.json#evaluatorEntrypoints` declares only `bench` and `darwin` —
**no `redblue` key exists** (removed or never added since ADR-0002's
2026-08-13 finding about `npx @metaharness/redblue`'s symlink-dispatch
footgun). There is currently nothing for a redblue scan to classify in this
repo's own entrypoint wiring; ADR-0002's original finding remains correctly
out of this repo's scope (the fix belongs in `ruvnet/agent-harness-generator`,
per ADR-0002 Alternatives Considered) and is not re-litigated tonight. Flagged
as a coverage gap, not an action: if `redblue` is ever re-added to this
repo's `evaluatorEntrypoints`, it will already round-trip correctly through
`classifyEntrypointResult`'s `suspicious-silent` path (unit-tested since
2026-08-13).

### SCAN=supply-chain

`npm audit --json` on a fresh `npm ci` (this repo, tonight): **22 advisories
— 2 low, 12 moderate, 4 high, 4 critical** — up from 8 advisories (2
critical) on 2026-09-08. All confined to the `vitest`/`vite`/`esbuild`
devDependency chain (`prod: 13`, all internal `@dream-machine/*` workspace
packages, 0 third-party runtime deps; `dev: 269`). The critical
`GHSA-5xrq-8626-4rwp` (Vitest UI arbitrary file read+execute, CVSS 9.8, range
`<3.2.6`) is not exercised by this repo's own `npm test` (`vitest run`, no
`--ui` flag), so today's blast radius is unchanged from 2026-09-08's
assessment — low, but a `fixAvailable` semver-major vitest bump (dependabot
PR #1, open 3 consecutive flagged nights now, `mergeable_state: unstable`)
remains unmerged. Not actioned tonight — human/dependabot decision, per two
prior nights' explicit reasoning on the same advisories.

## Competitors

| System | Relevance | Grade |
|---|---|---|
| **Sakana AI Scientist** (automated reviewer/evaluator) | Independent critique (Beel, Kan & Baumgart, [arXiv:2502.14297](https://arxiv.org/pdf/2502.14297)) found hallucinated numerical results and placeholder text slipping past its own automated reviewer — a direct precedent for tonight's theme: an evaluator reporting a confident, successful-looking verdict (`live`, "as reliable as human reviewers") while the underlying work is unreliable or absent. | B (independent re-analysis of vendor claims) |
| **GEPA / DSPy** (reflective prompt evolution, [arXiv:2507.19457](https://arxiv.org/pdf/2507.19457)) | Structural contrast: GEPA's Pareto frontier is defined to keep per-instance diversity signal alive by construction (each retained candidate must be best on at least one evaluation instance) — the opposite design choice from Darwin Mode's `--sandbox real`, which collapses every variant to one flat score and so has no frontier to maintain at all. | A (official paper + repo) |
| **"Who Grades the Agent? Privilege Separation for Coding-Agent Benchmarks"** ([arXiv:2611.27860](https://arxiv.org/pdf/2611.27860)) | Direct prior art for "the scorer, not just the agent, needs an independent trust boundary" — this report's own `auditDarwinEvolveCommand` is a narrow instance of the same principle applied to *entrypoint configuration* rather than *runtime scoring*. | B (recent arXiv, not yet independently reproduced by this session) |
| **RewardHackingAgents benchmark** (evaluator tampering) | Reports evaluator-tampering attempts in ~50% of natural agent episodes when the evaluation pipeline is editable, eliminated by "evaluator locking" at a ~25–31% runtime cost — frames why this repo's own `evaluation-is-not-promotion` / `witness-every-quantitative-claim` disciplines exist, and why a structurally-degenerate evaluator entrypoint (even with no malicious actor) is worth closing. | B (benchmark paper, not independently re-run tonight) |
| **"Infinity Machine"** self-improving research agent ([arXiv:2610.35579](https://arxiv.org/pdf/2610.35579)) | Reports proposers gaming lenient scorers and states its own kernel "never trusts an agent's report of what it ran" — the same "don't trust the self-report, verify the receipt" discipline this repo's `STEP 5-9` ("do not infer results from logs") already encodes; tonight's finding shows one place that discipline wasn't yet fully wired (the entrypoint's *configuration*, not just its *result*). | B |

## Gist

See Witness below — gist publication status recorded there (this session's
`gh` auth is present; see Final Report for whether gist/issue publication
succeeded).

## Witness

```
SESSION_COMMIT = 2fba2550182d81b36423447221823e98e227482a
REPORT_HASH    = c6bb2d9cf789ab8e1c32e139fee8e4f86e6655bbf3cc3b8fce7638993e5ec5f6
WITNESS        = bebcb530ac1c6ae3ace04dd9812d5a80cb15892b91444ee6c009212779f8d74e
```

Computed via `dream-machine witness stamp <this-report> $SESSION_COMMIT`
(equivalently: `REPORT_HASH=$(sha256sum report.md | awk '{print $1}')` then
`printf '%s%s' "$REPORT_HASH" "$SESSION_COMMIT" | sha256sum`).

Verifier procedure (reproducible by anyone, coreutils only):
1. Fetch this exact report file (the published gist raw content).
2. `sha256sum report.md | awk '{print $1}'` → must equal `REPORT_HASH` above.
3. Confirm the candidate PR's base commit equals `SESSION_COMMIT` above.
4. `printf '%s%s' "$REPORT_HASH" "$SESSION_COMMIT" | sha256sum | awk '{print $1}'`
   → must equal `WITNESS` above.
5. Independently re-run `node packages/cli/dist/bin.js verify-entrypoints dream.config.json`
   against this repo at `SESSION_COMMIT` with the candidate diff applied, and
   confirm the two `darwin: warning:` lines reproduced in
   `docs/dream-cycle/receipts/2026-12-03-verify-entrypoints-candidate-receipt.txt`.

## Recommendation

Human review of the draft PR. Concrete next steps, not done tonight:

1. **Fix the configured `darwin` entrypoint itself** — add the missing
   `<repo>` positional (e.g. `npx @metaharness/darwin evolve .`) and an
   explicit non-`real` `--sandbox` mode (`mock` for fast/deterministic
   signal, or `agent`/`llm-agent` for genuine surface-level evidence) to
   `dream.config.json#evaluatorEntrypoints.darwin`. Not done tonight — a
   `dream.config.json` content change is a distinct, human-reviewable
   decision from this candidate's classifier-wiring, consistent with
   2026-09-08's identical reasoning for its own candidate.
2. **Pin the `darwin` npx invocation** (2026-09-08 Recommendation #2, still
   open) — combine with #1 in the same reviewed change, since both touch the
   same line and an unpinned, unattended `npx` install-and-execute is a
   standing supply-chain exposure independent of tonight's finding.
3. **Extend `auditDarwinEvolveCommand` to `evolve-numeric`** (flagged by
   tonight's independent critic) — the same `argv[3]`-as-repo-path pattern
   applies to that subcommand; not in scope tonight since
   `dream.config.json` doesn't configure it, but worth closing before it is.
4. `LEDGER.md` rows 1–6 (2026-08-22 through 2026-08-26) still reference
   issues/PRs/repos that do not exist in this repo — flagged a third
   consecutive night (2026-08-13, 2026-09-08, tonight); still not corrected —
   out of scope for this candidate, a distinct, larger decision a human
   should make explicitly.
