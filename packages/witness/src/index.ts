/**
 * @dream-machine/witness
 *
 * The Dream Machine's provenance stamp. Every nightly report is bound to the
 * exact commit it ran against by a double hash:
 *
 *     REPORT_HASH = sha256(report_bytes)
 *     WITNESS     = sha256(REPORT_HASH_hex || SESSION_COMMIT)
 *
 * This is intentionally trivial to reproduce by hand — the whole point is that
 * anyone can re-derive `WITNESS` from the public gist and the commit sha and
 * confirm the report was not altered after the fact. See {@link verifySteps}.
 */
import { createHash } from 'node:crypto';

/** A 40-char lowercase hex git commit sha (short shas of >=7 also accepted). */
export type CommitSha = string;

/** The output of stamping a report. */
export interface Witness {
  /** sha256 of the raw report bytes, lowercase hex. */
  reportHash: string;
  /** The session commit the report was bound to. */
  sessionCommit: CommitSha;
  /** sha256(reportHash || sessionCommit), lowercase hex — the witness stamp. */
  witness: string;
}

const HEX64 = /^[0-9a-f]{64}$/;
const COMMIT_RE = /^[0-9a-f]{7,40}$/;

function sha256Hex(input: string | Uint8Array): string {
  return createHash('sha256').update(input).digest('hex');
}

/**
 * Compute the report hash from raw report content (a gist / report markdown).
 * Bytes are hashed exactly as given; callers are responsible for reading the
 * file without transformation (no newline normalization).
 */
export function hashReport(report: string | Uint8Array): string {
  return sha256Hex(report);
}

/**
 * Stamp a report against a session commit, producing the witness triple.
 * @throws if the commit is not a plausible git sha.
 */
export function stamp(report: string | Uint8Array, sessionCommit: CommitSha): Witness {
  const commit = normalizeCommit(sessionCommit);
  const reportHash = hashReport(report);
  const witness = sha256Hex(reportHash + commit);
  return { reportHash, sessionCommit: commit, witness };
}

/**
 * Recompute the witness from a report hash (not the raw report) + commit.
 * Used by verifiers who already have the published REPORT_HASH.
 */
export function witnessFromHash(reportHash: string, sessionCommit: CommitSha): string {
  if (!HEX64.test(reportHash)) {
    throw new Error(`reportHash must be 64 hex chars, got ${reportHash.length} chars`);
  }
  return sha256Hex(reportHash + normalizeCommit(sessionCommit));
}

/**
 * Verify a claimed witness against the raw report + commit. Returns a detailed
 * result rather than throwing, so callers can report exactly which step failed.
 */
export function verify(
  report: string | Uint8Array,
  sessionCommit: CommitSha,
  claimedWitness: string,
): { ok: boolean; expected: Witness; reason?: string } {
  let expected: Witness;
  try {
    expected = stamp(report, sessionCommit);
  } catch (e) {
    return {
      ok: false,
      // Best-effort echo so the caller still sees inputs.
      expected: { reportHash: hashReport(report), sessionCommit, witness: '' },
      reason: (e as Error).message,
    };
  }
  const claimed = claimedWitness.trim().toLowerCase();
  if (!HEX64.test(claimed)) {
    return { ok: false, expected, reason: 'claimed witness is not 64 hex chars' };
  }
  if (claimed !== expected.witness) {
    return { ok: false, expected, reason: 'witness mismatch — report or commit differs from what was stamped' };
  }
  return { ok: true, expected };
}

/** Normalize/validate a commit sha (lowercased, hex-only). */
export function normalizeCommit(sessionCommit: CommitSha): CommitSha {
  const c = sessionCommit.trim().toLowerCase();
  if (!COMMIT_RE.test(c)) {
    throw new Error(`session commit must be 7–40 hex chars, got "${sessionCommit}"`);
  }
  return c;
}

/**
 * Marks the boundary between a committed report's pre-stamp bytes and the
 * Witness section appended after `stamp()` runs. `stamp()`/`verify()` hash
 * raw bytes exactly as given, so once a Witness section is written into the
 * committed markdown, re-hashing the *whole* file can never reproduce the
 * original `reportHash` — the file now contains bytes that did not exist
 * when it was hashed. Gist publication was meant to route around this (the
 * gist, not the committed copy, is the thing anyone re-verifies), but gist
 * writes are blocked in this environment (`403` from the proxy) on every
 * night that has tried it so far, so the committed copy is, in practice,
 * the only artifact a future reader ever has. `embedWitness`/
 * `verifyCommittedReport` make that committed copy self-verifying by
 * preserving the exact pre-stamp bytes on one side of a fixed delimiter.
 */
export const WITNESS_DELIMITER =
  '<!-- dream-machine:witness — bytes above this line are exactly what was hashed; do not edit above after stamping -->';

/** The exact substring that separates pre-stamp bytes from the delimiter line. */
const WITNESS_BOUNDARY = '\n';

/** `embedWitness`'s return value: the file to commit, plus the witness it stamped. */
export interface EmbeddedWitness {
  /** `preWitnessReport` + the delimiter + a rendered Witness section, ready to commit. */
  report: string;
  witness: Witness;
}

/**
 * Stamp `preWitnessReport` and return the full file to commit: the untouched
 * pre-stamp bytes, the delimiter, and a rendered `## Witness` section (the
 * 5-step verifier text from {@link verifySteps} included). Hashing anything
 * up to {@link WITNESS_DELIMITER} in the returned `report` always reproduces
 * `witness.reportHash` — that is the whole point.
 */
export function embedWitness(
  preWitnessReport: string,
  sessionCommit: CommitSha,
  gistRawUrl?: string,
): EmbeddedWitness {
  if (preWitnessReport.includes(WITNESS_DELIMITER)) {
    throw new Error('preWitnessReport already contains the witness delimiter');
  }
  const witness = stamp(preWitnessReport, sessionCommit);
  // NOTE: a line/record-based coreutils recipe (awk/sed `print`) cannot
  // reproduce this byte-exact: `print` always appends its own trailing
  // newline, which corrupts the hash whenever `preWitnessReport` does not
  // itself end in `\n` right before the delimiter. `node` is already a hard
  // requirement of this repo (`engines.node >= 18`), so the verifier below
  // uses the exact same string-slice algorithm as `verifyCommittedReport`
  // instead of a byte-offset-fragile shell one-liner.
  const recipe =
    gistRawUrl !== undefined
      ? verifySteps(gistRawUrl)
      : [
          '# Verify against this committed file — no gist needed (node, already required by this repo):',
          'node -e \'',
          '  const fs = require("fs"), crypto = require("crypto");',
          '  const file = fs.readFileSync("report.md", "utf8");',
          `  const idx = file.indexOf(${JSON.stringify(WITNESS_BOUNDARY + WITNESS_DELIMITER)});`,
          '  if (idx === -1) throw new Error("delimiter not found");',
          '  const reportHash = crypto.createHash("sha256").update(file.slice(0, idx)).digest("hex");',
          `  const witness = crypto.createHash("sha256").update(reportHash + ${JSON.stringify(witness.sessionCommit)}).digest("hex");`,
          '  console.log(JSON.stringify({ reportHash, witness }));',
          '\'',
          `# reportHash must equal ${witness.reportHash}; witness must equal ${witness.witness}`,
        ].join('\n');
  const body = [
    WITNESS_BOUNDARY + WITNESS_DELIMITER,
    '',
    '## Witness',
    '',
    '```text',
    `session_commit: ${witness.sessionCommit}`,
    `report_sha256 : ${witness.reportHash}`,
    `witness       : ${witness.witness}`,
    '```',
    '',
    '```bash',
    recipe,
    '```',
    '',
  ].join('\n');
  return { report: preWitnessReport + body, witness };
}

/**
 * Verify a *committed* report: split it on {@link WITNESS_DELIMITER}, hash
 * only the bytes before it (the pre-stamp content), and check that against
 * `claimedWitness`. This is the delimiter-based counterpart to `verify()`
 * for the common case here where no gist was ever published.
 *
 * Splits on the *first* occurrence of the delimiter. `embedWitness` already
 * refuses to stamp a report that contains the delimiter, so any file it
 * produced has exactly one; a `committedFile` from elsewhere that happens to
 * discuss this exact delimiter text above the real boundary would split too
 * early and fail the hash check (a false negative, not a forgery risk).
 */
export function verifyCommittedReport(
  committedFile: string,
  sessionCommit: CommitSha,
  claimedWitness: string,
): { ok: boolean; expected: Witness; reason?: string } {
  const boundary = WITNESS_BOUNDARY + WITNESS_DELIMITER;
  const idx = committedFile.indexOf(boundary);
  if (idx === -1) {
    return {
      ok: false,
      expected: { reportHash: '', sessionCommit, witness: '' },
      reason: `missing "${WITNESS_DELIMITER}" — cannot recover the pre-stamp bytes from this file`,
    };
  }
  const preWitnessReport = committedFile.slice(0, idx);
  return verify(preWitnessReport, sessionCommit, claimedWitness);
}

/**
 * The human-runnable 5-step verification procedure, as text. Published in
 * every gist's Witness section so anyone can reproduce it with coreutils.
 */
export function verifySteps(gistRawUrl = '<RAW_GIST_URL>'): string {
  return [
    '# Verify this Dream Machine report (5 steps, coreutils only):',
    `curl -sL ${gistRawUrl} -o report.md`,
    'REPORT_HASH=$(sha256sum report.md | awk \'{print $1}\')',
    'printf "%s%s" "$REPORT_HASH" "$SESSION_COMMIT" | sha256sum | awk \'{print $1}\'',
    '# ^ this value MUST equal the published WITNESS',
  ].join('\n');
}
