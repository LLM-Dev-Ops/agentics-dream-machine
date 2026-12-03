/**
 * Entrypoint-liveness classification.
 *
 * Reproduced 2026-08-13 (security-adversarial night, SCAN=redblue): running
 * `npx @metaharness/redblue <any subcommand>` — the exact command this repo's
 * own `dream.config.json` documents as the SCAN=redblue evaluator entrypoint —
 * exits 0 with zero bytes on both stdout and stderr, for every subcommand
 * tried. The package's CLI guards its dispatch with the classic ESM idiom
 * `import.meta.url === \`file://${process.argv[1]}\``, which fails once the
 * executable is reached through the symlink npm/npx always create for a
 * package's `bin` entry, so the dispatch body silently never runs. Exit 0 +
 * silence is indistinguishable from "ran clean, zero findings" to anything
 * that only checks the exit code — exactly what STEP 5-9 of the compiled
 * nightly prompt would otherwise do. Any evaluator entrypoint result should
 * route through here before the pipeline is allowed to record EVALUATED=yes.
 */

export interface ExecResult {
  code: number;
  stdout: string;
  stderr: string;
}

export type EntrypointVerdict = 'live' | 'suspicious-silent' | 'blocked';

export interface EntrypointCheck {
  verdict: EntrypointVerdict;
  code: number;
  reason: string;
}

/** Classify a completed entrypoint invocation. Pure — no I/O. */
export function classifyEntrypointResult(r: ExecResult): EntrypointCheck {
  if (r.code !== 0) {
    return {
      verdict: 'blocked',
      code: r.code,
      reason: r.stderr.trim() || `exited ${r.code} with no stderr`,
    };
  }
  if (r.stdout.trim() === '' && r.stderr.trim() === '') {
    return {
      verdict: 'suspicious-silent',
      code: r.code,
      reason:
        'exit 0 with empty stdout and stderr — indistinguishable from "ran clean, zero findings"; ' +
        'do not record EVALUATED=yes from this result alone',
    };
  }
  return { verdict: 'live', code: r.code, reason: 'produced output' };
}

/**
 * Static audit of a `metaharness-darwin evolve` command string, independent of
 * whatever `classifyEntrypointResult` says about its exit code/output.
 *
 * Reproduced 2026-12-03 (security-adversarial night): this repo's own
 * `dream.config.json#evaluatorEntrypoints.darwin` — `npx @metaharness/darwin
 * evolve --sandbox real` — is `live` (exit 0, non-empty stdout) by every
 * existing check, yet it is doing something other than evaluating this repo:
 *
 * 1. **Missing `<repo>` positional.** Darwin's CLI resolves the target repo as
 *    `resolve(process.argv[3] ?? cwd())` — the literal next token after
 *    `evolve`, not a `--repo` flag. With no repo given, that token is
 *    `--sandbox`, so Darwin treats the *string* `"--sandbox"` as the repo
 *    path. Running the exact configured command from this repo's own root
 *    reproducibly creates `./--sandbox/.metaharness/` and evolves that empty,
 *    just-created directory — never this repository — leaving untracked
 *    filesystem debris behind on every invocation.
 * 2. **Non-differentiating `--sandbox`.** Even with a correct repo path,
 *    `--sandbox real` (the default) scores every mutated harness surface via
 *    the target repo's own test command, which upstream documents as
 *    degenerate (README "The evaluation substrate", ADR-099/102 in
 *    `ruvnet/metaharness`): `finalScore` is flat across all variants and no
 *    non-baseline variant can ever win. Confirmed by running this exact
 *    command tonight: `Delta over baseline: +0.000`, winner = baseline.
 *
 * Either defect alone means `EVALUATED=yes` built on this entrypoint's `live`
 * verdict is not evidence a harness-surface candidate was meaningfully
 * evaluated — the same "a bare success signal isn't proof of real work" gap
 * ADR-0002 named for `live`/`suspicious-silent`, one layer deeper: `live` can
 * still mean "ran against the wrong target" or "ran against the right target
 * with a signal that cannot move." Pure string analysis — no execution.
 */
export interface DarwinEvolveAudit {
  /** Whether `cmd` looks like an `evolve` invocation of `@metaharness/darwin` / `metaharness-darwin`. */
  isDarwinEvolve: boolean;
  /** The token Darwin's CLI would resolve as its repo path (`argv[3]`-equivalent), if any. */
  repoArgToken: string | undefined;
  /** True when that token is absent or itself a flag, so Darwin silently targets the wrong path. */
  missingRepoArg: boolean;
  /** True when `--sandbox` is omitted or explicitly `real` (the degenerate, non-differentiating default). */
  nonDifferentiatingSandbox: boolean;
  warnings: string[];
}

/** Classify a `metaharness-darwin evolve` command's argument shape. Pure — no I/O. */
export function auditDarwinEvolveCommand(cmd: string): DarwinEvolveAudit {
  const tokens = cmd.trim().split(/\s+/).filter(Boolean);
  const evolveIdx = tokens.indexOf('evolve');
  const isDarwinEvolve = evolveIdx !== -1 && tokens.some((t) => t.includes('darwin'));
  if (!isDarwinEvolve) {
    return { isDarwinEvolve, repoArgToken: undefined, missingRepoArg: false, nonDifferentiatingSandbox: false, warnings: [] };
  }

  const repoArgToken = tokens[evolveIdx + 1];
  const missingRepoArg = !repoArgToken || repoArgToken.startsWith('-');

  const sandboxIdx = tokens.indexOf('--sandbox');
  const sandboxValue = sandboxIdx === -1 ? undefined : tokens[sandboxIdx + 1];
  const nonDifferentiatingSandbox = sandboxValue === undefined || sandboxValue === 'real';

  const warnings: string[] = [];
  if (missingRepoArg) {
    warnings.push(
      `missing <repo> positional after "evolve" — darwin resolves the repo from the next token, ` +
        `not a flag, so "${repoArgToken ?? '(nothing — falls back to cwd)'}" is parsed as the target ` +
        `repo path; reproduced 2026-12-03: this exact command creates "./${repoArgToken ?? ''}" and ` +
        `evolves that instead of the intended repo`,
    );
  }
  if (nonDifferentiatingSandbox) {
    warnings.push(
      `--sandbox real (explicit or default-omitted) scores every mutated harness surface via the ` +
        `repo's own test command — documented degenerate (README "The evaluation substrate", ` +
        `ADR-099/102): finalScore stays flat and no non-baseline variant can ever win; EVALUATED=yes ` +
        `from this entrypoint alone is not evidence a harness-surface candidate was evaluated`,
    );
  }
  return { isDarwinEvolve, repoArgToken, missingRepoArg, nonDifferentiatingSandbox, warnings };
}

/** One configured evaluator entrypoint's classification, labelled with its config key + command. */
export interface ConfiguredEntrypointResult extends EntrypointCheck {
  label: string;
  cmd: string;
}

/**
 * Run every configured evaluatorEntrypoints command (e.g. from dream.config.json)
 * through {@link classifyEntrypointResult}. This is the wiring ADR-0002 §3 named
 * and explicitly deferred: "does not yet auto-wire evaluatorEntrypoints through
 * the classifier inside the compiled prompt itself." Entries with no command are
 * skipped. Execution order follows Object.entries insertion order; each command
 * runs sequentially so a hanging entrypoint doesn't obscure which label stalled.
 */
export async function classifyConfiguredEntrypoints(
  entrypoints: Record<string, string | undefined>,
  exec: (cmd: string) => Promise<ExecResult>,
): Promise<ConfiguredEntrypointResult[]> {
  const results: ConfiguredEntrypointResult[] = [];
  for (const [label, cmd] of Object.entries(entrypoints)) {
    if (!cmd) continue;
    const r = await exec(cmd);
    results.push({ label, cmd, ...classifyEntrypointResult(r) });
  }
  return results;
}
