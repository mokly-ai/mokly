# End the idle esbuild service of one-shot commands

Status: Active. On branch
`calummoore/build-esbuild-memory-after-config-parts-nfgj`, no pull request
yet. The pull request that completes the work deletes this plan, as the
`plans` skill says.

Each sidecar that compiles with Mokly's own compiler starts one esbuild
service, a Go child process, at its first esbuild call. esbuild's Node API
keeps that service until the sidecar exits, because no sidecar code calls
esbuild's `stop()`. After its compile, the service keeps its build peak of
270 to 365 MiB for about 2 minutes. Then it keeps 40 to 210 MiB, although only
3 MB of its heap stays live. In a `build` or `publish` with Changes, the head
sidecar and the base sidecar compile once each, and then they render for
minutes. On E2B `main` `d18f307dc`, the two services held 307 to 370 MiB at
the lowest free memory of a Conductive #709 build.

This change makes the core mark each `bundle` request of a one-shot command
with the request-only value `endService`. After such a request on Mokly's own
compiler, the sidecar ends its esbuild service when its process keeps no build
context. The next esbuild call of the process starts a new service. Serve
sends no mark, so Serve does not change. The change does not cover the Vite
adapter, the PostCSS children, the Storybook `main.*` loader, or the base
bundles of Serve. Follow-up items hold them.

## Decisions

- 2026-12-09, the performance orchestrator for Cal: item 1 B, "after each
  `bundle` request of Mokly's own compiler, the sidecar ends its esbuild
  service when it keeps no build context". Reason: no requirement keeps the
  service alive, and the kept-context page already rejected a warm-up compile
  for the same reason.
- 2026-12-09, the performance orchestrator replaced B the same day: "end the
  service only in commands without Serve edits". The sidecar ends the service
  only when the request says so and the process keeps no build context. The
  core says so for the bundles of one-shot commands, and Serve for none.
  Reason: this keeps the whole build gain and adds no cost to a Serve edit.
  Under B, a Serve first edit on the startup head process pays a cold service,
  91 to 134 ms on mokly-cloud by the measurement of 2026-11-22 in
  `plans/follow-ups/esbuild-memory-after-bundle.md`. Option E of that item,
  the Serve base bundles, stays in that item.
- 2026-12-09, the performance orchestrator fixed the bars before any data of
  the change: byte-identical local output of #709 and of `examples/basic`,
  esbuild memory at the end of the pass at most the level of `b561a50c6`,
  exactly two esbuild services in each #709 build, and its E2B check with 24
  pairs. It withdrew its Serve time bar and asked for a functional Serve check:
  the first edit and three warm edits start no new esbuild service.

## Design calls

My calls, 2026-12-09:

1. The core takes the signal from the command profile, not from the edit
   plans. `Runtime::for_base` builds every base runtime without edit plans, so
   a signal from the edit plans would also mark the Serve base bundles.
   `Services::with_profile` marks the runtime of `CommandProfile::OneShot`,
   which `build` and `publish` use, and `Runtime::for_base` keeps the mark.
2. `KeptContext` owns the end of the service, with an injectable `stop`. The
   kept context is the one thing in a process that needs the service between
   requests, and tests already inject a `KeptContext` into `Session`.
3. No counter of calls in flight. The sidecar serves one request at a time,
   and a `bundle` request settles each esbuild call that it starts. The
   Storybook `main.*` loader and the PostCSS modules load their own copy of
   esbuild in a worker thread or a child process. The Vite adapter shares the
   esbuild module of the sidecar thread, but no Vite work continues after its
   request, because the adapter's Vite servers run with no watcher, no
   dependency optimizer, and no pre-transform requests. A doc comment names
   these modules and functions. A counter would see only some of the callers.
   On 2026-12-09, the review of this branch corrected the reason: the first
   text said that every other user of esbuild loads its own copy, which is
   false for the Vite adapter.
4. The request-only value is `endService`, omitted when false, so the
   requests of Serve keep their bytes.

Contract owners:

- [Sidecar kept build context](../docs/protocol/mokly-sidecar-kept-context.md).
- [Render sidecar](../docs/protocol/mokly-sidecar.md), its methods table.
- The [sidecar README](../packages/mokly/src/sidecar/README.md), the
  [mokly-sidecar README](../crates/mokly-sidecar/README.md), and the
  [mokly-render README](../crates/mokly-render/README.md).

## Milestone 1: Documentation and protocol

Depends on: none

State the rule, the signal, and the decision, and update the follow-up items
that this change touches.

- [x] Add the rule, the `endService` signal, and the decision to
      `docs/protocol/mokly-sidecar-kept-context.md`, with options B and D of
      `esbuild-memory-after-bundle.md` as rejected, with their measured costs.
- [x] Add `endService` to the `bundle` row of the methods table of
      `docs/protocol/mokly-sidecar.md`.
- [x] Update `plans/follow-ups/esbuild-memory-after-bundle.md`: the signal
      exists, and option E becomes a change of the core's choice plus its own
      Serve measurement. Keep the item.
- [x] Update `plans/follow-ups/view-pass-end-peak-memory.md`: its check of
      2026-12-03 did not sample the esbuild services. Make no claim about its
      unexplained 175 to 235 MiB.
- [x] Add the follow-up item for the esbuild services outside the compile
      path of one-shot commands: the Vite adapter, the PostCSS children, and
      the Storybook `main.*` loader. Link
      `plans/follow-ups/sidecar-shutdown-keeps-esbuild.md` where they overlap.
- [x] Update each other item that names the kept-context page or the old
      decision.

Evidence: `.context/esbuild-memory/checks/item-check-1.md`, the fresh check
of the new and changed items, whose problems are fixed.

## Milestone 2: The signal and the end of the service

Depends on: 1

Red tests first, then the code.

- [x] Core: `BundleRequest` gets the request-only `end_service`, the
      one-shot runtime sets it, and `Runtime::for_base` keeps the mark.
      Regenerate the TypeScript types.
- [x] Core tests: the bundles of a one-shot runtime, head and base, carry the
      signal, and the bundles of a Serve head and of its base do not. The
      one-shot profile marks its runtime, and the Serve profile does not.
- [x] Sidecar: `Session` keeps `endService` out of the settings, and after an
      esbuild bundle with the signal it asks `KeptContext` to end the idle
      service.
- [x] Sidecar tests in `tests/sidecar_esbuild_service.test.ts`: a signalled
      bundle ends the service once, and a later compile in the same process
      gives the same result; a process that keeps a build context keeps its
      service; a bundle without the signal keeps the service.
- [x] Update the READMEs that name the changed entry points.

Evidence: `.context/esbuild-memory/impl/red-failures.txt` and
`.context/esbuild-memory/impl/ten-runs.log`.

## Milestone 3: Local proof

Depends on: 2

Evidence goes under `.context/esbuild-memory/`.

- [x] #709 with `--base 9d94cdcc`, `main` against the branch: identical output,
      stdout, and stderr under the bars, esbuild memory at the end of the pass,
      and two services in each build.
- [x] `examples/basic` with `--no-changes` and with `--base e7631becf`: the
      same output checks.
- [x] Serve on `examples/basic`: the first edit and three warm edits start the
      same esbuild services on the branch as on `main`. In both, the first edit
      starts one service in a sidecar that had not compiled, and the warm
      edits start none.

Evidence: `.context/esbuild-memory/evidence.md`, section "Local proof of the
branch", with the run data under `.context/esbuild-memory/proof/`.

## Milestone 4: Verification, commit, review, and pull request

Depends on: 1, 2, 3

- [x] Run the targeted tests, each new test 10 times, the repository suite,
      and the complete gate named in `AGENTS.md`.

Evidence: `.context/esbuild-memory/ledger.md`. Sixteen suites pass locally.
`cloud-terraform`, `cloud-helm`, `cloud-infrastructure`, and
`cloud-toolchain-pins` stop because this machine has no `terraform` and no
`helm`, so CI runs them on the pull request.

- [ ] Commit with Conventional Commits and push the branch. Send the SHA and
      the runtime patch id to the performance orchestrator.
- [ ] Review the complete local diff against `origin/main` with the
      `implementation-review` skill after the push. Report the findings,
      then apply the fix rule: fix the `fix now` findings, record
      follow-up items under `plans/follow-ups/` for the rest, re-review
      once, and report.
- [ ] Delete this plan when the `plans` skill says, under "Deleting the
      plan".
- [ ] Open the pull request as the `finish-work` skill says. Its
      description into `main` starts with the section
      `Needs an answer before merge`. It also gives the decisions and the
      design calls of this plan with their dates, a permalink to this plan,
      the E2B table of the performance orchestrator, and the follow-up items
      that the change adds.
