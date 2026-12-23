import { describe, it, expect } from 'vitest';
import { classifyEntrypointResult, classifyConfiguredEntrypoints, checkEntrypointPinned } from './entrypoint.js';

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

describe('checkEntrypointPinned', () => {
  it('flags an unpinned scoped npx package (reproduces this repo\'s own darwin entrypoint pre-fix)', () => {
    const r = checkEntrypointPinned('npx @metaharness/darwin evolve --sandbox real');
    expect(r.pinned).toBe(false);
    expect(r.reason).toContain('@metaharness/darwin');
    expect(r.reason).toContain('no exact semver @version pin');
  });

  it('treats an exact-version-pinned scoped npx package as pinned', () => {
    const r = checkEntrypointPinned('npx @metaharness/darwin@0.16.1 evolve --sandbox real');
    expect(r.pinned).toBe(true);
  });

  it('flags an unpinned unscoped npx package', () => {
    const r = checkEntrypointPinned('npx tsx script.ts');
    expect(r.pinned).toBe(false);
  });

  it('treats an exact-version-pinned unscoped npx package as pinned', () => {
    const r = checkEntrypointPinned('npx tsx@4.19.0 script.ts');
    expect(r.pinned).toBe(true);
  });

  it('treats a non-npx command as trivially pinned (nothing to resolve from a registry)', () => {
    const r = checkEntrypointPinned('npm test');
    expect(r.pinned).toBe(true);
  });

  it('skips leading npx flags when locating the package token', () => {
    const r = checkEntrypointPinned('npx --yes @metaharness/darwin evolve');
    expect(r.pinned).toBe(false);
    expect(r.reason).toContain('@metaharness/darwin');
  });

  it('regression: a floating dist-tag (@latest) is NOT pinned, scoped or unscoped', () => {
    // An independent critic reviewing this candidate found an earlier draft reported
    // pinned:true here — the exact bypass this check exists to catch, since "@latest"
    // still resolves to whatever is currently published, same as no tag at all.
    expect(checkEntrypointPinned('npx @metaharness/darwin@latest evolve').pinned).toBe(false);
    expect(checkEntrypointPinned('npx tsx@latest script.ts').pinned).toBe(false);
  });

  it('regression: other floating dist-tags (@next, @canary, @beta) are NOT pinned', () => {
    expect(checkEntrypointPinned('npx @metaharness/darwin@next evolve').pinned).toBe(false);
    expect(checkEntrypointPinned('npx tsx@canary script.ts').pinned).toBe(false);
    expect(checkEntrypointPinned('npx tsx@beta script.ts').pinned).toBe(false);
  });

  it('treats a pre-release semver (e.g. 1.2.3-rc.1) as pinned', () => {
    expect(checkEntrypointPinned('npx tsx@1.2.3-rc.1 script.ts').pinned).toBe(true);
  });
});
