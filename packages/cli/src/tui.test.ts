import { describe, expect, it } from 'vitest';
import { renderDashboard, bySurface } from './tui.js';

const ESC = /\x1b\[[0-9;]*m/;

const LEDGER = `| Date | Deep | Finding | Issue | PR | Evaluated? | Verdict | Effect | Witness | Prior-night fates |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 2026-08-13 | security-adversarial | first finding | #1 | #2 | yes | ACCEPT | ok | abcd1234 | none |
| 2026-08-14 | developer-experience | second finding | #3 | #4 | yes | REJECT | ok | ef567890 | none |
| 2026-08-15 | developer-experience | third finding | #5 | #6 | no | INCONCLUSIVE | ok | aa11bb22 | none |
`;

describe('renderDashboard --no-color', () => {
  it('emits no ANSI escape sequences at all, including in the verdict column', () => {
    const out = renderDashboard(LEDGER, { noColor: true, repo: 'org/repo' });
    expect(ESC.test(out)).toBe(false);
  });

  it('still shows every verdict value as plain text', () => {
    const out = renderDashboard(LEDGER, { noColor: true });
    expect(out).toContain('ACCEPT');
    expect(out).toContain('REJECT');
    expect(out).toContain('INCONCLUSIVE');
  });
});

describe('renderDashboard with color', () => {
  it('colors each verdict distinctly (ACCEPT green, REJECT red, INCONCLUSIVE yellow)', () => {
    const out = renderDashboard(LEDGER);
    expect(out).toContain('\x1b[32mACCEPT');
    expect(out).toContain('\x1b[31mREJECT');
    expect(out).toContain('\x1b[33mINCONCLUSIVE');
  });
});

describe('renderDashboard general shape', () => {
  it('renders the empty-ledger placeholder when there are no rows', () => {
    const out = renderDashboard('| Date | Deep | Finding | Issue | PR | Evaluated? | Verdict | Effect | Witness | Prior-night fates |\n| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |\n');
    expect(out).toContain('no dream nights yet');
  });

  it('includes the repo name in the header when provided', () => {
    const out = renderDashboard(LEDGER, { repo: 'LLM-Dev-Ops/agentics-dream-machine', noColor: true });
    expect(out).toContain('LLM-Dev-Ops/agentics-dream-machine');
  });

  it('limits recent rows to the requested count, most recent first', () => {
    const out = renderDashboard(LEDGER, { noColor: true, limit: 1 });
    expect(out).toContain('third finding');
    expect(out).not.toContain('second finding');
    expect(out).not.toContain('first finding');
  });
});

describe('bySurface', () => {
  it('counts rows per deep surface', () => {
    const { rows } = { rows: [
      { date: '', deep: 'a', finding: '', issue: '', pr: '', evaluated: '', verdict: '', effect: '', witness: '', priorFates: '' },
      { date: '', deep: 'a', finding: '', issue: '', pr: '', evaluated: '', verdict: '', effect: '', witness: '', priorFates: '' },
      { date: '', deep: 'b', finding: '', issue: '', pr: '', evaluated: '', verdict: '', effect: '', witness: '', priorFates: '' },
    ] };
    expect(bySurface(rows)).toEqual({ a: 2, b: 1 });
  });
});
