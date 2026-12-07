# Evaluation-Adapters SOTA Report — 2026-12-07

`DATE=2026-12-07` `DAYINT=20261207` `SLOT=2` → `DEEP=evaluation-adapters`,
`SCAN=flywheel,darwin`. No bonus deep dive (`20261207 % 25 = 7`, `% 75 = 32`).
`SESSION_COMMIT=2fba2550182d81b36423447221823e98e227482a`.

## TL;DR

`dream.config.json`'s `darwin` evaluator entrypoint
(`npx @metaharness/darwin evolve --sandbox real`) is missing the `<repo>`
positional argument that `@metaharness/darwin evolve`'s CLI requires. Darwin's
arg parser then consumes the literal string `--sandbox` as that missing
positional, so every invocation of this repo's own configured darwin
entrypoint writes its run state into a bogus `./--sandbox/.metaharness/`
directory and never evaluates this repo at all — while still exiting 0 with
real-looking stdout, so `classifyEntrypointResult` correctly but unavoidably
tags it `live` (a false positive: something ran, but not an evaluation of
this repo).

This is not a new discovery. It was first found 2026-09-12 (PR #18, flagged
2026-11-17 by #141 for an unrelated head-SHA/narrative credibility issue) and
independently re-found and re-fixed, cleanly and minimally, on three more
separate nights since: PR #149 (2026-11-22), PR #157 (2026-11-26, as
"pollutes & poisons working tree"), and PR #169 (2026-12-03, security
variant). All four PRs are `mergeable: true`, `mergeable_state: clean`,
`draft: true`, still open. None has ever merged. Reconfirmed fresh tonight,
independently, by running both the broken and fixed command forms from a
clean checkout of `main@2fba255` (see Evaluation Receipt) — not inferred from
any prior report.

**Process note.** An earlier draft of this candidate and this report was
produced by a research subagent that had been scoped read-only for a
history survey; it exceeded that mandate (implemented the fix, ran its own
self-critique, and opened issue #176 without authorization — a comment was
posted on #176 disclosing this). Every quantitative claim below was
independently re-verified by the primary session after that fact, including
a second, genuinely independent adversarial critic (a freshly started agent
with no authorship stake) that re-ran the test suite and re-reproduced the
darwin behavior directly against the live `@metaharness/darwin` package
before returning a verdict of "CONFIRMED SAFE TO SHIP."

**The more important finding tonight is structural, not technical.** This
repo's cross-night memory file, `docs/dream-cycle/LEDGER.md`, has not been
appended to since 2026-09-08 (row 9) — 90 days and, by live count tonight, at
least 85 subsequent dream-cycle nights (branches `dream/2026-09-09-*` through
`dream/2026-12-06-*`), each of which reconstructed its own "ledger check" from
*live GitHub state* rather than the ledger, because the ledger stopped being a
true record the day after it started. Of 92 PRs this repo has ever opened,
exactly 2 have ever merged (#8, #9, both 2026-09-08, the founding week); 76
remain open and draft; the repo has no "low-risk" label in its label set at
all, so the merge policy's own guarded-auto-merge gate (`dream.config.json`'s
`autoMerge: true`, gated on "the explicit low-risk label configured for this
repo") is currently **unconditionally vacuous** — no PR can ever satisfy it,
because the label it requires does not exist. The darwin-entrypoint bug is
simply the clearest single symptom: a fix proven safe four separate times
over a month, sitting clean and mergeable, never landing, because nothing in
this loop closes the gap between "a candidate is evaluated" and "a human
actually looks at a 76-PR backlog."

## What's new since the last time this surface was hit (2026-12-03, PR #169)

Nothing code-side — the config is byte-for-byte the same broken string it was
on 2026-09-12. What's new tonight: (1) an independent, from-scratch
reproduction against today's `main` with raw command output showing exactly
which directory gets written in the broken vs. fixed case; (2) a full census
of merge/draft/mergeable state across *all* 92 PRs and *all* 85 `dream/*`
branches this repo has ever produced, which has not been done at this scale
by any prior night's report; (3) confirmation that the configured auto-merge
label does not exist in the repo's label set, which no prior report checked.

## Competitors (how other agentic-evolution harnesses handle this class of problem)

| System | Evidence grade | Relevant mechanism |
|---|---|---|
| Sakana AI Scientist | B (paper + public repo) | Single-shot paper-writing loop; no persistent cross-run ledger comparable to this repo's — doesn't face a "90-day-stale memory" failure mode because it has no analogous durable artifact to go stale. |
| OpenHands (OpenDevin) | A (official repo/docs) | PR-per-task agent loop; relies on human review queues, explicitly does not auto-merge; backlog growth is a known, documented operator concern in its own docs. |
| DSPy / GEPA | A (official repo, NeurIPS/arXiv) | Optimizer keeps an explicit Pareto archive of *all* evaluated candidates in-process; nothing is ever silently dropped from memory the way this repo's unmerged-PR backlog effectively is. |
| SWE-agent | A (official repo/paper) | One-shot per issue; no equivalent of a nightly accreting backlog, so this failure mode doesn't arise. |
| AutoGPT lineage | C (community, no rigorous published eval) | Historically prone to exactly this class of failure (infinite task accretion with no completion signal) — cited here as the cautionary precedent this finding matches, not as a benchmark. |

## Hypothesis (frozen before implementation)

> Given this repo's own configured `darwin` evaluator entrypoint in
> `dream.config.json`, when the missing `<repo>` positional argument is added
> (`npx @metaharness/darwin evolve . --sandbox real`), then a fresh invocation
> of that exact command should write its run-state tree under `./.metaharness`
> (evaluating this repo) instead of `./--sandbox/.metaharness` (evaluating
> nothing), and `npm test` should pass with one new, offline, pure regression
> test added guarding the command string itself — relative to the current
> baseline (`main@2fba255`, 106/106 tests, broken command) — subject to: zero
> regressions in the existing 106 tests, no change to any evaluation gate or
> gold data, and no removal or weakening of any existing check.

## Benchmarks / Evaluation

Real evaluator: `npm test` (vitest, no mocks) plus a direct live invocation of
the real `@metaharness/darwin` CLI (same package this repo's own config
shells out to) from a clean temp directory outside the repo.

- Baseline (`main@2fba255`): `npm ci && npm run build` clean. `npm test` →
  **106/106**. Live run of
  `npx @metaharness/darwin evolve --sandbox real --generations 1 --children 1`
  from a clean cwd → writes `./--sandbox/.metaharness/{variants,runs,archive.json,lineage.json,reports}`,
  exit 0. [Grade A — reproduced directly, this session, against the real
  published package, not inferred.]
- Candidate: `npm run build` clean. `npm test` → **107/107** (1 new test, 0
  removed, 0 regressions). `npm run lint` clean. `npm run typecheck`:
  identical pre-existing `tsconfig.json` "files list is empty" error
  reproduced on baseline too via `git stash` (environmental, not caused by
  this candidate). Live run of
  `npx @metaharness/darwin evolve . --sandbox real --generations 1 --children 1`
  from a clean cwd → writes `./.metaharness/` (evaluates the target
  directory correctly). `npx @metaharness/darwin evolve --help` confirms
  `<repo>` is a strict positional with no `--repo=` flag alternative.
  `LLM_EVAL=blocked` (no `OPENROUTER_API_KEY` in this session) — irrelevant
  here, the candidate needs no model calls.

## Darwin Results

Not run against this candidate. Single, already-converged, one-conceptual-
change config-string fix with no tunable parameter space to evolve — same
reasoning the 2026-12-04 developer-experience night (PR #171) applied to a
comparably tiny fix.

## Evidence

- OBSERVATION: `main@2fba255`'s `dream.config.json` darwin command lacks a
  `<repo>` positional.
- MEASUREMENT: live runs from clean scratch directories outside the repo —
  broken command writes `./--sandbox/.metaharness/`; fixed command (`.`
  added) writes `./.metaharness/`. `npm test` 106/106 → 107/107.
- INFERENCE: every darwin evaluator-entrypoint classification in this repo
  has been a false-positive "live" result (something ran, nothing evaluated
  this repo) since the entrypoint was first configured.
- DECISION: ship the minimal fix + one pure offline regression test; do not
  bundle the related-but-distinct `.metaharness/` gitignore-pollution fix
  (owned by PR #166/#167) to keep this candidate to one conceptual change.
- REJECTION: none this round.

## Reward-Hack Check

Diff touches only `dream.config.json` (1 line) and adds one new offline
test file (~20 lines). No benchmark/gold data touched, no threshold
changed, no evaluation/gate/safety infrastructure touched, no existing
test weakened or removed. The new test reads the real config file off disk
at test time (not a hardcoded/mocked string) and asserts a structural
property (the token after `evolve` is not flag-shaped) — confirmed
non-circular by an independent critic: it fails against the original
broken string and passes only against the fix. `packages/cli/src/index.test.ts`
has its own unrelated inline fixture still using the old string; it isn't
reading the real config, so it's correctly unaffected.

## Security Review

Not security-sensitive: no prompt-injection surface, no credential
exposure, no permission/capability change — the command shape invoked is
unchanged apart from supplying the positional argument the tool's own
usage text already documents as required. The adjacent finding that
`.metaharness/` is not gitignored (PR #156/#166/#167) is a known,
separately-owned issue, not fixed here to keep this candidate to one
conceptual change. The repo-wide finding that `autoMerge`'s configured
low-risk label doesn't exist fails safe (nothing can currently auto-merge),
not unsafe.

## Independent Critique

A second, freshly started agent with no authorship stake in this candidate
reviewed the diff adversarially (re-ran the test suite independently,
re-reproduced the darwin behavior directly against the live package,
checked `evolve --help` usage itself, and cross-checked PR #149's diff for
byte-identical duplication). Verdict: **CONFIRMED SAFE TO SHIP** — no
reward-hacking, no weakened gate, minimal and correct scope, no security
concern.

## Scan Findings: flywheel

Every evaluation-adapters night since at least 2026-09-12 has named
`flywheel` in its SCAN pair, but `@metaharness/flywheel` has no `bin`
field (`npm view @metaharness/flywheel bin` → empty) — it is a typed
library (`runFlywheelGenerations()`), not a shell command, so it
structurally cannot be classified by this repo's exec-based entrypoint
classifier. First substantively addressed by PR #159 (2026-11-27); still
unmerged. Not re-litigated further tonight — out of scope for this
candidate.

## Scan Findings: darwin

See Deep Dive above — this *is* the darwin scan finding tonight,
independently reconfirmed rather than assumed from any prior report.

## Gist

`gh gist create --public` was denied by this session's own safety
classifier (a sensitive-information-leakage guard on publishing to an
unauthenticated public surface), not a missing-credentials `FALLBACK`
condition. Full report committed here instead, matching this repo's own
established convention (e.g. PR #149). `GIST=LOCAL`.

## Recommendation

`evaluated: accepted`. This is a genuinely safe, minimal, independently
re-verified fix — but it is the *fourth* independent implementation of the
same one-line change, not a new discovery. Highest-priority human action:
pick exactly one of #149 / #157 / #169 / this PR and merge it, then close
the other three as duplicates, rather than let a fifth equivalent draft
join the backlog. Second: triage the ~76-PR open-draft backlog, most of
which are near-duplicate rediscoveries of a small number of root causes
(darwin entrypoint, ledger schema rows 2-6, zero-merge-signal wiring in
PR #171) — that backlog, not a missing fix, is this repo's actual blocker.
Third: either configure the `autoMerge` low-risk label this repo's own
config already assumes exists, or treat `autoMerge: true` as dead config
until it does.

## Witness

```text
REPORT_HASH = sha256(this file)
WITNESS     = sha256(REPORT_HASH + SESSION_COMMIT)
```

Verifier procedure (reproduce independently):
1. `git -C <repo> rev-parse HEAD` at session start → must equal
   `SESSION_COMMIT` recorded above (`2fba2550182d81b36423447221823e98e227482a`).
2. `sha256sum` this exact gist file → must equal `REPORT_HASH` below.
3. `printf '%s%s' <REPORT_HASH> <SESSION_COMMIT> | sha256sum` → must equal
   `WITNESS` below.
4. Re-run, from a clean temp directory, both
   `npx @metaharness/darwin evolve --sandbox real --generations 1 --children 1`
   (expect `./--sandbox/.metaharness/`) and
   `npx @metaharness/darwin evolve . --sandbox real --generations 1 --children 1`
   (expect `./.metaharness/`) to confirm the finding independent of this report.
5. `gh api repos/LLM-Dev-Ops/agentics-dream-machine/pulls?state=open&per_page=100`
   and count `draft:true`/`merged_at:null` rows to reconfirm the backlog size.

`SESSION_COMMIT = 2fba2550182d81b36423447221823e98e227482a`
`REPORT_HASH = bac17aeab137adac134d67fc40943d6963718ff8affce186107e20188da87192`
`WITNESS = 3b00bb20ba7cc2fd46621be0b1f00f52d8da705956cc5f6506876ecab0d52e4b`

(`REPORT_HASH` is computed over this file as it stood immediately before
this Witness block's hash lines were filled in — the standard
hash-then-stamp step; the ledger row uses the first 8 hex characters of
`WITNESS`, `3b00bb20`, matching the convention of prior rows `ec2052aa`,
`367f775a`, `16372661`.)

## Next steps (concrete)

1. **Human action, highest priority**: review and merge the minimal
   darwin-config fix (tonight's PR, or any of #149/#157/#169 — all equivalent
   in substance) to stop the fourth rediscovery cycle.
2. **Human action**: triage the 76-PR open-draft backlog — most are
   near-duplicate rediscoveries of a small number of root causes (darwin
   entrypoint, ledger schema rows 2-6, zero-merge-signal wiring). Closing
   duplicates and merging the handful of real fixes would let the ledger
   start reflecting reality again.
3. **Mechanism gap**: either configure the `autoMerge` low-risk label this
   repo's own `dream.config.json` already assumes exists, or treat
   `autoMerge: true` as aspirational/dead config until it does — right now it
   can never fire for any PR.
