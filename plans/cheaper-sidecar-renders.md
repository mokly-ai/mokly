# Cheaper Sidecar Renders

Status: Active. On branch `calummoore/conductive-cheaper-sidecar-renders-63nf`, no pull request yet. The pull request that completes the work deletes this plan, as the `plans` skill says.

A cloud pull-request build of the Conductive catalogue must finish in under 5 minutes in the E2B template `mokly-build-v11`. After the snapshot capture work, every remaining phase of that build is CPU-bound, and sidecar renders use the largest share of the CPU. This change makes each sidecar render of `build` and `publish` cheaper. The output stays byte-identical to `main`: the static files, the published files, the warnings, and the diagnostics.

The task of 2026-12-02 (Cal) sets these limits. The change does not switch React to its production build and does not change `NODE_ENV` or the JSX development mode. It adds no store or cache of render results across views, which the remote render cache plan owns. It does not change the sidecar flags or the recycle rules, which the "captures at full CPU" work owns. The acceptance check is Cal's: on E2B, three interleaved pairs of untimed Conductive builds of this branch against `main`, a mean at least 5% shorter, every pair shorter, byte-identical output, and the memory rules of the build effort.

Contract owners:

- [Render sidecar](../docs/protocol/mokly-sidecar.md) and [sidecar render records](../docs/protocol/mokly-sidecar-render-records.md). The change keeps every requirement of both pages, so neither changes.
- The [render sidecar README](../packages/mokly/src/sidecar/README.md). The change adds no entry point, so it does not change.

## Measured split

Measured on 2026-12-02 on Conductive PR #709 (`fa86dd8b1`, 13,736 views) with the release core of `main` (`4e81a03a1`), on a 4 vCPU machine. The evidence is under `.context/cheaper-renders/reports/`.

- A system-wide `perf` sample of one whole build gives the CPU split of the build: the Node sidecar main threads 52%, their V8 background threads 10%, the Rust core 19%, `git` 5%, and other processes the rest. So the sidecars use about three times the CPU of the core.
- A chunked V8 CPU profile of all 134 sidecars of the same build gives 1,539 s of busy main-thread time. Render requests use 994 s of it, garbage collection 164 s, `describe` in each new sidecar 107 s (0.8 s each), and the response encoding 55 s.
- Inside render requests, each part has the share in the table below. A part that no candidate of this change removes says why.

| Part of the render requests                                                              | Share | Candidate                                                                                                                               |
| ---------------------------------------------------------------------------------------- | ----- | --------------------------------------------------------------------------------------------------------------------------------------- |
| The splice loop of `finishMarkup`, which copies the whole HTML once for each replacement | 46.2% | Splice in one pass                                                                                                                      |
| React SSR, the catalogue code, and Mokly's wrappers, together                            | 42.1% | Its parts are below                                                                                                                     |
| React development code, self time                                                        | 22.2% | Out of scope: the React build is Cal's decision                                                                                         |
| The catalogue bundle, self time                                                          | 6.3%  | Out of scope: consumer code                                                                                                             |
| The parse5 tree of the whole fragment                                                    | 7.3%  | Option I                                                                                                                                |
| Two props digests of each component instance                                             | 4.3%  | One digest for each instance                                                                                                            |
| A fresh random boundary token for each marker                                            | 1.4%  | Tokens from a pooled random source                                                                                                      |
| Prop validation of each instance                                                         | 2.7%  | Option H                                                                                                                                |
| A parse5 parse of each generated marker comment                                          | 1.6%  | Options C and I                                                                                                                         |
| The response encoding                                                                    | 5.5%  | Option D                                                                                                                                |
| Mokly's own React elements                                                               | 7.7%  | Option D. React captures an owner stack only for the first 10,000 elements in each second, so fewer elements save less than this share. |
| Per-render CSS setup                                                                     | 0.1%  | None                                                                                                                                    |

A `--debug-timings` build of `main` took 1,206 s and gives the core's share of each render. Its 62,106 documents took 2,461.6 s in `render.document`. Its 42,222 sidecar renders took 2,075.2 s in `render.fragment`, the core's wait for a render, and 1,761.5 s in `sidecar.render`: 69.3 ms for each screen and 7.0 ms for each component. So the sidecar's own work is 72% of the document time, the transfer and the queue 13%, and the core's own composition 16%. The transfer is 7.4 ms for each render, and most of it is the wait for a free sidecar: the encoding and the decoding use 7% of the sidecar render CPU and at most 5% of the core CPU.

A replay of 1,000 recorded Conductive render requests in one sidecar process tests the two smallest options. Option A takes 37% to 42% less time than `main`, and option B 45% to 50% less. Every response frame of both options is byte-identical to the frame of `main`.

## Decisions

### 1. Which per-render work this change removes

- **Severity:** Medium. **Effort:** Medium.
- **Source:** Design.
- **Category:** Performance.
- **Location:** `packages/mokly/src/sidecar/markup.ts:106`, `packages/mokly/src/authoring/components.ts:96`, and `packages/mokly/src/sidecar/render-session.ts:30`.
- **Terms:**
  - **Sidecar:** the Node process under `packages/mokly/src/sidecar` that bundles, evaluates, and renders the JavaScript entries. A build runs one for each core by default.
  - **Splice:** the last step of `finishMarkup`. It replaces each private boundary `<template>`, each extracted `<style>`, and each rewritten link attribute in the rendered HTML.
  - **Props digest:** the SHA-256 of the canonical encoding of an instance's props. The usage record and the instance marker comment both carry it.
  - **Boundary token:** the 24 random bytes in hex that authenticate one private marker of a render.
- **Background:** Each render request runs React SSR, parses the HTML with parse5 to authenticate the markers, and splices the result. The splice applies each replacement to the whole string, from the last to the first. Each step makes V8 copy the whole HTML. A Conductive screen has hundreds of markers in hundreds of kilobytes of HTML. A synthetic 200 KB fragment with 400 replacements takes 28 ms in this loop and 0.1 ms in one pass.
- **Problem:** The splice costs time in proportion to the HTML size times the number of markers. It takes 46% of the render CPU on Conductive. Each component instance also computes its props digest twice, each time with a new copy of its props, and draws fresh random bytes for each of its two boundary tokens.
- **Impact if no action:** Every phase that renders stays CPU-bound on work that does not change the output. The build stays far above its 5-minute goal.
- **Root question:** Which work can leave each sidecar render of `build` and `publish`, so that the whole build is at least 5% shorter on E2B, with byte-identical output and within the memory rules?
- **Options:**
  - **A.** Splice in one pass. Sort the replacements by start once, and join the unchanged pieces and the new texts. Overlapping ranges keep the current sequential splice, so every input keeps its exact bytes. It removes about 46% of the render CPU and much of the garbage of each render. Effort: Medium, with the proof and timing builds that every option shares.
  - **B.** A, and one props encoding and one props digest for each component instance, which the usage record and the marker comment share. Boundary tokens come from a pooled random source, 24 fresh bytes for each token. It removes about 50% of the render CPU. Effort: Medium.
  - **C.** B, and a strict reader for the attributes of the generated marker comments, with parse5 for any text outside the strict form, and one invocation-source result for each file in a render. It removes about 53%. Effort: Medium.
  - **D.** C, and a faster response encoder and request decoder with the same bytes, and fewer Mokly React elements for each instance, such as no style `Scope` element when no style adapter needs one. It removes about 56%. Effort: Medium.
  - **E.** B, and a cheaper document composition in the core. This is outside the task, which asks for cheaper sidecar renders, so it needs Cal's scope change. Its example, one parse fewer in the normalization, conflicts with the rule that Mokly uses the re-parsed browser tree. Effort: Large.
  - **F.** B, but drop each replacement inside a removed `<style>` element in place of the sequential fallback. This fixes the broken bytes of a rewritten link on a `<style>` element and removes the quadratic fallback. That one input then changes its output, so it needs a red regression test and Cal's acceptance of the output change. Effort: Medium.
  - **G.** B, with the one-pass splice as one sidecar helper that `finishMarkup` and the dynamic-import rewrite in `packages/mokly/src/sidecar/postcss-context.ts` both use. The ranges of that rewrite never overlap, so its bytes stay the same. That second site is not on the render path, so it adds review scope but no measured gain. Effort: Medium.
  - **H.** B, and per-sidecar memos with a size limit for the prop-validation verdict, keyed by the schema and the props digest, and for the invocation-source path, keyed by the file name. Validation does not change the props, so a stored verdict gives the same output. It removes up to about 4% more of the render CPU. The digest must come before the validation, the memos must stay within the memory rules, and Cal must confirm that they are not the excluded render cache. Effort: Medium.
  - **I.** B, and move the work after the React render into the core. The sidecar returns the React HTML and the token of each marker. The core checks the templates, removes the `<style>` elements, and rewrites the links in the parse that it already does. This removes the parse5 tree and the marker parses from the sidecar, about 9% more of the render CPU, and adds some core work. It changes the render-records contract and the memoized fragment. The core must compute the physical parents of the markers, the Emotion and styled-components attribution must cross the boundary, and the core tree must stay equal to today's tree for every input. Effort: Large.
- **Left out:**
  - A React production build: the task excludes it, and Cal decides it separately.
  - A smaller `Error.stackTraceLimit` while React renders, to cut the cost of React's development owner stacks: it changes the stacks of React's development warnings, so the diagnostics would not stay byte-identical, and React's development behaviour is Cal's separate decision.
  - A store or a cache of render results across views: the remote render cache plan owns it.
  - Other recycle rules or sidecar flags: the "captures at full CPU" work owns them. Its memory-only recycling for `build` also removes most of the new sidecars, and with them most of the 0.8 s `describe` of each new sidecar.
  - A tokenizer in place of the parse5 tree of the whole fragment: authentication needs the HTML5 tree, and a tokenizer cannot prove the same tree for consumer HTML. Option I removes that tree from the sidecar instead.
  - One random prefix and a counter for each render, in place of a random token for each marker: anyone who sees one token can then predict the others, so the private tokens of the render-records contract break.
- **Wider fix:** G, after the merge. The class is a last-to-first splice on a whole string, and one shared one-pass helper prevents it in the sidecar. G reaches `postcss-context.ts`, which this change does not otherwise touch, and gives no measured gain, so a follow-up item holds it.
- **Previous examples:** The same splice class is in `packages/mokly/src/sidecar/postcss-context.ts:90`, and in `apps/site/src/docs/sample-lines.ts:51` and `apps/site/src/docs/sample-render.ts:76` of the cloud site. The last two are outside Mokly.
- **Recommendation:** B. A holds almost all of the gain, and the two additions in B cannot change the bytes. C and D add code for a few percent more. F changes the output, H keeps state across renders, and E and I change the core or a contract for a few percent at most.
- **Action:** ask the user, because the user asked to approve the planned change before any product code.
- **Answer:** B, from Cal's performance orchestrator under Cal's performance delegation, 2026-12-02. Reason: B keeps every output byte, changes no contract, and holds almost all of the measured gain. Conditions:
  - A table-driven unit test of the splice compares each case with the sequential splice: disjoint and adjacent ranges, a range at the start and at the end, an empty replacement, and the overlap of a deferred link on a `<style>` element with the exact bytes of `main`. The randomized check stays a one-time proof, and the pull request description records its result.
  - Each boundary token takes 24 fresh bytes of the CSPRNG. No byte serves two tokens, no token derives from another, and each sidecar process has its own pool. A unit test shows that two tokens of one draw differ and that the pool draws again.
  - The full byte comparison of Conductive #709 and `examples/basic`, and the replay with equal response frames, run as planned.
  - Follow-up items record G as fix after merge, the broken bytes that F would fix, C, D, and H as later gains with H waiting for a separate decision, and E and I outside this task.

## Design calls

- New tests (Cal's condition of 2026-12-02, which replaced my call of no new test). `tests/sidecar_splice.test.ts` compares each case of a table with the sequential splice of `main`, and checks the bytes of `main` for a deferred link on an extracted `<style>` element through `finishMarkup`. `tests/sidecar_boundary_tokens.test.ts` checks that the tokens of one draw use each byte once and that an empty pool draws again. A case of the existing material-key test checks that the shared props digest equals `reviewMaterialKey`. The randomized equivalence check, the replay, and the byte comparisons stay one-time proofs under `.context/`.
- Overlapping ranges keep the sequential splice (my call, 2026-12-02). Only a rewritten link attribute on a `<style>` element gives an overlap. `main` writes broken bytes in that case, and this change keeps them. A follow-up item records that defect, because its fix changes the output.
- Pooled boundary tokens (my call, 2026-12-02, with Cal's condition). Each token takes 24 fresh bytes of the CSPRNG, `randomBytes` of `node:crypto`. No byte serves two tokens, and no token derives from another token, so a consumer that sees one token learns nothing about the others. Each sidecar process has its own pool, which one draw fills with the bytes of 256 tokens.

## Milestone 1: One-pass splice

Depends on: none

The splice of `finishMarkup` joins the pieces once. Overlapping ranges keep the sequential splice.

- [x] Change the splice in `packages/mokly/src/sidecar/markup.ts`.
- [x] Add `tests/sidecar_splice.test.ts`: a table of cases compared with the sequential splice, and the bytes of `main` for a deferred link on an extracted `<style>` element. See each new case fail first.
- [x] Run the randomized equivalence check of the old and the new splice once, with overlapping ranges. Save its output under `.context/cheaper-renders/`.
- [x] Run the targeted sidecar tests of `AGENTS.md`.

## Milestone 2: One props digest and pooled tokens

Depends on: none

Each component instance encodes and digests its props once. Boundary tokens come from a pooled random source.

- [x] Share one props encoding and one digest in `packages/mokly/src/authoring/components.ts`.
- [x] Take boundary tokens from a pooled random source in `packages/mokly/src/sidecar/render-session.ts`.
- [x] Add `tests/sidecar_boundary_tokens.test.ts` and a shared-digest case to the material-key test. See each new case fail first.
- [x] Run the targeted sidecar and authoring tests of `AGENTS.md`.

## Milestone 3: Proofs and local timing

Depends on: 1, 2

- [x] Replay the recorded Conductive render requests against the dist of `main` and of this branch. Save the response hashes and the times under `.context/cheaper-renders/`.
- [x] Build Conductive PR #709 and `examples/basic` with `main` and with this branch. Compare the output trees, the standard output, and the distinct warnings byte for byte.
- [x] Confirm that each tested dist holds the code that it claims: the new functions of `splice.ts`, `boundary-tokens.ts`, and `encodeProps` are in the product dist and absent from the control dist.
- [x] Time untimed Conductive builds of both arms in one machine, and record the peak memory and the lowest MemAvailable of each.
- [x] Record a follow-up item for the broken splice of a rewritten link on a `<style>` element.
- [x] Record follow-up items for the remaining render costs that options C, D, H, and I name.
- [x] Record a follow-up item for option E, the core composition, which is outside this task.
- [x] Record a follow-up item for the wider fix of option G: one shared one-pass splice helper in the sidecar.

## Milestone 4: Verification, commit, review, and pull request

Depends on: every other milestone

- [x] Run the targeted tests, the repository suite, and the complete gate named in `AGENTS.md`. The local gate passed the repository, viewer, and browser suites. Cal moved the pull request before the last local cloud suites on 2026-12-02. Missing `terraform` and `helm` block three cloud suites here, and Required CI runs them.
- [x] Commit with Conventional Commits and push the branch. Send the SHA to Cal for the official E2B check.
- [x] Review the complete local diff against `origin/main` with the `implementation-review` skill after the push. Report the findings, then apply the fix rule: fix the `fix now` findings, record follow-up items under `plans/follow-ups/` for the rest, re-review once, and report.
- [ ] Delete this plan when the `plans` skill says, under "Deleting the plan".
- [ ] Open the pull request. Its description gives the decisions and the design calls of this plan with their dates, a permalink to this plan, and the follow-up items that the change adds.
- [ ] Wait for CI with the `ci-wait.sh` script of the `finish-work` skill. Send the pull request link and the SHA to Cal.
