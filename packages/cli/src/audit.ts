/**
 * Supply-chain audit-severity classification.
 *
 * Reproduced 2026-12-28 (security-adversarial night, SCAN=supply-chain) on
 * this repo's own tree: `npm audit --json` (all deps) reports 23 advisories
 * (5 critical / 3 high / 13 moderate / 2 low) — all of them transitively
 * under the dev-only vitest/vite toolchain — while `npm audit --omit=dev
 * --json` reports zero. A human (or a nightly gate) skimming only the first
 * number sees "5 CRITICAL" and either panics or, after enough false alarms,
 * starts ignoring the signal entirely; skimming only `npm audit` without
 * `--omit=dev` conflates "my shipped code is exploitable" with "my test
 * runner's dependency tree has an advisory it never executes in production".
 * `classifyAuditSeverity` makes that distinction a pure, testable function
 * instead of a human eyeballing two different `npm audit` invocations.
 */

export interface AuditVulnerabilityCounts {
  info?: number;
  low?: number;
  moderate?: number;
  high?: number;
  critical?: number;
}

/** The shape `npm audit --json` emits under `.metadata.vulnerabilities`. */
export interface NpmAuditJson {
  metadata?: {
    vulnerabilities?: AuditVulnerabilityCounts;
  };
}

export type AuditVerdict = 'clear' | 'advisory' | 'blocked';

export interface AuditCheck {
  verdict: AuditVerdict;
  critical: number;
  high: number;
  reason: string;
}

/**
 * Classify one `npm audit --json` result. Pure — no I/O, no shelling out.
 *
 * - `blocked`: critical or high advisories reachable from the classified
 *   tree itself (i.e. this was called with the `--omit=dev` / prod-only
 *   report, or any report, and it has critical/high counts > 0).
 * - `advisory`: no critical/high in *this* report, but the caller should
 *   still surface moderate/low counts — informational, not a gate failure.
 * - `clear`: zero advisories of any severity.
 *
 * Callers wanting the dev-vs-prod distinction classify both
 * `npm audit --json` and `npm audit --omit=dev --json` and compare: a
 * `blocked` prod-only result is the only one that should fail a gate.
 */
export function classifyAuditSeverity(audit: NpmAuditJson): AuditCheck {
  const v = audit.metadata?.vulnerabilities ?? {};
  const critical = v.critical ?? 0;
  const high = v.high ?? 0;
  const moderate = v.moderate ?? 0;
  const low = v.low ?? 0;
  const info = v.info ?? 0;
  const total = critical + high + moderate + low + info;

  if (critical > 0 || high > 0) {
    return {
      verdict: 'blocked',
      critical,
      high,
      reason: `${critical} critical, ${high} high — this report's tree is exploitable, not merely advisory`,
    };
  }
  if (total > 0) {
    return {
      verdict: 'advisory',
      critical,
      high,
      reason: `${total} advisor${total === 1 ? 'y' : 'ies'} (moderate=${moderate}, low=${low}, info=${info}), none critical/high`,
    };
  }
  return { verdict: 'clear', critical: 0, high: 0, reason: '0 advisories' };
}

/**
 * Compare a dev-inclusive audit against a prod-only (`--omit=dev`) audit of
 * the same tree and say whether the critical/high advisories are actually
 * reachable in production, or confined to dev-only tooling.
 *
 * Limitation: this trusts package.json's own dependency/devDependency
 * classification, which is exactly what `npm audit --omit=dev` trusts. A
 * production-reachable package mis-tagged as a devDependency would be
 * reported `confinedToDev: true` even though it ships — not a flaw this
 * function introduces, but a caller gating on `confinedToDev` inherits it.
 */
export function classifySupplyChainExposure(
  allDeps: NpmAuditJson,
  prodOnly: NpmAuditJson,
): { all: AuditCheck; prod: AuditCheck; confinedToDev: boolean } {
  const all = classifyAuditSeverity(allDeps);
  const prod = classifyAuditSeverity(prodOnly);
  const confinedToDev = all.verdict === 'blocked' && prod.verdict !== 'blocked';
  return { all, prod, confinedToDev };
}
