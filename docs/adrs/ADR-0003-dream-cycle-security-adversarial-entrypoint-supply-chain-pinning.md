# ADR-0003: Evaluator entrypoints must pin an exact semver version for any `npx`-resolved package; floating references are a flagged supply-chain risk

- **Status**: Proposed
- **Date**: 2026-12-23
- **Related**: ADR-0002 (entrypoint liveness classification — this ADR adds a second, independent classification axis on the same entrypoint commands)
- **Deciders**: dream-cycle nightly session (security-adversarial, SCAN=redblue/supply-chain), 2026-12-23
- **Tags**: dream-cycle, security-adversarial, supply-chain, evaluator-trust, witness-every-quantitative-claim

## 1. Context

This repo's own `dream.config.json#evaluatorEntrypoints.darwin` has read
`npx @metaharness/darwin evolve --sandbox real` — no `@version` — since the
very first security-adversarial night (2026-08-13). That night's report
flagged it explicitly as a risk ("meaning a real unattended nightly run
would silently attempt a network install and execute whatever code is
currently published at that package name") but did not fix it — out of
scope for that night's candidate (ADR-0002, entrypoint-liveness
classification). The 2026-09-08 report observed the package as `blocked`
(not locally cached) and again did not remediate the pin itself.

Tonight, `@metaharness/darwin` is confirmed a real, actively-published
package: 0.10.2 on 2026-08-13 → **0.16.1** tonight, 8 releases later.
Running this repo's literal, unmodified configured command for real (no
`--no-install` guard, exactly as the nightly cron invokes it) performed a
live, non-interactive `npm install` and execution of the package tonight —
this environment's `npm`/`npx` does not prompt for confirmation when stdin
is not a TTY, which is precisely the nightly cron's execution context every
night. The exposure described in 2026-08-13 is not hypothetical: it is the
literal, current behavior of this repo's own control-plane configuration,
unfixed for over four months across two prior security-adversarial nights.

ADR-0002 established a trust axis for entrypoint *liveness* (did the
command actually do real work). It did not address a second, independent
axis: *provenance* (is the command trusting an identified, fixed version of
third-party code, or an unbounded floating reference). A command can be
simultaneously "live" (ADR-0002: produced real output) and "unpinned"
(this ADR: resolved from whatever is published right now) — these are
orthogonal, and conflating them (as this repo's config implicitly did for
four months) hides the second risk behind the first axis's "all clear."

## 2. Decision

Ship `@dream-machine/cli`'s `checkEntrypointPinned()`
(`packages/cli/src/entrypoint.ts`) as a second, independent, pure
classifier for any evaluator-entrypoint command string, answering: does an
`npx`-invoked package in this command pin an exact semver version?

- **pinned** — no `npx` in the command (nothing to resolve from a
  registry at run time), or an `npx`-invoked package with an explicit
  `@<semver>` suffix (`1`, `1.2`, `1.2.3`, or a pre-release/build suffix
  like `1.2.3-rc.1`).
- **unpinned** — an `npx`-invoked package with no version suffix, *or*
  with a floating dist-tag (`@latest`, `@next`, `@canary`, `@beta`, …) —
  these still resolve to whatever is currently published, identically to
  no tag at all, and must not be treated as pinned.

Wired into `verify-entrypoint`/`verify-entrypoints` as an **additive
warning line only** — it does not change either command's existing
exit-code/verdict computation (which remains ADR-0002's liveness
classification alone). This is deliberate: a detection/visibility
primitive for human review, not an automatic block, consistent with
ADR-0002's own precedent ("flags for review rather than asserting
failure"). Separately, this repo's own `dream.config.json` is fixed
tonight: `darwin` now reads `npx @metaharness/darwin@0.16.1 evolve
--sandbox real` — pinned to the real, currently-published latest version.

## 3. Consequences

- **Extends, not replaces, ADR-0002.** Liveness and provenance are now two
  independent, composable classifications of the same entrypoint command;
  neither implies the other.
- **This repo's actual darwin entrypoint exposure is fixed**, not merely
  detected: the four-month-old unpinned reference is now an exact version
  in version control, reviewable in every future diff.
- **Does not add install-time blocking.** The entrypoint still
  auto-installs non-interactively with no `--no-install` guard — pinning
  narrows "trust whatever `latest` is right now" to "trust exactly
  0.16.1, visibly," but does not eliminate unattended network installs.
  A stricter "never auto-install, fail loud instead" policy is a
  maintainer tradeoff (availability vs. strictness) explicitly deferred,
  not decided unilaterally by this session.
- **No package-integrity/provenance hash verification added** — `npx`
  has no first-class mechanism for this (unlike a lockfile's
  `integrity` field), and faking one would overclaim a guarantee this
  change does not provide.
- **New exported surface** (`checkEntrypointPinned`, `SupplyChainCheck`)
  is additive; `ConfiguredEntrypointResult`'s shape and
  `classifyConfiguredEntrypoints`'s behavior are completely unchanged, so
  no pre-existing test required modification.

## 4. Alternatives Considered

- **Block execution of any unpinned `npx` entrypoint outright.** Rejected
  for tonight: ADR-0001 §2.4 says the engine must never hard-depend on a
  backend being available in a specific way; an automatic hard block
  would make `darwin` permanently `blocked` in any environment where the
  exact pinned version is not pre-cached, which is a bigger behavior
  change than this night's one-conceptual-change budget, and a policy
  call for maintainers, not an autonomous session.
- **Add real package-integrity verification (hash pinning).** Rejected:
  `npx` has no equivalent of a lockfile `integrity` field for an ad hoc
  invocation; approximating one would require vendoring the dependency
  properly (a `package.json` entry + lockfile), which is a larger,
  separate architectural change than tonight's scope.
- **Fold the pin check into the existing exit-code/verdict computation.**
  Rejected: doing so would have changed the exit code of at least one
  existing `verify-entrypoints` test scenario (an unpinned-but-live
  entrypoint), which this repo's own discipline treats as "modifying a
  pre-existing test" — avoided in favor of a strictly additive warning.

## 5. Test Contract

1. `checkEntrypointPinned` is pure (no I/O, no clock, no randomness) and
   unit-tested for: unpinned scoped/unscoped packages, pinned
   scoped/unscoped packages, non-`npx` commands, leading-flag skipping
   (`npx --yes <pkg>`), floating dist-tags (`@latest`/`@next`/`@canary`/
   `@beta`, both scoped and unscoped — regression tests added after an
   independent critic found the first draft mis-classified these as
   pinned), and pre-release semver (`@1.2.3-rc.1`) as pinned
   (`packages/cli/src/entrypoint.test.ts`).
2. `verify-entrypoint`/`verify-entrypoints` print an additive
   `⚠ supply-chain` line for an unpinned entrypoint and print nothing extra
   for a pinned one, with the command's exit code unchanged either way
   (`packages/cli/src/index.test.ts`).
3. Live receipt against this repo's real, now-fixed `dream.config.json`
   tonight: `bench` → live (unaffected, not an `npx` command); `darwin` →
   live, no longer unpinned (`checkEntrypointPinned` on the real post-fix
   command string returns `pinned: true`).
4. No pre-existing test weakened, removed, or modified; `npm test`
   baseline 106/106 → candidate 118/118, 0 regressions; build and lint
   both clean.

## 6. References

- ADR-0002 (this repo) — the liveness-classification precedent this ADR
  extends with an independent provenance axis.
- `npm view @metaharness/darwin versions` (Grade A, fetched directly
  tonight) — confirms the package is real and actively published.
- GitHub Security Lab, "Disrupting supply chain attacks on npm and GitHub
  Actions" (github.blog, 2026) — official guidance naming immutable
  references and removal of long-lived credentials as the two
  highest-leverage mitigations (Grade A).
- Unit 42 / Palo Alto Networks reporting on the March 2026
  `aquasecurity/trivy-action` mutable-tag compromise (Grade B,
  cross-checked) — the GitHub Actions analogue of this exact trust-model
  gap; this repo's own workflows still pin actions by floating tag
  (`@v4`/`@v3`/`@v5`), named as a follow-up recommendation, not fixed by
  this ADR.
