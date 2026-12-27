import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { classifyEntrypointResult, type ExecResult } from './entrypoint.js';

const here = dirname(fileURLToPath(import.meta.url));

/**
 * 2026-12-27 (dream-cycle, evaluation-adapters night, SCAN=flywheel,darwin).
 *
 * This repo's own dream.config.json configured `bench` and `darwin` as
 * evaluatorEntrypoints but never `flywheel`, despite README.md and ADR-0001
 * naming `@metaharness/flywheel` as the designated STEP 13-14 promotion-gate
 * backend. Reads the real on-disk dream.config.json (not a fixture) and
 * asserts the gap is closed with the command that actually dispatches:
 * `npx @metaharness/flywheel ...` fails (`npm error could not determine
 * executable to run` — the scoped package has no `bin`), while
 * `npx metaharness flywheel` reaches it through the host CLI's subcommand
 * dispatch. See the doc comment on EvaluatorEntrypoints.flywheel.
 */
describe('dream.config.json flywheel entrypoint', () => {
  const config = JSON.parse(
    readFileSync(resolve(here, '../../../dream.config.json'), 'utf-8'),
  );

  it('configures a non-empty flywheel evaluator entrypoint', () => {
    expect(typeof config.evaluatorEntrypoints?.flywheel).toBe('string');
    expect(config.evaluatorEntrypoints.flywheel.length).toBeGreaterThan(0);
  });

  it('uses the host metaharness CLI dispatch form, not the unexecutable scoped package directly', () => {
    const cmd: string = config.evaluatorEntrypoints.flywheel;
    expect(cmd).toMatch(/\bmetaharness\s+flywheel\b/);
    expect(cmd).not.toMatch(/@metaharness\/flywheel/);
  });
});

/**
 * classifyEntrypointResult should route the real live output captured
 * tonight to 'live', confirming the generic classifier (already wired via
 * ADR-0002's classifyConfiguredEntrypoints) needs no source change to pick
 * up a third configured entrypoint.
 */
describe('flywheel live invocation classification', () => {
  it('classifies the real "npx metaharness flywheel" usage-banner output as live', () => {
    const liveResult: ExecResult = {
      code: 0,
      stdout:
        'metaharness flywheel — a verifiable self-improvement loop for agent harnesses.\n\n' +
        '  metaharness flywheel run <config.mjs> [--out bundle.json] [--generations N]\n',
      stderr: '',
    };
    expect(classifyEntrypointResult(liveResult)).toEqual({
      verdict: 'live',
      code: 0,
      reason: 'produced output',
    });
  });

  it('classifies the unexecutable scoped-package form as blocked, not silent', () => {
    const brokenResult: ExecResult = {
      code: 1,
      stdout: '',
      stderr: 'npm error could not determine executable to run',
    };
    const check = classifyEntrypointResult(brokenResult);
    expect(check.verdict).toBe('blocked');
    expect(check.code).toBe(1);
  });
});
