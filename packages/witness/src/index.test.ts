import { describe, it, expect } from 'vitest';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { writeFileSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  stamp,
  verify,
  hashReport,
  witnessFromHash,
  normalizeCommit,
  verifySteps,
  embedWitness,
  verifyCommittedReport,
  WITNESS_DELIMITER,
} from './index.js';

const COMMIT = '68402755f017e0df5f493c6ee608218420540d17';

function refWitness(report: string, commit: string): string {
  const rh = createHash('sha256').update(report).digest('hex');
  return createHash('sha256').update(rh + commit).digest('hex');
}

describe('witness stamp', () => {
  it('matches an independent double-sha256 reference', () => {
    const report = '# Dream Cycle 2026-08-13\nverdict: INCONCLUSIVE\n';
    const w = stamp(report, COMMIT);
    expect(w.reportHash).toBe(createHash('sha256').update(report).digest('hex'));
    expect(w.witness).toBe(refWitness(report, COMMIT));
    expect(w.sessionCommit).toBe(COMMIT);
  });

  it('is deterministic', () => {
    expect(stamp('x', COMMIT).witness).toBe(stamp('x', COMMIT).witness);
  });

  it('hashReport handles Uint8Array and string identically', () => {
    const s = 'nebula';
    expect(hashReport(s)).toBe(hashReport(new TextEncoder().encode(s)));
  });

  it('witnessFromHash equals stamp.witness', () => {
    const report = 'body';
    const w = stamp(report, COMMIT);
    expect(witnessFromHash(w.reportHash, COMMIT)).toBe(w.witness);
  });

  it('rejects a bad commit', () => {
    expect(() => stamp('x', 'nothex!!')).toThrow(/hex/);
    expect(() => normalizeCommit('ZZZ')).toThrow();
  });

  it('lowercases + trims the commit', () => {
    expect(normalizeCommit('  68402755F017E0DF  ')).toBe('68402755f017e0df');
  });

  it('witnessFromHash rejects a non-64-hex report hash', () => {
    expect(() => witnessFromHash('abc', COMMIT)).toThrow(/64 hex/);
  });
});

describe('witness verify', () => {
  it('accepts a genuine stamp', () => {
    const report = 'genuine report bytes';
    const w = stamp(report, COMMIT);
    expect(verify(report, COMMIT, w.witness).ok).toBe(true);
  });

  it('accepts case-insensitively and trims', () => {
    const w = stamp('r', COMMIT);
    expect(verify('r', COMMIT, `  ${w.witness.toUpperCase()}  `).ok).toBe(true);
  });

  it('rejects a single-byte mutation of the report', () => {
    const w = stamp('report', COMMIT);
    const r = verify('reporu', COMMIT, w.witness);
    expect(r.ok).toBe(false);
    expect(r.reason).toMatch(/mismatch/);
  });

  it('rejects a different commit', () => {
    const w = stamp('report', COMMIT);
    const other = 'a'.repeat(40);
    expect(verify('report', other, w.witness).ok).toBe(false);
  });

  it('rejects a malformed claimed witness', () => {
    expect(verify('report', COMMIT, 'deadbeef').ok).toBe(false);
  });

  it('reports a bad-commit reason without throwing', () => {
    const r = verify('report', 'nothex', 'a'.repeat(64));
    expect(r.ok).toBe(false);
    expect(r.reason).toMatch(/hex/);
  });
});

describe('verifySteps text', () => {
  it('embeds the raw url and the double-hash recipe', () => {
    const t = verifySteps('https://example/raw');
    expect(t).toContain('https://example/raw');
    expect(t).toContain('sha256sum');
    expect(t).toContain('SESSION_COMMIT');
  });
});

describe('embedWitness / verifyCommittedReport (local, no-gist verification)', () => {
  const bodies = [
    '# Dream Cycle 2026-12-15\nSome findings here.\n',
    'no trailing newline',
    '',
    'multi\n\nparagraph\nreport\n',
    '非ASCII — café, emoji 🔥, 日本語',
  ];

  it.each(bodies)('round-trips exact pre-stamp bytes for %j', (preWitnessReport) => {
    const { report, witness } = embedWitness(preWitnessReport, COMMIT);
    const result = verifyCommittedReport(report, COMMIT, witness.witness);
    expect(result.ok).toBe(true);
    expect(result.expected.reportHash).toBe(witness.reportHash);
  });

  it('matches stamp() on the same pre-witness bytes', () => {
    const preWitnessReport = 'identical bytes in, identical hash out';
    const { witness } = embedWitness(preWitnessReport, COMMIT);
    expect(witness).toEqual(stamp(preWitnessReport, COMMIT));
  });

  it('includes a local (no-gist) recipe when no gistRawUrl is given', () => {
    const { report } = embedWitness('body', COMMIT);
    expect(report).toContain(WITNESS_DELIMITER);
    expect(report).toContain('no gist needed');
    expect(report).not.toContain('curl');
  });

  it('includes the gist recipe when gistRawUrl is given', () => {
    const { report } = embedWitness('body', COMMIT, 'https://example/raw');
    expect(report).toContain('curl -sL https://example/raw');
  });

  // The embedded no-gist recipe is prose shown to a human, not code this
  // library runs — it is only correct if someone actually executes it. An
  // earlier draft used an awk one-liner that silently appended a spurious
  // trailing newline (awk's `print` always emits one), which would have
  // made the printed verification instructions permanently fail for any
  // report not already ending in `\n` right before the delimiter — caught
  // by an independent review, not by the substring-only checks above. These
  // tests actually run the generated script end-to-end instead.
  it.each(bodies)('the embedded node recipe actually reproduces the witness, for %j', (preWitnessReport) => {
    const { report, witness } = embedWitness(preWitnessReport, COMMIT);
    const scriptMatch = report.match(/node -e '\n([\s\S]*?)\n'/);
    expect(scriptMatch).not.toBeNull();
    const script = scriptMatch![1];

    const dir = mkdtempSync(join(tmpdir(), 'witness-recipe-test-'));
    try {
      writeFileSync(join(dir, 'report.md'), report, 'utf8');
      // Write the extracted recipe to its own file and run *that*, rather
      // than passing it as a `node -e <string>` argument: an `-e`/`eval`
      // sink fed by anything other than a plain string literal reads, to a
      // static scanner, as "data interpreted as code" (CodeQL flagged
      // exactly this). The script here is self-generated and never
      // attacker-influenced, but running it as a file sidesteps that sink
      // shape entirely instead of asking for an exception to it.
      writeFileSync(join(dir, 'recipe.js'), script, 'utf8');
      const stdout = execFileSync('node', ['recipe.js'], { cwd: dir, encoding: 'utf8' });
      expect(JSON.parse(stdout)).toEqual({ reportHash: witness.reportHash, witness: witness.witness });
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('refuses a pre-witness report that already contains the delimiter', () => {
    expect(() => embedWitness(`already has ${WITNESS_DELIMITER}`, COMMIT)).toThrow(/delimiter/);
  });

  it('rejects a committed file mutated above the delimiter', () => {
    const { report, witness } = embedWitness('original body', COMMIT);
    const tampered = report.replace('original body', 'tampered body');
    const result = verifyCommittedReport(tampered, COMMIT, witness.witness);
    expect(result.ok).toBe(false);
    expect(result.reason).toMatch(/mismatch/);
  });

  it('reports a clear reason when the delimiter is missing entirely', () => {
    const result = verifyCommittedReport('no witness section here', COMMIT, 'a'.repeat(64));
    expect(result.ok).toBe(false);
    expect(result.reason).toMatch(/missing/);
  });

  it('illustrates why a whole-file hash of an already-stamped report can never match', () => {
    // Not a claim about any specific PR's content — just: appending bytes to
    // a string changes its hash, which is exactly what happens once a
    // Witness section (containing the pre-stamp hash) is written into a
    // report. embedWitness's delimiter exists so `verifyCommittedReport` can
    // still recover the original pre-stamp bytes despite this.
    const preWitnessReport = 'pretend pre-stamp report body';
    const { report } = embedWitness(preWitnessReport, COMMIT);
    const wholeFileHash = hashReport(report);
    const preStampHash = hashReport(preWitnessReport);
    expect(wholeFileHash).not.toBe(preStampHash);
  });
});
