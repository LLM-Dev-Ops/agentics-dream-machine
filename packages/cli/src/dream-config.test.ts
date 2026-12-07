import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

// Reproduced 2026-12-07 (evaluation-adapters night, SCAN=flywheel,darwin), live,
// against the real @metaharness/darwin package: the configured darwin entrypoint
// was missing its required <repo> positional, so darwin's own CLI consumed the
// literal token `--sandbox` as that argument and wrote its run state into a bogus
// `./--sandbox/.metaharness/` directory instead of evaluating this repo. Confirmed
// independently by running both the broken and fixed command forms from a clean
// directory outside this repo. This guards the fix: the token right after `evolve`
// must not be a flag.
describe("dream.config.json's own darwin entrypoint", () => {
  const configPath = join(dirname(fileURLToPath(import.meta.url)), '../../../dream.config.json');
  const config = JSON.parse(readFileSync(configPath, 'utf8'));

  it('passes a repo positional argument to `evolve`, not a bare flag', () => {
    const darwinCmd: string = config.evaluatorEntrypoints.darwin;
    const afterEvolve = darwinCmd.split(/\s+/).slice(darwinCmd.split(/\s+/).indexOf('evolve') + 1);
    expect(afterEvolve[0]).toBeDefined();
    expect(afterEvolve[0].startsWith('-')).toBe(false);
  });
});
