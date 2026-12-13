#!/usr/bin/env node
// Single source of truth for the guarded auto-merge "protected path" policy
// (see .github/workflows/automerge.yml). Any PR touching a path this
// classifies as protected is human-review-only, full stop — no auto-merge.
//
// This replaced an inline bash/grep regex that had three confirmed gaps,
// found independently on 2026-10-18 (#82/PR#83) and 2026-10-23 (#92/PR#93)
// and consolidated here on 2026-12-13 because the two unmerged fixes
// conflict on this same file (real `git merge` conflict, reproduced fresh
// tonight — see docs/dream-cycle/2026-12-13-security-adversarial-report.md):
//   1. It only matched a dependency manifest exactly one directory below
//      `packages/` (or at the repo root), so a manifest nested deeper, or an
//      alternate lockfile (yarn/pnpm/bun/npm-shrinkwrap), was NOT protected.
//   2. Its safety/gate/threshold/promotion/scorer keyword match was
//      case-sensitive, so PascalCase filenames (e.g. `Gate.ts`,
//      `Threshold.ts`) — idiomatic for TypeScript class files — were NOT
//      protected even though they are exactly the category the policy names.
//   3. `dream.config.json` itself — which sets `evaluatorEntrypoints` (shell
//      commands a future nightly session executes verbatim) and this very
//      guard's own `autoMerge`/`labels` policy — was not protected at all,
//      so a config-only PR could carry `automerge-safe` and merge unreviewed.

const DEPENDENCY_MANIFEST_NAMES = [
  'package.json',
  'package-lock.json',
  'npm-shrinkwrap.json',
  'yarn.lock',
  'pnpm-lock.yaml',
  'bun.lockb',
];

// Escapes every regex metacharacter (not just `.`) before building the
// manifest-name alternation below. The names are a fixed, hardcoded list
// today, but a partial escape (e.g. dots only) is exactly the "incomplete
// string escaping" shape CodeQL flags (CWE-116) — fixed fully rather than
// suppressed, so this stays correct if the list ever grows.
function escapeRegExp(literal) {
  return literal.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

const DEPENDENCY_MANIFEST_RE = new RegExp(
  `(^|/)(${DEPENDENCY_MANIFEST_NAMES.map(escapeRegExp).join('|')})$`,
  'i',
);

const WORKFLOW_PATH_RE = /^\.github\//i;
const SAFETY_KEYWORD_RE = /(safety|gate|threshold|promotion|scorer)/i;
const SECURITY_DOC_RE = /^SECURITY\.md$/i;
// Exact match only — must NOT match the similarly-named but distinct
// `dream.config.schema.json` (an ordinary source file, not the live config).
const DREAM_CONFIG_RE = /^dream\.config\.json$/i;

/** @param {string} path a repo-relative file path from a PR's changed-files list */
export function isProtectedPath(path) {
  return (
    WORKFLOW_PATH_RE.test(path) ||
    DEPENDENCY_MANIFEST_RE.test(path) ||
    SAFETY_KEYWORD_RE.test(path) ||
    SECURITY_DOC_RE.test(path) ||
    DREAM_CONFIG_RE.test(path)
  );
}

async function main() {
  const chunks = [];
  for await (const chunk of process.stdin) chunks.push(chunk);
  const paths = Buffer.concat(chunks)
    .toString('utf8')
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);

  const matched = paths.filter(isProtectedPath);
  if (matched.length > 0) {
    console.log('protected paths touched:');
    for (const m of matched) console.log(`  ${m}`);
    process.exitCode = 1;
  } else {
    process.exitCode = 0;
  }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main();
}
