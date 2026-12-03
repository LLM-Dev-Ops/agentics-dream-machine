# ADR-0003: An evaluator entrypoint's exit code and output are not sufficient to trust that it ran against the intended target

- **Status**: Proposed
- **Date**: 2026-12-03
- **Related**: ADR-0002 (classifies `live`/`blocked`/`suspicious-silent` from an entrypoint's exec result; this ADR extends that trust model to the entrypoint's *command string*, which ADR-0002 does not inspect), ADR-0001 §2.3/§2.4 (evaluation backends are delegated and optional, never hard-depended on)
- **Deciders**: dream-cycle nightly session (security-adversarial, SCAN=redblue/supply-chain), 2026-12-03
- **Tags**: dream-cycle, security-adversarial, supply-chain, evaluator-trust, witness-every-quantitative-claim, evaluation-is-not-promotion

## 1. Context

This repo's `dream.config.json#evaluatorEntrypoints.darwin` is
`npx @metaharness/darwin evolve --sandbox real`. ADR-0002's
`classifyEntrypointResult` classifies this command's *result* as `live`
(exit 0, non-empty stdout) — the same verdict as a genuinely successful,
meaningful evaluation run. Tonight's session reproduced two independent,
compounding defects that `live` cannot see, because both live in the
command's *shape*, not its exit code or output:

1. **Missing `<repo>` positional.** `@metaharness/darwin`'s CLI resolves the
   target repository as `resolve(process.argv[3] ?? process.cwd())` for the
   `evolve` subcommand — the literal next token after `evolve`, not a flag.
   The configured command has no such token before `--sandbox`, so Darwin
   parses the string `"--sandbox"` itself as the repo path. Running the
   exact configured command from this repo's own root reproducibly created
   `./--sandbox/.metaharness/` and evolved that empty, just-created
   directory — never this repository — leaving untracked filesystem debris
   on every invocation (confirmed twice tonight, in a disposable scratch
   copy and, before the finding was scoped, in the real working tree during
   the Step 0.5 control-plane probe).
2. **Non-differentiating `--sandbox`.** Even pointed at the correct repo,
   `--sandbox real` (the default) is upstream-documented
   (`@metaharness/darwin`'s own README, "The evaluation substrate"
   ADR-101/102) as degenerate for distinguishing mutated harness surfaces:
   every variant scores identically to baseline (`nicheEntropy = 0`). The
   package's own CLI prints this exact warning to stderr whenever
   `sandboxMode === 'real'`. Reproduced tonight: `Delta over baseline:
   +0.000`, `Winner: baseline`.

Either defect alone means `EVALUATED=yes` built on this entrypoint's `live`
verdict is not evidence a harness-surface candidate was meaningfully
evaluated. `classifyEntrypointResult` cannot see either, because both are
properties of the configured command string, which no existing check in this
repo inspected before tonight.

## 2. Decision

Ship `auditDarwinEvolveCommand` (`packages/cli/src/entrypoint.ts`) as a
second, orthogonal classification layer: a pure, static audit of a
`metaharness-darwin evolve` command string, independent of
`classifyEntrypointResult`'s exec-result classification. It flags:

- `missingRepoArg` — the token immediately after `evolve` is absent or
  itself a flag, so Darwin's CLI will resolve the wrong repo path.
- `nonDifferentiatingSandbox` — `--sandbox` is omitted or explicitly `real`.

Wired into both `verify-entrypoint` and `verify-entrypoints`
(`packages/cli/src/index.ts`): warnings print alongside, and strictly after,
the existing verdict line, and never change either command's exit code. This
keeps the two layers separable — `classifyEntrypointResult` still answers
"did this command exit cleanly and say something," and
`auditDarwinEvolveCommand` answers "even so, was it pointed at anything real,
and could its signal have moved."

## 3. Consequences

- **Extends, not replaces, ADR-0002's trust model.** "Never trust a bare
  exit code as sufficient evidence of real work" (ADR-0002) now also means:
  never trust `live` alone to mean the entrypoint ran against the intended
  target with a signal that could differ from baseline.
- **No behavior changed for existing verdicts.** `bench`'s classification is
  unaffected (confirmed by test: no warning line for `npm test`); `darwin`'s
  `live`/`blocked`/`suspicious-silent` verdict and both CLI commands' exit
  codes are computed exactly as before — warnings are purely additive.
- **Scoped to the `evolve` subcommand pattern this repo actually
  configures.** `evolve-numeric` shares the same `argv[3]`-as-repo-path
  defect upstream but is not covered by `isDarwinEvolve`'s exact match on
  `'evolve'` (flagged by tonight's independent critic; not configured in
  this repo's `dream.config.json` today — follow-up, not rushed in).
- **Does not fix the underlying entrypoint.** `dream.config.json`'s darwin
  command itself is unchanged — repairing it (adding the repo argument,
  choosing a differentiating sandbox mode, pinning the npx invocation) is a
  distinct, human-reviewable config decision (see the night's Recommendation
  section), consistent with 2026-09-08's identical reasoning for its own,
  comparably-scoped candidate.
- **New CLI output only** — two additional `<label>: warning: …` log lines
  when a configured command matches the audited pattern; no new flags, no
  new exit-code branch.

## 4. Alternatives Considered

- **Parse `evolve`'s stdout leaderboard text for `Delta over baseline:
  +0.000` instead of auditing the command string.** Rejected: brittle
  (depends on exact third-party CLI output formatting surviving across
  `@metaharness/darwin` versions) and only catches defect #2, not #1 (a run
  against the wrong directory still prints a confident-looking leaderboard).
  The command-string audit catches both, requires no execution, and is
  immune to upstream output-format changes.
- **Fix `dream.config.json`'s darwin command directly tonight.** Rejected for
  tonight: a content change to the evaluator's own configuration is a
  distinct, separately-reviewable decision from "add one CLI audit
  function" — same reasoning 2026-09-08 applied to deferring its own
  `dream.config.json` edit recommendation.
- **Hard-fail `verify-entrypoints`' exit code when either defect is
  present.** Rejected: too strong for a first pass — these are advisory
  flags for human/future-automation review, not yet proven safe to gate CI
  on; mirrors ADR-0002's identical reasoning for not hard-failing on
  `suspicious-silent`.

## 5. Test Contract

1. `auditDarwinEvolveCommand` is pure (no I/O, no clock, no randomness),
   unit-tested for: both defects present (this repo's actual configured
   command), each defect alone, a correctly-shaped command (no warnings),
   and non-darwin-evolve commands (no-op) — `packages/cli/src/entrypoint.test.ts`.
2. `verify-entrypoint`/`verify-entrypoints` print the audit's warnings
   alongside the existing verdict line without changing either command's
   exit code, for both a single-command and a multi-entrypoint config
   (including confirming `bench` prints no warning) —
   `packages/cli/src/index.test.ts`.
3. Live receipt against this repo's real `dream.config.json`: both
   predicted warnings fire verbatim
   (`docs/dream-cycle/receipts/2026-12-03-verify-entrypoints-candidate-receipt.txt`),
   matching an independent baseline reproduction of the exact configured
   command against a disposable scratch copy
   (`docs/dream-cycle/receipts/2026-12-03-darwin-configured-cmd-receipt.txt`).
4. No pre-existing test weakened, removed, or modified; `npm test` baseline
   106/106 → candidate 114/114, 0 regressions.

## 6. References

- `@metaharness/darwin` `dist/cli.js` (installed via npx, read in full) —
  `const repoRoot = resolve(process.argv[3] ?? process.cwd())`.
- `@metaharness/darwin` `README.md`, "The evaluation substrate (ADR-101/102)"
  — degenerate `--sandbox real` manifold, `nicheEntropy = 0` (Grade A,
  official package docs, fetched directly).
- ADR-0002 §2, §3 — the `live`/`blocked`/`suspicious-silent` classifier this
  ADR extends.
- "Who Grades the Agent? Privilege Separation for Coding-Agent Benchmarks"
  (arXiv:2611.27860) — prior art for scorer-side trust boundaries (Grade B).
