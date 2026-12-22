import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

// Reads this repo's own real dream.config.json / .gitignore off disk — not a
// fixture — so these fail against the historically-broken strings and pass
// only once the repo's actual files are fixed.
const repoRoot = new URL('../../../', import.meta.url);
const config = JSON.parse(readFileSync(fileURLToPath(new URL('dream.config.json', repoRoot)), 'utf8'));
const gitignore = readFileSync(fileURLToPath(new URL('.gitignore', repoRoot)), 'utf8');

describe("this repo's darwin evaluatorEntrypoint", () => {
  it('passes a real <repo> positional to `darwin evolve`, not a bare --sandbox flag', () => {
    const darwinCmd: string = config.evaluatorEntrypoints.darwin;
    const afterEvolve = darwinCmd.split(/\s+evolve\s+/)[1];
    expect(afterEvolve).toBeDefined();
    const firstToken = afterEvolve.split(/\s+/)[0];
    // @metaharness/darwin's `evolve <repo> [...flags]` treats the first
    // token after `evolve` as the target repo; a token starting with `--`
    // is consumed as that positional instead, silently evaluating nothing
    // (reproduced live, independently, 2026-12-22: writes
    // ./--sandbox/.metaharness and reports a 0.000-delta no-op "baseline"
    // winner).
    expect(firstToken.startsWith('--')).toBe(false);
  });

  it('gitignores the darwin entrypoint\'s run-state side effects', () => {
    expect(gitignore).toMatch(/^--sandbox\/$/m);
    expect(gitignore).toMatch(/^\.metaharness\/$/m);
  });
});
