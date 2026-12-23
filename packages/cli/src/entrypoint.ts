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

/** One configured evaluator entrypoint's classification, labelled with its config key + command. */
export interface ConfiguredEntrypointResult extends EntrypointCheck {
  label: string;
  cmd: string;
}

/**
 * Supply-chain pin check for an entrypoint command.
 *
 * Reproduced 2026-12-23 (security-adversarial night, SCAN=supply-chain): this
 * repo's own `dream.config.json#evaluatorEntrypoints.darwin` has read
 * `npx @metaharness/darwin evolve --sandbox real` — no `@version` — since
 * 2026-08-13 (flagged as a risk in that night's report, never remediated).
 * `@metaharness/darwin` is a real, actively-published package (0.10.2 then,
 * 0.16.1 now) — an unpinned `npx` invocation resolves to whatever its
 * "latest" dist-tag happens to be at the moment this autonomous session
 * executes it, every single night, with no record of what code that was.
 * This is the control plane's own bounded-Darwin evaluator: a compromised or
 * swapped "latest" publish would be trusted and run sight-unseen.
 */
export interface SupplyChainCheck {
  pinned: boolean;
  reason?: string;
}

/**
 * Pure static check: does an `npx`-invoked package in `cmd` pin an exact
 * semver version? Non-`npx` commands (e.g. `npm test`) are trivially pinned
 * — there is no floating registry resolution to distrust. Deliberately
 * conservative: a package that would in fact resolve from this repo's own
 * `node_modules` (already pinned via `package.json`/lockfile) is still
 * flagged, since this check has no visibility into that and a false warning
 * is the safe direction for a nightly, unattended control-plane entrypoint.
 *
 * An independent critic (2026-12-23) found an earlier draft of this function
 * reported `pinned: true` for `npx <pkg>@latest` and other floating
 * dist-tags (`@next`, `@canary`, `@beta`, …) — exactly the bypass this
 * check exists to catch, since `@latest` still resolves at run time. The
 * version suffix must look like a semver, not merely contain `@`.
 */
const SEMVER_RE = /^\d+(?:\.\d+){0,2}(?:[-+][\w.]+)?$/;

export function checkEntrypointPinned(cmd: string): SupplyChainCheck {
  const m = /\bnpx\b\s+(.*)/.exec(cmd);
  if (!m) return { pinned: true };
  const pkg = m[1].trim().split(/\s+/).find((tok) => !tok.startsWith('-'));
  if (!pkg) return { pinned: true };
  // Scoped packages (@scope/name) start with '@'; that leading '@' is not a
  // version separator, so only a LATER '@' (scoped) or ANY '@' (unscoped)
  // introduces a version/tag suffix.
  const lastAt = pkg.lastIndexOf('@');
  const hasVersionSep = pkg.startsWith('@') ? lastAt > 0 : lastAt >= 0;
  const suffix = hasVersionSep ? pkg.slice(lastAt + 1) : '';
  if (hasVersionSep && SEMVER_RE.test(suffix)) return { pinned: true };
  return {
    pinned: false,
    reason:
      `npx package "${pkg}" has no exact semver @version pin — an unattended run resolves to ` +
      'whatever a floating tag (default "latest", or an explicit "@latest"/"@next"/etc.) is ' +
      'published at execution time, trusting a tag this engine does not control',
  };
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
