# Serve Shares Renders One Way

Status: Active. On branch `calummoore/serve-one-way-render-sharing-koak`, no pull request yet. The pull request that completes the work deletes this plan and the follow-up item `plans/follow-ups/serve-head-reads-base-renders.md`, as the `plans` skill says.

Changes is the comparison of the head, the working tree, with the base, a Git commit. In Serve, the base keeps its renders under the plain keys of the one render cache, and its documents under render store keys without a side part. So a later head read can take a base render. A test on 2026-12-05 showed a working-tree page with the folder of the base. `build` and `publish` with Changes already share one way since #734, through the base handle of `RenderCacheHandle`, but only one call in `crates/mokly-cli/src/static_setup.rs` turns that on, and no test fails when it goes.

On 2026-12-05 Cal chose option A of the follow-up item, in his words "1 = A", in workspace 507: Serve shares renders one way, from the head to the base, in the render cache and in the render store, as builds with Changes do. Rejected: option B, one entry for each key with a tag of the side, because it needs a new replace call on the `RenderCache` trait and leaves two mechanisms for one rule. The follow-up item holds the facts, the reproduction, and the rejected approaches.

This change does not cover these items:

- The protocol pages. A separate docs workspace makes `docs/protocol/mokly-runtime.md`, `mokly-sidecar.md`, `mokly-build-pass.md`, and `mokly-render-store.md` state this answer, with status lines that link the follow-up item. This branch changes those pages only after that pull request merges, and then only what is left, such as the status lines.
- The persistence identity of [`plans/follow-ups/side-specific-render-store-identity.md`](./follow-ups/side-specific-render-store-identity.md). That decision stays open. Its current rule stays: each side computes its own identity, so the sides share no stored JavaScript document today. This change gives every base document a side part, JavaScript documents included, so that the one-way rule still holds if its option A lands later.

Contract owners:

- [Runtime](../docs/protocol/mokly-runtime.md#render-graph-and-cache), [sidecar bundling](../docs/protocol/mokly-sidecar.md#bundling), [build pass renders](../docs/protocol/mokly-build-pass.md#renders), and [render store identity](../docs/protocol/mokly-render-store.md#identity), through the docs workspace.
- The [graph README](../crates/mokly-graph/README.md), the [render README](../crates/mokly-render/README.md), and the [CLI README](../crates/mokly-cli/README.md).

Replaced ways:

- `RenderCacheMode`, `Runtime::enable_build_cache_sharing`, and the opt-in in `static_setup.rs` → the base handle for every base runtime. Consumers: `Runtime::cache_handle`, `Runtime::for_base`, and `static_setup::setup`. Moved and deleted in Milestone 3.

## Design

Each item below is my call of 2026-12-06 under the decision test, unless it names Cal.

1. `Runtime::cache_handle` gives the base handle to every base runtime and the plain handle to every other runtime. The existing `head_styles` field marks a base runtime: `Runtime::for_base` sets it, and so does `Runtime::new` with a `BaseSide`. Reason: a new field would be the removed mode under another name. Builds keep the same handles, because every `build` and `publish` with a base pins it and so turns on the opt-in today.
2. `RenderCacheHandle::for_build_base` becomes `for_base`, and the doc comments name every command, not only builds. Reason: the name follows the rule.
3. The handle names the key of the entries of its own side: the plain key for the head, the `base:` key for a base. A side keeps its own document under that key in the render cache, stores it under `StoreKey::new` of that key and the build identity, and offers that key to the store writer. So the writer reads the entry of the side that made the offer, with no change in `render_batch.rs`. Head store keys stay as they are. Reason: one key for the document of a side across the cache, the store, and the offer.
4. After a render cache miss, a base first probes the store index for the head store key, without IO, and loads that document only when the index holds it. Then it loads its own store key. Reason: a base miss still makes one store lookup, so the `render.store` counts keep one lookup for each read.
5. A base read of a stored head document keeps the document under the base key of the render cache. Reason: the base keeps one cached copy, as today, and the head never reads base keys.
6. The early-render listing of a base counts a document as stored when the index holds the head store key or the base store key.

## Milestone 1: Documentation and protocol

Depends on: none

The docs workspace owns the four protocol pages. This branch waits for its pull request, then merges `main`.

- [x] The docs workspace states the answer on the four protocol pages and splits `mokly-runtime.md` and `mokly-sidecar.md` at their line cap. Branch: owned by the docs workspace. Merged as #746 on 2026-12-07.
- [x] Merge `main` after that pull request merges, with the `git-merge` skill.

## Milestone 2: Red tests

Depends on: none

Each test builds each side from the production calls: the base runtime comes from `Runtime::for_base`, and the handle from `Runtime::cache_handle`. Each side has a renderer that gives other bytes under an equal key. Each test fails on `main` on an assertion about the bytes or the render count.

- [x] An early base render of a document, then a head request: the head renders its own document.
- [x] A base-first component fragment, then a head fragment request: the head renders its own fragment.
- [x] The mode of a Serve base runtime: a runtime composed as Serve composes its head, then `for_base`, reads head renders and keeps its own renders apart.
- [x] A stored base document: after a restart with an empty render cache, a head cache miss does not read it.
- [x] The base reads its own stored document after a restart, and a stored head document first. These cases pass on `main`, so Milestone 3 adds them and breaks the code on purpose to see each one fail.

The four red tests are in `crates/mokly-render/src/_tests_/serve_render_sharing_tests.rs`. Their failures on `main`: `.context/serve-one-way-render-sharing/evidence/m2-red-run.log`.

## Milestone 3: One-way sharing in every command

Depends on: 2

- [x] Remove `RenderCacheMode`, `Runtime::enable_build_cache_sharing`, and the opt-in in `static_setup.rs`. Select the handle as the design says.
- [x] Rename `for_build_base` and update its callers and doc comments.
- [x] Apply the store rule of the design to the store key, the lookup, the early-render listing, and the offer.
- [x] Update every test that the changed behaviour breaks, and name each one in the report. Remove no test. Only the rename touched existing tests: `build_cache_tests.rs`, `stylesheet_cache_tests.rs`, and `crates/mokly-compare/tests/build_pass_tests/support.rs`.
- [x] Update the graph, render, and CLI READMEs, and the graph code map.
- [x] Run the targeted tests of `mokly-graph`, `mokly-render`, `mokly-cli`, `mokly-server`, and `mokly-compare`. Logs: `.context/serve-one-way-render-sharing/evidence/m3-suite-*.log`.
- [ ] Run the repository suite on the tree with `main` merged.

## Milestone 4: Follow-up items and status lines

Depends on: 1, 3

- [x] Delete `plans/follow-ups/serve-head-reads-base-renders.md`.
- [x] Update the **Related** lines of the follow-up items that name it, and keep their facts. Also update the sentences that still state two-way sharing, and the line references that this branch moved.
- [x] Remove or narrow the status lines that link it, as the `plans` skill says: `mokly-render-store.md`, `mokly-runtime.md`, and `mokly-sidecar.md`.

## Milestone 5: Proofs

Depends on: 3

Evidence goes under `.context/serve-one-way-render-sharing/evidence/`.

On 2026-12-06 the performance orchestrator, for Cal, approved this plan and fixed the bars before any data. The Serve runs use Conductive pull request #709, head `fa86dd8b1`, base `9d94cdcc`, with an empty `renders` kind before each cold run. The scenarios are S1, a cold start, S2, an edit of a leaf screen and of a shared component on the same process, S3, a warm restart, and S4, a start on the edited tree followed by its restore. Each difference is the branch minus `main`, paired in the alternating order of the runs:

1. Time to the first Changes, in S1 and in S3: the mean of the paired differences is at most +3%.
2. Time from an edit to Changes, for each edit: the mean of the paired differences is at most +5% or +150 ms, whichever is larger.
3. Store: S3 hits are not lower by more than 1%, S1 writes are not higher by more than 1%, and no fault occurs.
4. Head renders: in S1 and S2, `documents − cacheHits` and `fragments` equal those of `main`. In S4, extra head renders occur only for the views whose key returned to a key that only the base rendered.
5. S4, from the restore to Changes: reported only.
6. Memory: the peak of the summed RSS and the `memory.peak` of the unit are each at most 2% higher on the mean, and the swap peak is at most 100 MiB higher on the mean.

Every run must also pass two checks: the folder probe shows the checkout folder on the branch, and each build of the proof is byte-identical to `main`, the terminal text without durations included.

- [ ] Byte-identical output and terminal text of two Conductive pull request #709 builds per arm and of an `examples/basic` build with Changes, against `main`.
- [ ] The Serve measurement, on the bars above: five pairs of S1 to S3 and three pairs of S4.
- [ ] Smoke test: the reproduction of 2026-12-05, a page that prints its working folder, shows the checkout folder after a revert.

## Milestone 6: Verification, commit, review, and pull request

Depends on: every other milestone

- [ ] Run the targeted tests and the complete gate named in `AGENTS.md`.
- [ ] Commit with Conventional Commits and push the branch.
- [ ] Review the complete local diff against `origin/main` with the `implementation-review` skill after the push. Report the findings, then apply the fix rule: fix the `fix now` findings, record follow-up items under `plans/follow-ups/` for the rest, re-review once, and report.
- [ ] Delete this plan when the `plans` skill says, under "Deleting the plan".
- [ ] Open the pull request. Its description gives the decision and the design calls of this plan with their dates, a permalink to this plan, the measurements, and the follow-up items that the change adds.
