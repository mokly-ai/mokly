# Build Time That The Storybook Merge Added

Status: Active. On branch `calummoore/conductive-recover-the-storybook-merge-s-7o3q`, no pull request yet. The pull request that completes the work deletes this plan, as the `plans` skill says.

#664 (`e7631becf`, Storybook projects and the Vite adapter) made a
`mokly build` or `mokly publish` with Changes of the Conductive pull request
#709 catalogue about 16 s slower on E2B `mokly-build-v11`. Conductive has a
renderer, no Storybook folder, no stories file, and no `vite` field, so the
cost comes from shared code that #664 changed. This plan removes the part of
that cost that #664's behaviour does not need. The output bytes, the
warnings, and the diagnostics stay as on `main`. Every Storybook and Vite
behaviour of #664 stays.

The change does not cover the per-instance work that #664's features need on
every render: instance names, supplied slots, usage records, and paired
boundaries. It also leaves four small measured costs for later, in
[`plans/follow-ups/storybook-merge-small-costs.md`](./follow-ups/storybook-merge-small-costs.md).

Contract owners:

- No protocol doc states the mechanics that this plan changes, and no
  requirement changes. The class-map preparation rule and the renderer
  closure rule of the code live in the
  [render README](../crates/mokly-render/README.md). The JSX shim lives in the
  [sidecar README](../packages/mokly/src/sidecar/README.md).
- The renderer closure requirement stays in force:
  [imported styles](../docs/protocol/mokly-imported-styles.md).

## Measured split

Evidence: `.context/storybook-cost/causes.md`, `items.md`, `logs/`, and
`reviews/options-check-1.md`.

- Head `catalogue.validate`, local timed pair: 14.89 s before #664, 28.62 s
  on `main`. Its 632 CSS bundles ran four at a time before #664 (wall
  7.11 s) and one at a time on `main` (wall 20.27 s). On E2B the span went
  from 13.5 s to 23.4 s.
- Sidecar renders: a replay of 1,733 recorded head renders gives equal reply
  hashes for `main` and every variant of this plan. CPU profiles of both arms,
  run at the same time, show new per-render work: a call-site resolution for
  every JSX element, a regular expression scan of every rendered HTML, and a
  component chain before each registration lookup.

## Decisions

The performance orchestrator, for Cal, chose each option on 2026-12-03.

1. **Class maps of the head.** `prepare_roots` reads the renderer closure
   through the attempt's cached compiler. Its record makes the stores
   non-empty, so `ClassMapCompiler::class_maps` compiles every root one at a
   time. Chosen: E. While the head batch can run, a closure compiles through
   the attempt's plain-CSS fork, keeps no record, and replays its dependency
   usage at once, outside the `css.bundle` span. Every other attempt keeps
   the cached bundle. The trait method and its impl may change
   `stylesheet_class_maps.rs` of workspace 499, outside its lines 30 to 33.
   Rejected: A, the fork in every attempt, because it compiles the renderer
   twice where the batch cannot run. B, a batch that serves stored records,
   because a miss entry or another record still serializes it and the plan
   of workspace 499 rejected it. C, a precompiled renderer handed to the
   batch, because it changes the batch interface and two files of workspace 499. D, the stylesheet-worker path for the head, because workspace 499
   grades it Large.
2. **JSX call sites.** Chosen: A. The shim without story uses and without a
   wrapped `jsxDEV` runtime resolves the call site only for a Mokly component
   element. Rejected: B, a resolver getter in every variant, and C, a
   resolution in the wrapper, because both change more code for the same
   gain on this catalogue.
3. **Marker token scan.** Chosen: A. `checkMarkerTokens` finds each token
   prefix with `indexOf` and checks the hex characters by char code, with the
   same matches as the regular expression. Rejected: no change. My call on
   2026-12-03, after the measurement: keep `main`'s code, which is option B.
   CPU profiles of `main` and the branch, run at the same time, gave 0.26 s
   for the expression scan and 0.27 s for the `indexOf` loop, of about 47 s of
   busy CPU each. The expression already scans as fast, so A only added risk.
   The performance orchestrator confirmed B on 2026-12-03.
4. **Registration lookups.** Chosen: A. `RegistryBridge.get` looks the value
   up in the local map before it builds the component chain. Rejected: no
   change.
5. **Small costs.** Chosen: one follow-up item records the measured small
   costs that this plan leaves.
6. **A closure root on serial paths.** Review round 1 found that a cold head
   attempt that falls back to serial preparation compiles the renderer or
   preview root twice: once in `closure_bundle`, once in the serial pass. The
   performance orchestrator, for Cal, chose D on 2026-12-03. `closure_bundle`
   keeps its compilation by root key and compiles inside the `css.bundle`
   span. `CachedStylesheets::bundle` commits a kept compilation on a miss, and
   `commit` drops it when the batch compiles the root itself. Rejected: A and
   B, more routing conditions or a second batch choice beside the
   `ClassMapPath` of workspace 499, because both must know why the batch
   fell back. C, one dependency-aware queue for both preparation stages,
   because it is Large. E, a batch that also commits the kept compilation,
   which the follow-up item
   [`closure-root-compiles-twice-in-batch.md`](./follow-ups/closure-root-compiles-twice-in-batch.md)
   records, because it changes the batch loop of workspace 499 and the path
   that the official E2B check measured. The orchestrator asked for evidence
   from the final head instead of a new official check.
7. **A bound for the kept closure compilations.** Review round 2 found that
   the compilations of decision 6 have no byte bound, while
   `docs/protocol/mokly-imported-styles-assets.md` keeps every memory owner of
   a build bounded. The performance orchestrator, for Cal, chose D on
   2026-12-03: cap the kept compilations at the limit of the attempt's
   stylesheet stores (64 MiB by default), charged as the stores charge a
   record. Past the cap, `closure_bundle` keeps nothing and commits nothing,
   so the batch can still start, and a serial pass compiles that root again.
   The memory bounds architecture page lists the new owner. Rejected: A, a
   cap that commits on overflow, because the stores then fill and the batch
   is lost. B, one budget in `StylesheetCache` for kept and committed
   results, because it changes the type of both stores for a bound that lasts
   only until each root commits. C, scheduling each closure before its
   consumers, because it changes the batch scheduler beside workspace 499.
   The orchestrator asked to repeat the final-head evidence after it lands.

## Milestone 1: Head class maps four at a time

Depends on: none

The renderer and preview closures of a head attempt whose class-map batch
can run compile without a record, so the batch keeps its four workers.

- [x] Add a red test: head class-map preparation with a renderer root that
      imports a stylesheet runs the cold batch in parallel.
- [x] Add the closure compile to `ClassMapCompiler` and `CachedStylesheets`,
      and use it in `prepare_roots`.
- [x] Update the render README.

Evidence: `.context/storybook-cost/logs/red-css2.log`, `tests-render.log`, and
`break-replay.log`.

## Milestone 2: Less work on each render

Depends on: none

- [x] Resolve the JSX call site only where the shim reads it.
- [x] Measure the marker token scan without a regular expression: no gain,
      so `checkMarkerTokens` stays as on `main`.
- [x] Look up local registrations before the component chain.
- [x] Update the sidecar README.

Evidence: `.context/storybook-cost/logs/tests-node1.log`,
`replay-fixhash.log`, `prof-p3-main-vs-fix.txt`, and `gc-main-vs-fix.txt`.

## Milestone 3: Proofs, commit, review, and pull request

Depends on: 1, 2

- [x] Record the small costs in one follow-up item.
- [x] Compare the full Conductive output and `examples/basic` byte for byte
      against `main`. Check the head span concurrency in a timed pair.
- [ ] Run the targeted tests, the repository suite, and the complete gate
      named in `AGENTS.md`.
- [x] Commit with Conventional Commits and push the branch. Send the SHA to
      the performance orchestrator.
- [x] Apply review round 1: finding 1 with option D (decision 6), findings 2
      and 3 in their follow-up items, and the follow-up item of option E.
- [x] Apply review round 2: finding 4 with option D (decision 7), the typed
      error of finding 5, and findings 6 to 8 in the follow-up items.
- [x] On the final head, run one local timed #709 build. Report the peak
      `css.bundle` concurrency of the head batch, the `css.bundle` count of the
      head validation against `main` `68a6f6904`, and a byte comparison
      against `main`.

Evidence of the final head (runtime `a0a7d35b5`): head validation with 633
`css.bundle` spans at peak concurrency 4, against 632 at peak 1 on `main`
`68a6f6904`, and byte-identical output, in
`.context/storybook-cost/logs/final3-*.err` and
`compare-final3-main-final3-fix.txt`. The review rounds are in
`.context/reviews/calummoore/conductive-recover-the-storybook-merge-s-7o3q/`.

Evidence of the first proofs, on `0b8de6e33`:
`.context/storybook-cost/logs/compare-bytes-main-bytes-fix.txt`,
`compare-basic-main-basic-fix.txt`, and `fix-timed.err`. The official E2B
check of `0b8de6e33` passed: the whole build 21 s (6.7%) shorter on the mean
of three pairs, every pair shorter, the output equal.

- [x] Review the complete local diff against `origin/main` with the
      `implementation-review` skill after the push. Report the findings,
      then apply the fix rule: fix the `fix now` findings, record
      follow-up items under `plans/follow-ups/` for the rest, re-review
      once, and report.
- [ ] Delete this plan when the `plans` skill says, under "Deleting the
      plan".
- [ ] Open the pull request. Its description gives the decisions of this
      plan with their dates, a permalink to this plan, and the follow-up
      items that the change adds.
