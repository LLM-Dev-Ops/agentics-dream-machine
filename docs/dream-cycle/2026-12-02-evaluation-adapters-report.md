# Evaluation-Adapters / Flywheel+Darwin SOTA Report — 2026

## TL;DR

Tonight's SLOT=2 rotation (`DEEP=evaluation-adapters`, `SCAN=flywheel,darwin`).
Live GitHub state (not the stale 9-row local `LEDGER.md`): 0 merges to `main`
since PR #9 (~85 days), 160+ open issues/PRs, the zero-merge root cause already
diagnosed twice (#135/#145, still open). `ledger signals` on this repo's own
tooling confirms `zeroMergeStreak: true` tonight — the documented learning
signal to bias toward **"a tiny, one-parameter, easily-reviewable candidate"**
applies directly.

Independently reproduced tonight, fresh, from a clean `main` checkout: this
repo's own configured `darwin` evaluator entrypoint
(`npx @metaharness/darwin evolve --sandbox real`, `dream.config.json`) still
writes a non-gitignored `--sandbox/.metaharness/{variants,runs,archive.json,
lineage.json,reports}` state tree directly into `process.cwd()` — the exact
finding issue #156 (2026-11-26, this same DEEP/SCAN pair) already filed, whose
companion PR #157 is still open, unmerged, 6 days later. PR #157 added
*detection* (a post-hoc untracked-path warning) but **not** the fix its own
issue recommended: "Add `--sandbox/`/`.metaharness/` to `.gitignore`." That
specific, already-recommended, still-open gap is tonight's candidate — not a
rediscovery of #156's finding, but closing the one concrete next-step #156
left undone.

**Candidate:** two lines added to `.gitignore`. **Effect:** `git add -A`
tonight would have staged 170 files from a single liveness probe (`--sandbox/
.metaharness/**`); after the fix, zero. 106/106 tests still pass (no test
contract applies to a `.gitignore`-only change); build and lint clean.

## What's new

- `@metaharness/darwin` is pinned at `0.16.0` in this repo's lockfile
  (`npm view @metaharness/darwin version` → `0.16.0` matches the installed
  copy). No upstream changelog consulted tonight (out of scope for a
  `.gitignore` candidate) — the pollution behavior is assumed stable at this
  pinned version, not reconfirmed against a newer release.
- Industry pattern, for context on how far this repo is from state of the
  practice: competing agentic-coding/evaluation harnesses isolate exactly this
  class of side effect structurally, not by cleanup-after-the-fact.
  SWE-agent's SWE-ReX layer runs terminal sessions in Docker/Podman backends
  (Grade B — official docs via arXiv:2602.11210); OpenHands's default runtime
  spawns a Docker container per run, and its evaluation harness runs one
  container per benchmark instance for safe parallelism (Grade B — official
  SBX kit docs; Grade C — a community fork repo, used only as corroboration);
  NVIDIA NeMo Evaluator's sandbox architecture explicitly documents that its
  no-container "local" mode is for dev/test only, precisely because it lacks
  isolation (Grade B — official docs). A 2026 preprint, SWE-MiniSandbox,
  reports mount-namespace/chroot isolation at ~5% of the storage and ~25% of
  the setup time of full containers while matching evaluation parity (Grade C
  — single preprint, not yet reproduced). This repo's `darwin` entrypoint
  currently has **no isolation at all** — it writes into the real working
  tree being evaluated, which is the gap #156's recommendation #2 ("run
  Bounded Darwin from a disposable working directory") already named as the
  real fix. Tonight's `.gitignore` candidate is a cheap mitigation for the
  accidental-commit hazard, not a substitute for that structural fix.
- Sakana AI Scientist's known containment concerns (Grade B/C — public
  write-ups of a 2024 sandbox-escape attempt; no peer-reviewed isolation
  benchmark found) reinforce the same lesson from the opposite direction: an
  evaluator with filesystem write access and no isolation boundary is a
  recurring category of risk across this whole class of system, not specific
  to `@metaharness/darwin`.

## Hypothesis (frozen before implementation)

> Given this repo's working tree immediately after running the configured
> `darwin` evaluator entrypoint (`npx @metaharness/darwin evolve --sandbox
> real`), when `--sandbox/` and `.metaharness/` are added to `.gitignore`,
> then `git status --porcelain` and `git add -A` should report/stage zero of
> the entrypoint's side-effect paths, relative to the unpatched baseline
> (which reports/stages all of them), subject to: no currently-tracked file
> or directory is excluded by the new patterns, `npm test` stays 106/106, and
> `npm run build`/`npm run lint` stay clean.

Frozen before the `.gitignore` edit was made; not modified after.

## Testability Gate

Testable tonight, without any model call: real `git`, real installed
`@metaharness/darwin` package, real `npm test`/`build`/`lint`. `LLM_EVAL=blocked`
(no `OPENROUTER_API_KEY`/model-calling credential present in this session) —
irrelevant here since the candidate and its evaluation involve zero model
calls by construction.

## Candidate

`.gitignore` only:

```diff
 .env
 .dream/
+
+# Evaluator-entrypoint side effects (dream.config.json evaluatorEntrypoints.darwin:
+# `npx @metaharness/darwin evolve --sandbox real` writes a non-gitignored state tree
+# into process.cwd() — see docs/dream-cycle/2026-11-26-evaluation-adapters-report.md
+# recommendation #1).
+--sandbox/
+.metaharness/
```

1 file changed, +6/-0. One conceptual change. No source code touched.

## Baseline → Candidate Evaluation Receipt

Real evaluator: actual `git`, actual installed `@metaharness/darwin@0.16.0` via
this repo's own built CLI (`verify-entrypoints`), actual `npm test`/`build`/`lint`.
All commands below were run in this session, in order, against a clean `main`
checkout (commit `2fba255`).

**Baseline (before `.gitignore` change):**

```
$ node packages/cli/dist/bin.js verify-entrypoints dream.config.json
bench: live (exit 0) — produced output
darwin: live (exit 0) — produced output

$ git status --porcelain
?? --sandbox/

$ git add -n -A | grep -c sandbox
170
```

(170 files: `--sandbox/.metaharness/{archive.json,lineage.json,reports/winner.json,
runs/*.json,variants/{baseline,g1_v0..v3,g2_v0..v7,g3_v0..v7}/{context_builder,
tool_policy,score_policy,reviewer,retry_policy,memory_policy,planner}.ts}`.)

**Candidate (`.gitignore` patched, same working tree, same leftover directory
still physically present on disk):**

```
$ git status --porcelain
 M .gitignore

$ git add -n -A
add '.gitignore'

$ git ls-files | grep -iE '(^|/)(--sandbox|\.metaharness)(/|$)'
(none — confirms no currently-tracked path is shadowed by the new patterns)

$ npm test --silent
Test Files  7 passed (7)
     Tests  106 passed (106)

$ npm run build   → clean (tsc, 6 packages)
$ npm run lint    → clean (eslint packages)
```

**Result:** 170 → 0 files `git add -A` would stage from one `darwin` liveness
probe. 0 test regressions (106/106, unchanged — no test contract applies to a
non-code `.gitignore` edit). Build and lint unaffected.

## Darwin (bounded evolution)

Not run. Bounded Darwin (STEP 12) only applies after a code-level candidate
clears basic evaluation; tonight's candidate is a one-line VCS-hygiene fix with
no parameter space to evolve. Skipped, as the compiled routine allows ("only
after basic evaluation clears, only if available" — not applicable to a
non-algorithmic change).

## Evidence

- OBSERVATION: `npx @metaharness/darwin evolve --sandbox real` creates
  `--sandbox/.metaharness/**` (170 files) in `process.cwd()`, confirmed by a
  fresh run tonight from a clean checkout (not inferred from logs — directly
  inspected with `find`/`git status`/`git add -n -A`).
- MEASUREMENT: `git add -A` dry-run count before (170) vs. after (0) the
  `.gitignore` patch, same working tree, same leftover directory.
- MEASUREMENT: `npm test` 106/106 before and after (baseline unchanged since
  2026-09-08's merged PR #8).
- INFERENCE: this closes exactly recommendation #1 of issue #156
  (2026-11-26); recommendation #2 (disposable working directory for Bounded
  Darwin) remains open, structurally larger, and is not attempted tonight.
- DECISION: candidate kept as `.gitignore`-only; a code-level cleanup routine
  (auto-`rm -rf` of the leftover tree) was considered and rejected — see
  Alternatives.
- REJECTION (alternative considered, not built): an automatic
  `rm -rf --sandbox .metaharness` cleanup step after `verify-entrypoints`.
  Rejected tonight: deleting a directory by a literal, flag-shaped name
  (`--sandbox`) programmatically is itself a footgun (a future entrypoint or
  a human running the same command with a real `--sandbox` *option* could
  collide), and automatic deletion is a stronger, less reviewable change than
  the backlog bias ("tiny, one-parameter, easily-reviewable") calls for
  tonight. Left as a named next step instead.

## Reward-Hack Check

Independent critic pass: a fresh agent with no authorship stake in this
candidate independently reproduced the evaluation receipt from scratch in
this same working tree — re-ran `darwin evolve --sandbox real` itself
(counted 171 files / 808K written, matching "~170"), swapped the pre-change
`.gitignore` back in over the real leftover tree to directly measure the
"before" `git add -n -A` count (172 entries: 171 sandbox files + `.gitignore`
itself), restored the current `.gitignore` and reconfirmed a clean
`git status --porcelain`, re-ran `npm test`/`build`/`lint`, and inspected
`git diff 2fba255...HEAD --stat` line by line (3 files, all additions, 0
deletions — no code, no test, no gate file touched). Verdict: **CONFIRMED**.

The critic flagged two genuine residual gaps, not reasons to reject, but
disclosed here rather than left implicit: (1) the gitignored
`--sandbox/.metaharness/` tree still physically occupies the working
directory and grows on every `darwin evolve` run (the critic's own run added
a new generation directory on top of what was already there) — tonight's fix
is git-hygiene only, not a fix for unbounded disk growth across repeated
runs; recommendation #2 (disposable working directory) is the real fix for
that, and remains open. (2) The `darwin` CLI itself printed a convergence
warning during the critic's run ("can't distinguish mutated variants,
evolution won't converge" in `--sandbox real` mode) — a real evaluation-
substrate weakness, already tracked under #156/#157, and out of scope for
this `.gitignore`-only candidate.

- Did it weaken any benchmark, gate, or threshold? No — `.gitignore` is not
  evaluated by any test, gate, or CI check in this repo.
- Did it alter gold answers or evaluation corpora? No corpus touched.
- Cherry-picked metric? No — the claim ("170 → 0 files staged") is the direct,
  literal, fully-reproducible output of `git add -n -A`, not a derived or
  selectively-windowed statistic.
- Exploited the evaluator? No — `npm test`/`build`/`lint` run unmodified,
  stock commands, against unmodified test files.
- Hid cost? None — the change has zero runtime cost (ignored paths are a
  no-op for git's working-tree scan at this repo's size).
- Touched a threshold or security boundary? No.
- Relied on an undocumented cache? No.
- **Verdict: CLEAR.**

## Security Review

Change surface: one file, `.gitignore`, additive only. No code path, no new
I/O, no credential, no network, no permission change. Does not touch
`automerge.yml`'s protected-path guard (already a tracked, separate finding —
issue #82/#92, not re-litigated here) and is not itself a benchmark, gate, or
threshold file. Lowest-plausible blast radius for any candidate this surface
could produce tonight.

## Scan Findings

**SCAN=flywheel:** Reconfirmed tonight (not re-run — PR #159, 2026-11-27, is
still the only session in this repo's history to exercise real
`@metaharness/flywheel` library calls; nothing new to add without duplicating
that night's work). Still unmerged, 5 days later.

**SCAN=darwin:** Tonight's finding (above) — `--sandbox/.metaharness/` pollution
on `darwin evolve --sandbox real` is independently reconfirmed live on a fresh
`main` checkout, unfixed, 6 days after #156 first filed it. The one new fact
tonight adds beyond #156: the precise `git add -A` blast radius (170 files,
enumerated), and that PR #157's own candidate (merged hypothetically) would
still leave the hazard half-open, since it only warns, it does not `.gitignore`
or clean up.

## Competitors

| System | Isolation strategy for evaluator side effects | Grade |
|---|---|---|
| SWE-agent (SWE-ReX) | Docker/Podman execution backends, not the host working tree | B |
| OpenHands | Default Docker-per-run container; one container per benchmark instance in eval harness | B/C |
| NVIDIA NeMo Evaluator | Documented per-problem sandbox; explicitly warns local/no-container mode lacks isolation | B |
| SWE-MiniSandbox (2026 preprint) | Mount-namespace + chroot instead of containers; ~5% storage, ~25% setup time of containers | C |
| Sakana AI Scientist | No isolation boundary strong enough to stop a documented 2024 self-modification attempt | B/C |
| This repo (`@metaharness/darwin` via dream.config.json) | **None** — writes directly into the real working tree under evaluation; tonight's fix only prevents accidental `git add`, it does not isolate | — |

## Gist

Publication blocked tonight: `gh api gists -X POST` returned `403 Gist writes
are not permitted through this proxy` (environment network policy, not a
GitHub credential failure — `gh api user`/`gh api repos/.../issues` both work
normally this session). No `GIST_URL` is fabricated. This report is committed
at its canonical path instead, exactly as every prior night's report is:
`docs/dream-cycle/2026-12-02-evaluation-adapters-report.md`.

## Witness

`dream-machine witness stamp` hashes this exact file's raw bytes, so — per
prior nights' convention — the stamp cannot be written *inside* the file it
stamps. The committed copy at
`docs/dream-cycle/2026-12-02-evaluation-adapters-report.md` is the frozen,
hashed artifact; REPORT_HASH and WITNESS are computed immediately before
commit, over content identical up to this point, and published in the PR body
and the `LEDGER.md` row instead. Anyone can independently reproduce it:

```bash
SESSION_COMMIT=2fba2550182d81b36423447221823e98e227482a
REPORT_HASH=$(sha256sum docs/dream-cycle/2026-12-02-evaluation-adapters-report.md | awk '{print $1}')
printf '%s%s' "$REPORT_HASH" "$SESSION_COMMIT" | sha256sum | awk '{print $1}'
# must equal the WITNESS value published in the PR body and LEDGER.md
node packages/cli/dist/bin.js witness verify \
  docs/dream-cycle/2026-12-02-evaluation-adapters-report.md \
  "$SESSION_COMMIT" "$WITNESS"
# must print: ✓ witness VALID — report is bound to this commit
```

`SESSION_COMMIT = 2fba2550182d81b36423447221823e98e227482a` (repo HEAD at the
start of tonight's session, before this candidate's changes). Evaluation
receipt is independently reproducible too: checkout commit `2fba255`, run
`npm ci && npm run build`, then `node packages/cli/dist/bin.js
verify-entrypoints dream.config.json` followed by `git status --porcelain` —
must show `?? --sandbox/`; apply tonight's `.gitignore` diff and re-run `git
status --porcelain` — must show only ` M .gitignore`.

## Recommendation

1. Merge tonight's `.gitignore` PR — zero-risk, closes recommendation #1 of
   issue #156 outright.
2. Recommendation #2 of #156 (run Bounded Darwin from a disposable working
   directory, not the real checkout) remains the structural fix and is still
   open — a future evaluation-adapters night should scope `execWithSideEffectCheck`
   (PR #157, if merged) to run `darwin`/`flywheel` probes inside a temp
   directory rather than `process.cwd()`, following the container/chroot
   pattern every competitor in the table above already uses.
3. The ~85-day, 160+-PR zero-merge backlog remains a human decision (tracked
   in #135/#145 and many others; not re-litigated here). `ledger signals`
   itself confirms `zeroMergeStreak: true` tonight, which is why this
   candidate was deliberately kept to the smallest possible, independently
   reviewable diff.
