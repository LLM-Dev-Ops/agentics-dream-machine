import { describe, it, expect } from 'vitest';
import {
  emptyLedger,
  parseLedger,
  appendRow,
  renderRow,
  verifyLedger,
  learningSignals,
  verdictStats,
  escapeCell,
  splitMultiValue,
  extractIds,
  LEDGER_COLUMNS,
  type LedgerRow,
} from './index.js';

function row(over: Partial<LedgerRow> = {}): LedgerRow {
  return {
    date: '2026-08-13',
    deep: 'security-adversarial',
    finding: 'add indirect prompt injection family',
    issue: '#180',
    pr: '#181',
    evaluated: 'yes',
    verdict: 'ACCEPT',
    effect: 'n=6',
    witness: '398c71a6',
    priorFates: 'first night',
    ...over,
  };
}

describe('ledger round-trip', () => {
  it('empty ledger has the 10-column header + divider', () => {
    const l = emptyLedger();
    expect(l).toContain('| Date |');
    expect(l).toContain('Prior-night fates');
    expect(LEDGER_COLUMNS).toHaveLength(10);
    expect(parseLedger(l).rows).toHaveLength(0);
  });

  it('append then parse recovers the row', () => {
    const l = appendRow(emptyLedger(), row());
    const { rows, warnings } = parseLedger(l);
    expect(warnings).toEqual([]);
    expect(rows).toHaveLength(1);
    expect(rows[0].verdict).toBe('ACCEPT');
    expect(rows[0].finding).toBe('add indirect prompt injection family');
  });

  it('append adds EXACTLY one row and keeps the schema (property)', () => {
    let l = emptyLedger();
    for (let i = 0; i < 25; i++) {
      const before = parseLedger(l).rows.length;
      l = appendRow(l, row({ date: `2026-08-${String((i % 28) + 1).padStart(2, '0')}` }));
      const after = parseLedger(l).rows.length;
      expect(after).toBe(before + 1);
    }
    expect(parseLedger(l).rows).toHaveLength(25);
    // Header still intact and unique.
    expect((l.match(/\| Date \|/g) ?? []).length).toBe(1);
  });

  it('appends to a ledger that had no trailing newline', () => {
    const l = appendRow('| Date | Deep | Finding | Issue | PR | Evaluated? | Verdict | Effect | Witness | Prior-night fates |\n| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |', row());
    expect(parseLedger(l).rows).toHaveLength(1);
  });

  it('bootstraps a header when appending to empty string', () => {
    const l = appendRow('', row());
    expect(l).toContain('| Date |');
    expect(parseLedger(l).rows).toHaveLength(1);
  });
});

describe('cell escaping', () => {
  it('escapes pipes and newlines so a row cannot break the table', () => {
    const l = appendRow(emptyLedger(), row({ finding: 'a | b\nc' }));
    expect(parseLedger(l).rows).toHaveLength(1);
    expect(renderRow(row({ finding: 'a | b' }))).toContain('a \\| b');
    expect(escapeCell('x\ny')).toBe('x y');
  });
});

describe('verifyLedger', () => {
  it('accepts a valid ledger', () => {
    const l = appendRow(appendRow(emptyLedger(), row()), row({ date: '2026-08-14', verdict: 'REJECT' }));
    const r = verifyLedger(l);
    expect(r.ok).toBe(true);
    expect(r.rowCount).toBe(2);
  });

  it('flags an out-of-range verdict', () => {
    const l = appendRow(emptyLedger(), row({ verdict: 'MAYBE' }));
    const r = verifyLedger(l);
    expect(r.ok).toBe(false);
    expect(r.errors.join()).toMatch(/verdict/);
  });

  it('flags a bad date and bad evaluated value', () => {
    const l = appendRow(emptyLedger(), row({ date: 'yesterday', evaluated: 'perhaps' }));
    const r = verifyLedger(l);
    expect(r.errors.join()).toMatch(/date/);
    expect(r.errors.join()).toMatch(/evaluated/);
  });

  it('flags a missing header', () => {
    const r = verifyLedger('just some text, no table');
    expect(r.ok).toBe(false);
    expect(r.errors.join()).toMatch(/header/);
  });

  it('accepts a federation night\'s compound verdict cell when every sub-verdict is valid', () => {
    const l = appendRow(emptyLedger(), row({ verdict: 'ACCEPT / INCONCLUSIVE', evaluated: 'partial' }));
    const r = verifyLedger(l);
    expect(r.ok).toBe(true);
  });

  it('still rejects a compound verdict cell containing one invalid sub-verdict', () => {
    const l = appendRow(emptyLedger(), row({ verdict: 'ACCEPT / MAYBE' }));
    const r = verifyLedger(l);
    expect(r.ok).toBe(false);
    expect(r.errors.join()).toMatch(/verdict/);
  });

  it('reproduces 0 errors against this repo\'s real historical rows 2-6 (regression)', () => {
    // Exact cell values from docs/dream-cycle/LEDGER.md as of 2026-09-08 — the
    // 9 pre-existing errors this fix retires without touching the ledger file.
    let l = emptyLedger();
    l = appendRow(l, row({ verdict: 'ACCEPT / INCONCLUSIVE', evaluated: 'partial' }));
    l = appendRow(l, row({ verdict: 'INCONCLUSIVE', evaluated: 'partial' }));
    l = appendRow(l, row({ verdict: 'ACCEPT / INCONCLUSIVE', evaluated: 'partial' }));
    l = appendRow(l, row({ verdict: 'ACCEPT / REJECT / INCONCLUSIVE', evaluated: 'partial' }));
    l = appendRow(l, row({ verdict: 'ACCEPT / REJECT', evaluated: 'partial' }));
    expect(verifyLedger(l).errors).toEqual([]);
  });
});

describe('splitMultiValue / extractIds', () => {
  it('splits a slash-delimited cell into trimmed tokens', () => {
    expect(splitMultiValue('ACCEPT / REJECT / INCONCLUSIVE')).toEqual(['ACCEPT', 'REJECT', 'INCONCLUSIVE']);
    expect(splitMultiValue('ACCEPT')).toEqual(['ACCEPT']);
  });

  it('extracts every #id out of a multi-PR cell', () => {
    expect(extractIds('reuse open-claude-code#17, metaharness#22/#172/#222; rvm#52')).toEqual([
      '17', '22', '172', '222', '52',
    ]);
    expect(extractIds('#24')).toEqual(['24']);
    expect(extractIds('NONE')).toEqual([]);
  });
});

describe('learning signals', () => {
  it('detects a zero-merge streak when no PR is known-merged', () => {
    let l = emptyLedger();
    for (let i = 0; i < 14; i++) l = appendRow(l, row({ pr: `#${100 + i}`, verdict: 'INCONCLUSIVE' }));
    const { rows } = parseLedger(l);
    const s = learningSignals(rows, { mergedPrNumbers: new Set() });
    expect(s.zeroMergeStreak).toBe(true);
  });

  it('clears the zero-merge streak when a PR merged', () => {
    let l = emptyLedger();
    for (let i = 0; i < 14; i++) l = appendRow(l, row({ pr: `#${100 + i}` }));
    const { rows } = parseLedger(l);
    const s = learningSignals(rows, { mergedPrNumbers: new Set(['105']) });
    expect(s.zeroMergeStreak).toBe(false);
    expect(s.mergeStatusUnknown).toBe(false);
  });

  it('reports merge status unknown instead of a false zero-merge streak when ground truth is omitted', () => {
    // This is the real-world default: neither production call site
    // (`ledger signals` CLI, the TUI) supplies mergedPrNumbers today. Absence
    // of ground truth must never be reported as a confirmed zero-merge night.
    let l = emptyLedger();
    for (let i = 0; i < 14; i++) l = appendRow(l, row({ pr: `#${100 + i}` }));
    const { rows } = parseLedger(l);
    const s = learningSignals(rows);
    expect(s.zeroMergeStreak).toBe(false);
    expect(s.mergeStatusUnknown).toBe(true);
  });

  it('merge status is not unknown when the window has no PR references at all', () => {
    const { rows } = parseLedger(appendRow(emptyLedger(), row({ pr: 'NONE' })));
    const s = learningSignals(rows);
    expect(s.mergeStatusUnknown).toBe(false);
    expect(s.zeroMergeStreak).toBe(false);
  });

  it('detects duplicate directions repeated >= 3 times', () => {
    let l = emptyLedger();
    for (let i = 0; i < 3; i++) l = appendRow(l, row({ finding: 'improve router calibration loop' }));
    l = appendRow(l, row({ finding: 'totally different thing here' }));
    const { rows } = parseLedger(l);
    const s = learningSignals(rows);
    expect(s.duplicateDirections.some((d) => d.includes('router'))).toBe(true);
  });

  it('detects a low-score streak (last 3 < 5)', () => {
    const { rows } = parseLedger(appendRow(emptyLedger(), row()));
    expect(learningSignals(rows, { recentScores: [7, 4, 3, 2] }).lowScoreStreak).toBe(true);
    expect(learningSignals(rows, { recentScores: [7, 4, 6] }).lowScoreStreak).toBe(false);
  });

  it('detects a blocked-eval streak', () => {
    let l = emptyLedger();
    for (let i = 0; i < 5; i++) l = appendRow(l, row({ evaluated: 'blocked', verdict: 'INCONCLUSIVE' }));
    const { rows } = parseLedger(l);
    expect(learningSignals(rows).blockedEvalStreak).toBe(true);
  });

  it('clears the zero-merge streak from a merge buried in a multi-id PR cell', () => {
    let l = emptyLedger();
    for (let i = 0; i < 13; i++) l = appendRow(l, row({ pr: `#${100 + i}` }));
    l = appendRow(l, row({ pr: 'reuse open-claude-code#17, metaharness#22/#172/#222; rvm#52' }));
    const { rows } = parseLedger(l);
    // Only the buried id merged — a single-match prNumber() would have missed it.
    expect(learningSignals(rows, { mergedPrNumbers: new Set(['172']) }).zeroMergeStreak).toBe(false);
  });
});

describe('verdictStats', () => {
  it('counts verdicts', () => {
    let l = emptyLedger();
    l = appendRow(l, row({ verdict: 'ACCEPT' }));
    l = appendRow(l, row({ verdict: 'REJECT' }));
    l = appendRow(l, row({ verdict: 'INCONCLUSIVE' }));
    l = appendRow(l, row({ verdict: 'INCONCLUSIVE' }));
    const s = verdictStats(parseLedger(l).rows);
    expect(s).toEqual({ ACCEPT: 1, REJECT: 1, INCONCLUSIVE: 2, other: 0 });
  });

  it('counts every sub-verdict of a compound cell, not just the first', () => {
    const l = appendRow(emptyLedger(), row({ verdict: 'ACCEPT / REJECT / INCONCLUSIVE' }));
    const s = verdictStats(parseLedger(l).rows);
    expect(s).toEqual({ ACCEPT: 1, REJECT: 1, INCONCLUSIVE: 1, other: 0 });
  });

  it('still buckets an unrecognized verdict as other', () => {
    const l = appendRow(emptyLedger(), row({ verdict: 'MAYBE' }));
    const s = verdictStats(parseLedger(l).rows);
    expect(s.other).toBe(1);
  });

  it('matches the real ledger: rows 2-6 stop falling into "other"', () => {
    let l = emptyLedger();
    l = appendRow(l, row({ verdict: 'ACCEPT' })); // row 1 (2026-08-13)
    l = appendRow(l, row({ verdict: 'ACCEPT / INCONCLUSIVE' })); // row 2
    l = appendRow(l, row({ verdict: 'INCONCLUSIVE' })); // row 3
    l = appendRow(l, row({ verdict: 'ACCEPT / INCONCLUSIVE' })); // row 4
    l = appendRow(l, row({ verdict: 'ACCEPT / REJECT / INCONCLUSIVE' })); // row 5
    l = appendRow(l, row({ verdict: 'ACCEPT / REJECT' })); // row 6
    l = appendRow(l, row({ verdict: 'ACCEPT' })); // row 7 (2026-09-08)
    const s = verdictStats(parseLedger(l).rows);
    expect(s.other).toBe(0);
  });
});
