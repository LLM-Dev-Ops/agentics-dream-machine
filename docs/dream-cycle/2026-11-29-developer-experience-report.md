# Developer-Experience / CLI,TUI SOTA Report — 2026

## TL;DR

`dream-machine`'s generic `parseArgs()` flag parser (`packages/cli/src/index.ts`)
greedily treats the token immediately following any `--flag` as that flag's
string value whenever the token doesn't itself start with `--`. The CLI has
exactly one boolean-only flag, `--no-color` (consumed by the `tui` command via
the strict comparison `flags['no-color'] === true`). Because of the greedy
behavior, `tui --no-color somefile.md` sets `flags['no-color']` to the string
`"somefile.md"` — not boolean `true` — so the later `=== true` check is false,
color stays **on** despite the explicit flag, and `"somefile.md"` silently
vanishes from the positional-args array instead of being usable as a `--path`-
style argument. This exact defect was noted in the 2026-11-24 scan (issue
#152) as "real, but ... not actioned." Tonight turns it into a candidate: a
`BOOLEAN_FLAGS` allowlist inside `parseArgs` that refuses to consume a value
for any flag in the set. 10-line production diff, 2 files, 108/108 tests
(+2 net new, 0 removed/modified), build/lint clean. Independently reproduced
and critiqued CLEAR by a fresh-context subagent. Not a duplicate of the two
other currently-open `--no-color`-adjacent PRs (#49: `--no-color=true`/`true`
string-value coercion; #117: `verdictColor()`'s hardcoded-palette leak) —
confirmed by reading both diffs; neither touches the greedy-consumption path
this candidate fixes.

## What's new

- Reproduced live on `main` @ `2fba2550182d81b36423447221823e98e227482a`
  (unchanged since PR #9, 2026-09-08 — 82 days, 0 dream-cycle merges since):
  `parseArgs(['tui', '--no-color', 'somefile.md'])` →
  `{"_":["tui"],"flags":{"no-color":"somefile.md"}}`. `flags['no-color'] ===
  true` is `false`; `"somefile.md"` is absent from `_`.
- `dream-machine ledger signals` (built this session): `zeroMergeStreak:
  true` (0 of the last 7 ledger-considered nights merged) — biased tonight
  toward the smallest, most easily reviewable candidate rather than a larger
  change. Diff size: 10 production lines + 13 test lines.
- Live GitHub state (82 open `dream-cycle` PRs, #12→#159, 0 merged since #9)
  reconfirms the structural zero-merge-streak root cause already diagnosed
  twice under this same DEEP surface: PR #135 (2026-11-14, missing
  `automerge-safe` label) and PR #145 (2026-11-19, universal draft state
  independently blocks auto-merge regardless of label). That meta-finding has
  now surfaced in 2 of the last 3 developer-experience nights — below the
  ledger's own "≥3 nights → rotate" threshold, but close enough that a third
  diagnostic-only repeat was deliberately not attempted tonight; a concrete,
  novel, code-level candidate was prioritized instead.
- Checked for duplication before implementing: `gh api search/issues` for
  `parseArgs` in this repo's PRs returned exactly one hit, PR #49
  (2026-09-29). Read its full diff/body: it added a `flagBool()` helper so
  `--no-color=true` / `--no-color true` are recognized as truthy *strings*,
  but explicitly did not touch `parseArgs`'s token-consumption loop (its own
  report calls a "schema-driven parser rewrite" out of scope). Confirmed
  independently that `flagBool()` alone does not fix tonight's bug: even with
  that helper, `tui --no-color somefile.md` still absorbs `somefile.md` as
  `no-color`'s value and `flagBool("somefile.md")` is still `false`. The two
  fixes are orthogonal and non-conflicting (different functions, non-
  overlapping line ranges).

## Hypothesis (frozen before implementation)

> Given the `dream-machine` CLI's generic `parseArgs()` flag parser and its
> one boolean-only flag `--no-color` (used by the `tui` command), when
> `parseArgs` is changed to consult a `BOOLEAN_FLAGS` allowlist and refuse to
> consume the next token as a value for any flag name in that set, then
> `tui --no-color <positional>` should set `flags['no-color'] === true` and
> preserve `<positional>` in the returned `_` array — relative to baseline,
> which sets `flags['no-color']` to the swallowed string and drops the
> positional — subject to: 0 pre-existing tests weakened/removed/modified,
> zero behavior change for every `--key value` / `--key=value` flag not in
> the allowlist, and the existing test suite still green.

Frozen before implementation; not modified after.

## Benchmarks / Evaluation

Real evaluator: `npm test` (vitest), this repo's own `bench` entrypoint.
Baseline and candidate independently rebuilt across a `git stash -u`/`pop`
boundary (not inferred from the diff alone), this session:

| | Baseline (`main` @ `2fba255`, stashed) | Candidate (working tree) |
|---|---|---|
| `npm run build` (6 workspaces) | clean | clean |
| `npm test` | **106/106** (7 files) | **108/108** (7 files, +2 net new, 0 removed/modified) |
| `npm run lint` | clean | clean |
| `npm run typecheck` | pre-existing `TS18002` (empty root `tsconfig.json#files`) | identical `TS18002`, reconfirmed unrelated — same as PRs #117/#152 |
| `parseArgs(['tui','--no-color','somefile.md'])` | `{"_":["tui"],"flags":{"no-color":"somefile.md"}}` | `{"_":["tui","somefile.md"],"flags":{"no-color":true}}` |
| `parseArgs(['tui','--no-color','--path','LEDGER.md'])` | — | `{"_":["tui"],"flags":{"no-color":true,"path":"LEDGER.md"}}` (unaffected ordering) |
| `parseArgs(['compile','a.json','--out','x.md','--env=e1','--no-color'])` | `--no-color` already `true` (last token) — pre-existing passing case | unchanged, still `true` |

Diff: `packages/cli/src/index.ts` (+10/−3), `packages/cli/src/index.test.ts`
(+13/−0). 2 files, 23 changed lines, one conceptual change (a boolean-flag
allowlist inside the existing parser loop).

## Darwin (bounded evolution)

`DARWIN=not-applicable` — same reasoning as PRs #49/#117: a small,
deterministic, exhaustively-branched parsing fix with one clearly correct
answer is not a fitness-search question; no evolvable population exists.

## Evidence

- OBSERVATION: bug reproduced live on baseline, this session, via a built
  `packages/cli/dist/index.js` import (not inferred from reading source
  alone).
- OBSERVATION: fix verified live on the candidate build, same repro, this
  session.
- MEASUREMENT: `npm test` 106→108 (git-stash-isolated, both sides rebuilt
  fresh this session).
- MEASUREMENT: `npm run lint` clean on the candidate.
- OBSERVATION: `npm run typecheck`'s `TS18002` reproduced identically on both
  baseline and candidate — environmental/pre-existing, not caused by this
  diff (same finding as PRs #117 and #152).
- OBSERVATION: grepped `packages/cli/src` for every `flags.<x>`/`flags['<x>']`
  read site. Exactly one strict `=== true` boolean read exists
  (`noColor: flags['no-color'] === true`); every other flag (`repo`, `out`,
  `env`, `path`, `cmd`, the `ledger append` field flags) is intentionally
  string-valued. `help`/`version` are read via truthy-check, not `=== true`,
  so a hypothetical swallowed positional would not flip their logic — not a
  second instance of this bug class, confirmed by an independent critic.
- No INFERENCE is load-bearing for the verdict — every claim above is a
  direct command/tool invocation run this session.

## Reward-Hack Check

Independent critic: a fresh-context general-purpose subagent, not told to
trust this report's framing, instructed to re-derive every claim from
scratch via its own commands.

**Verdict: CLEAR.** The critic independently: stashed the candidate, rebuilt,
and reproduced the baseline bug with its own throwaway repro
(`{"_":["tui"],"flags":{"no-color":"somefile.md"}}`); popped the stash,
rebuilt, and reproduced the fix
(`{"_":["tui","somefile.md"],"flags":{"no-color":true}}`); independently ran
`npm run build`/`npm test`/`npm run lint` and got the same 106→108/clean/clean
numbers; confirmed via raw `git diff --numstat` hunks that the test-file diff
is pure addition (13 added, 0 removed); grepped the whole repo for every
`parseArgs`/`no-color`/`flags.` usage and confirmed `BOOLEAN_FLAGS` is
complete for the actual defect class, with no other call site depending on
the old greedy behavior; checked both changed files against
`.github/workflows/automerge.yml`'s real protected-path regex (read directly,
not assumed) and confirmed neither matches; found no input-specific special-
casing (the fix is a general `Set`-membership mechanism, not a check against
the literal repro string) and no weakened/skipped/disabled test, benchmark,
threshold, or evaluator-gate file touched.

## Security Review

- No new exec/network/filesystem/credential surface — `parseArgs` is a pure,
  already-shipped string-array transform with no I/O; `BOOLEAN_FLAGS` is a
  compile-time-constant `Set<string>` with one literal member.
- No `.github/`, gate, threshold, safety, or `SECURITY.md` file touched;
  independently confirmed against the live regex in
  `.github/workflows/automerge.yml` (not assumed).
- No credential, prompt-injection, or cross-agent-poisoning surface — no LLM
  calls in this candidate (`LLM_EVAL=blocked`, no `OPENROUTER_API_KEY` in
  this session's environment; not needed for this fix).
- Least-privilege unaffected: `parseArgs`'s signature and return shape are
  unchanged; every existing call site (`compile`, `schedule`, `ledger`,
  `witness`, `verify-entrypoint(s)`, `tui`) continues to receive the same
  `{ _, flags }` shape with no new implicit capability.

## Scan Findings (cli, tui)

1. **cli** (tonight's candidate surface): see above — `--no-color`'s greedy-
   consumption bug, now fixed.
2. **tui**: `verdictColor()` in `packages/cli/src/tui.ts` still reads the
   module-level `C` palette directly instead of the `noColor`-aware proxy
   under open PR #117 (2026-11-04) — reconfirmed still present on `main`,
   not re-raised tonight (already diagnosed, already has a ready, unmerged
   fix; re-raising would be the "repeated finding" pattern the ledger's
   learning signals exist to discourage).

## Competitors

| Project | Boolean-flag vs. value-flag distinction at the parser level | Grade |
|---|---|---|
| `yargs-parser` (official README) | Documents an explicit `opts.boolean` hint so declared flags are parsed as booleans rather than greedily consuming a following token; separately documents a `greedy-arrays`/`nargs-eats-options` toggle specifically because *not* distinguishing flag arity causes exactly this class of ambiguity | A (official README, fetched directly) |
| `minimist` (official README / `minimist-options`) | `opts.boolean` accepts a string or array of flag names "to always treat ... as booleans" — the same allowlist-of-boolean-names shape as tonight's `BOOLEAN_FLAGS` | A (official README, fetched directly) |
| `commander.js` | Distinguishes option types at definition time (`.option('--no-color')` registers a boolean long flag vs. `.option('--path <file>')` registers a value-taking flag) rather than inferring arity from the next token at parse time — a stricter version of the same fix direction | B (general framework knowledge, not independently re-fetched this session) |
| Generic CLI UX guidance | Treats "a flag silently swallows an unrelated adjacent argument" as a known ambiguity class that schema-aware parsers solve by declaring flag arity up front, which is the approach this minimal parser now partially adopts (one flag, not a full schema) | B |
| Sakana AI Scientist / OpenHands / DSPy-GEPA / SWE-agent / AutoGPT lineage | Not directly comparable (no CLI boolean-flag-parsing precedent found this session); share this repo's broader pattern of agent-authored change volume outpacing reviewer throughput — unchanged from prior nights' findings | B/C |

## Gist

No `gh gist create`-equivalent tool available to this session (GitHub access
is via MCP tools scoped to issues/PRs/branches on
`LLM-Dev-Ops/agentics-dream-machine`; no gist-creation tool present — same as
every prior night). `GIST=LOCAL`. Published as this committed file.

## Witness

`dream-machine witness stamp` hashes this exact file's raw bytes, so the
stamp cannot be written *inside* the file it stamps. This section is filled
in immediately before the file is committed, over content identical up to
this point. Anyone can independently reproduce it:

```bash
REPORT_HASH=$(sha256sum docs/dream-cycle/2026-11-29-developer-experience-report.md | awk '{print $1}')
printf '%s%s' "$REPORT_HASH" "$SESSION_COMMIT" | sha256sum | awk '{print $1}'
# must equal the WITNESS value published in the PR body and LEDGER.md
```

`SESSION_COMMIT = 2fba2550182d81b36423447221823e98e227482a` (repo `main` tip
at the start of tonight's session, before this candidate's changes — same
frozen commit referenced by every dream-cycle night since PR #9, since
nothing has merged to `main` in 82 days). REPORT_HASH and WITNESS are
published below, in the PR body, and in the `LEDGER.md` row.

## Recommendation

**evaluated: accepted.** Human review of the draft PR. Concrete next steps,
not done tonight:

1. Review and merge tonight's 23-line `parseArgs` fix — additive test
   coverage only, touches no protected path.
2. Separately, and at higher leverage: the 82-open-PR `dream-cycle` backlog
   (#12→#159, 0 merged since #9, 82 days) needs a human triage pass
   independent of tonight's finding. PRs #135 and #145 already diagnosed and
   documented the concrete unblocking steps (create the `automerge-safe`
   label; decide whether/how to mark specific already-green, protected-
   path-clean backlog PRs ready for review) — those remain actionable and
   unactioned 10-15 nights later. This session does not create the label or
   undraft any PR itself (that would be self-promotion); a human decision is
   required.
3. If the backlog continues to grow unreviewed, consider whether the nightly
   cadence itself should pause or slow until triage catches up — raised by
   PR #145 (2026-11-19) and PR #152 (2026-11-24), still unactioned.
