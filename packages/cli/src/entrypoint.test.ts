import { describe, it, expect } from 'vitest';
import { classifyEntrypointResult, classifyConfiguredEntrypoints, auditDarwinEvolveCommand } from './entrypoint.js';

describe('classifyEntrypointResult', () => {
  it('flags a nonzero exit as blocked (reproduces npx @metaharness/flywheel: no bin field)', () => {
    const r = classifyEntrypointResult({
      code: 1,
      stdout: '',
      stderr: 'npm error could not determine executable to run',
    });
    expect(r.verdict).toBe('blocked');
    expect(r.reason).toContain('could not determine executable to run');
  });

  it('flags exit 0 + empty stdout/stderr as suspicious-silent (reproduces npx @metaharness/redblue)', () => {
    const r = classifyEntrypointResult({ code: 0, stdout: '', stderr: '' });
    expect(r.verdict).toBe('suspicious-silent');
    expect(r.reason).toContain('indistinguishable from');
  });

  it('flags exit 0 + whitespace-only output as suspicious-silent, not live', () => {
    const r = classifyEntrypointResult({ code: 0, stdout: '  \n\t', stderr: '' });
    expect(r.verdict).toBe('suspicious-silent');
  });

  it('treats exit 0 + real stdout as live (reproduces npx @metaharness/darwin --version usage text)', () => {
    const r = classifyEntrypointResult({
      code: 0,
      stdout: 'usage: metaharness-darwin <evolve|bench|security> …',
      stderr: '',
    });
    expect(r.verdict).toBe('live');
  });

  it('treats exit 0 + stderr-only output as live (bench entrypoint may log to stderr)', () => {
    const r = classifyEntrypointResult({ code: 0, stdout: '', stderr: 'warning: slow test detected' });
    expect(r.verdict).toBe('live');
  });
});

describe('auditDarwinEvolveCommand', () => {
  it('flags this repo\'s configured darwin command for both defects (reproduced 2026-12-03)', () => {
    const a = auditDarwinEvolveCommand('npx @metaharness/darwin evolve --sandbox real');
    expect(a.isDarwinEvolve).toBe(true);
    expect(a.missingRepoArg).toBe(true);
    expect(a.repoArgToken).toBe('--sandbox');
    expect(a.nonDifferentiatingSandbox).toBe(true);
    expect(a.warnings).toHaveLength(2);
    expect(a.warnings[0]).toContain('missing <repo> positional');
    expect(a.warnings[1]).toContain('documented degenerate');
  });

  it('flags the missing-repo-arg defect alone when --sandbox is a genuine mode', () => {
    const a = auditDarwinEvolveCommand('npx @metaharness/darwin evolve --sandbox mock');
    expect(a.missingRepoArg).toBe(true);
    expect(a.nonDifferentiatingSandbox).toBe(false);
    expect(a.warnings).toHaveLength(1);
    expect(a.warnings[0]).toContain('missing <repo> positional');
  });

  it('flags the non-differentiating-sandbox defect alone when a repo path is given', () => {
    const a = auditDarwinEvolveCommand('npx @metaharness/darwin evolve .');
    expect(a.missingRepoArg).toBe(false);
    expect(a.repoArgToken).toBe('.');
    expect(a.nonDifferentiatingSandbox).toBe(true);
    expect(a.warnings).toHaveLength(1);
  });

  it('is clean for a correctly-shaped command (explicit repo + non-real sandbox)', () => {
    const a = auditDarwinEvolveCommand('npx @metaharness/darwin evolve . --sandbox mock');
    expect(a.missingRepoArg).toBe(false);
    expect(a.nonDifferentiatingSandbox).toBe(false);
    expect(a.warnings).toEqual([]);
  });

  it('is a no-op for commands that are not a darwin evolve invocation', () => {
    expect(auditDarwinEvolveCommand('npm test')).toEqual({
      isDarwinEvolve: false,
      repoArgToken: undefined,
      missingRepoArg: false,
      nonDifferentiatingSandbox: false,
      warnings: [],
    });
    expect(auditDarwinEvolveCommand('npx @metaharness/darwin version').isDarwinEvolve).toBe(false);
  });
});

describe('classifyConfiguredEntrypoints', () => {
  it('classifies every configured entrypoint, labelled with its key and command, in insertion order', async () => {
    const calls: string[] = [];
    const exec = async (cmd: string) => {
      calls.push(cmd);
      if (cmd === 'npm test') return { code: 0, stdout: '98 passed', stderr: '' };
      return { code: 1, stdout: '', stderr: 'npm error could not determine executable to run' };
    };
    const results = await classifyConfiguredEntrypoints({ bench: 'npm test', darwin: 'npx @metaharness/darwin' }, exec);
    expect(calls).toEqual(['npm test', 'npx @metaharness/darwin']);
    expect(results).toEqual([
      { label: 'bench', cmd: 'npm test', verdict: 'live', code: 0, reason: 'produced output' },
      {
        label: 'darwin',
        cmd: 'npx @metaharness/darwin',
        verdict: 'blocked',
        code: 1,
        reason: 'npm error could not determine executable to run',
      },
    ]);
  });

  it('skips entries with no configured command and never calls exec for them', async () => {
    const exec = async (cmd: string) => ({ code: 0, stdout: cmd, stderr: '' });
    const results = await classifyConfiguredEntrypoints({ bench: 'npm test', redblue: undefined }, exec);
    expect(results.map((r) => r.label)).toEqual(['bench']);
  });

  it('reproduces tonight\'s redblue symlink-dispatch footgun through the configured-entrypoints path', async () => {
    const exec = async () => ({ code: 0, stdout: '', stderr: '' });
    const results = await classifyConfiguredEntrypoints({ redblue: 'npx @metaharness/redblue' }, exec);
    expect(results[0].verdict).toBe('suspicious-silent');
  });
});
