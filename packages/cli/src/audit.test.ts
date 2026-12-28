import { describe, it, expect } from 'vitest';
import { classifyAuditSeverity, classifySupplyChainExposure } from './audit.js';

describe('classifyAuditSeverity', () => {
  it('flags critical advisories as blocked (reproduces this repo\'s own all-deps npm audit tonight: 5 critical / 3 high)', () => {
    const r = classifyAuditSeverity({
      metadata: { vulnerabilities: { info: 0, low: 2, moderate: 13, high: 3, critical: 5 } },
    });
    expect(r.verdict).toBe('blocked');
    expect(r.critical).toBe(5);
    expect(r.high).toBe(3);
  });

  it('flags high-only advisories (no critical) as blocked', () => {
    const r = classifyAuditSeverity({ metadata: { vulnerabilities: { high: 1 } } });
    expect(r.verdict).toBe('blocked');
  });

  it('flags moderate/low-only advisories as advisory, not blocked', () => {
    const r = classifyAuditSeverity({ metadata: { vulnerabilities: { moderate: 2, low: 1 } } });
    expect(r.verdict).toBe('advisory');
    expect(r.reason).toContain('none critical/high');
  });

  it('treats zero advisories as clear (reproduces this repo\'s own npm audit --omit=dev tonight)', () => {
    const r = classifyAuditSeverity({ metadata: { vulnerabilities: {} } });
    expect(r.verdict).toBe('clear');
  });

  it('treats a missing metadata.vulnerabilities field as clear rather than throwing', () => {
    const r = classifyAuditSeverity({});
    expect(r.verdict).toBe('clear');
  });
});

describe('classifySupplyChainExposure', () => {
  it('marks critical/high confined to dev when the prod-only report is clear (reproduces tonight exactly)', () => {
    const allDeps = { metadata: { vulnerabilities: { low: 2, moderate: 13, high: 3, critical: 5 } } };
    const prodOnly = { metadata: { vulnerabilities: {} } };
    const r = classifySupplyChainExposure(allDeps, prodOnly);
    expect(r.all.verdict).toBe('blocked');
    expect(r.prod.verdict).toBe('clear');
    expect(r.confinedToDev).toBe(true);
  });

  it('does not claim confined-to-dev when the prod-only report is itself blocked', () => {
    const allDeps = { metadata: { vulnerabilities: { critical: 1 } } };
    const prodOnly = { metadata: { vulnerabilities: { critical: 1 } } };
    const r = classifySupplyChainExposure(allDeps, prodOnly);
    expect(r.confinedToDev).toBe(false);
  });

  it('is not confined-to-dev when neither report is blocked (nothing to confine)', () => {
    const allDeps = { metadata: { vulnerabilities: { moderate: 1 } } };
    const prodOnly = { metadata: { vulnerabilities: {} } };
    const r = classifySupplyChainExposure(allDeps, prodOnly);
    expect(r.confinedToDev).toBe(false);
  });
});
