# Sidecar Render Later Gains

Status: Active. On branch `calummoore/conductive-sidecar-render-later-gains-2xfa`, no pull request yet. The pull request that completes the work deletes this plan, as the `plans` skill says.

A cloud pull-request build of the Conductive catalogue must finish in under 5 minutes in the E2B template `mokly-build-v11`. After #665, each sidecar render still does work that does not change its output. The follow-up item `plans/follow-ups/sidecar-render-later-gains.md` names that work. This change removes the parts of it that a measurement shows, with byte-identical output.

The task of 2026-12-02 (Cal) sets these limits. The change applies options A and B of the follow-up item without the request decoder and without the style `Scope` element, as Cal's answer to decision 1 says. Memos across renders wait for a decision of Cal and stay out. The change does not touch `NODE_ENV` or the JSX development mode, and it does not touch the heap-growth files of workspace 490. The acceptance check is Cal's: on E2B `mokly-build-v11`, three interleaved pairs of untimed Conductive #709 builds of this branch against `main`, a mean at least 3% shorter, every pair shorter, byte-identical output, and the memory rules of the build effort.

Contract owners:

- [Render sidecar](../docs/protocol/mokly-sidecar.md) and [sidecar render records](../docs/protocol/mokly-sidecar-render-records.md). The change keeps every requirement of both pages, so neither changes.
- The [render sidecar README](../packages/mokly/src/sidecar/README.md). Its encoder entry changes only when the encoder's description changes.

## Measured split

Measured on 2026-12-02 on Conductive PR #709 (`fa86dd8b1`, 13,736 views) with the release core and the dist of `main` (`3205652bf`), on a 4 vCPU machine. The evidence is under `.context/later-gains/`.

- A timed build (`--debug-timings`) took 1,344 s. Its 42,218 sidecar renders took 1,301 s of sidecar time, 30.8 ms each. The core waited on 1.21 renders on average: 1.65 in the head capture, 1.59 in the base tree, 0.95 in `review.compare-views`, 2.52 in the page writes, and 0.66 in the snapshot capture, which also renders 11,764 fragments.
- The replay records the requests of each sidecar of that build and runs them again in one process. Its 4,138 response frames of sidecar 108868 are byte-identical to the live frames.
- A V8 profile of that replay gives 152.0 s of busy CPU in its 4,133 render requests. The table gives the share of each part. It confirms the split of the follow-up item.

| Part of the render requests                           | Share | Part of this change                                     |
| ----------------------------------------------------- | ----- | ------------------------------------------------------- |
| React's server renderer, `react`, and the JSX runtime | 36.6% | Out of scope: Cal's pending decision on the React build |
| The catalogue bundle and V8 builtins                  | 17.5% | Out of scope: consumer code                             |
| The response encoding                                 | 8.2%  | Yes                                                     |
| The parse5 tree of the whole fragment                 | 7.4%  | No: `render-checks-in-core.md`                          |
| `copyData` of each instance's props, twice            | 5.2%  | No: no measurable gain                                  |
| Prop validation                                       | 4.7%  | No: memos across renders wait for Cal                   |
| Garbage collection                                    | 4.6%  | Falls with the rest                                     |
| The `finishMarkup` walk                               | 2.9%  | No                                                      |
| The parse5 parse of each generated marker comment     | 1.8%  | Yes                                                     |
| Invocation sources                                    | 1.4%  | Yes                                                     |
| The style dedupe of each render result                | 1.3%  | No: no measurable gain                                  |
| The request decoding                                  | 0.3%  | No: no measurable gain                                  |

A paired replay runs each request on two dists in one process, in alternating order, so that the drift of the machine affects both alike. Every paired replay gave equal response frames. Each prototype is a patch of the `main` dist. Two identical dists differ by up to 2.4% on the sum of the render times and up to 3.1% on the sum of the CPU times, but by at most 0.6% on the median of the per-render ratios. So a part shows a gain only when its median is outside that band.

| Prototype against `main`                                   | Render time, sum | Median per render |
| ---------------------------------------------------------- | ---------------- | ----------------- |
| Exact faster encoder                                       | −4.6%            | −3.7%             |
| Strict reader of the marker attributes                     | −3.4%            | −1.6%             |
| No style `Scope` element without a style adapter           | −2.0%            | −1.2%             |
| One source path for each file in a render                  | −1.6%            | +0.3%             |
| Faster request decoder                                     | −0.7%            | +0.3%             |
| Indexed instance lookups of the marker records             | −0.5%            | +0.6%             |
| Keyed style dedupe                                         | −0.3%            | +1.3%             |
| Lazy error paths in `copyData`                             | −0.2%            | −0.4%             |
| The first four together, all 4,133 renders, in both orders | −9.8%            | −6.5%             |
| All eight together, all 4,133 renders, in both orders      | −10.5%           | −7.1%             |
| Props as finished text, on top of the first four           | −0.8% to −2.2%   | +0.2% to +0.4%    |

- A paired replay of sidecar 151210 of the page writes, with more component renders, gives −10.1% for the first four parts together, −5.4% on the median, and equal frames.
- The source paths show no gain on the replay. Their share of the profile, 1.4% of the busy CPU, is the reason to keep them.
- The decoder saves about 30 ms on the 16 MB `restoreGeneration` frame that starts a sidecar, and nothing measurable on a render request.
- A walk that proves a value safe for the native `JSON.stringify` gains nothing: the instance, slot, and marker records have unsorted keys, so the walk falls back at once.
- 9.8% of the render time is about 127 s of the 1,301 s of sidecar time. The build saves 32 s when the 4 CPUs are its only limit, and about 105 s when each render is on its critical path. So the estimate for the whole build is 2.4% to 7.8%. Only a whole-build measurement on the template settles it.

## Acceptance

Cal's official check of `a92e815bc`, 2026-12-02: E2B `mokly-build-v11`, untimed `mokly build --base 9d94cdcc` of Conductive #709. Both arms used the release core of `deb0bcc13`, the control with `main`'s `mokly/dist` and the candidate with this branch's dist, both in each sandbox.

| Sandbox | Order | `main`  | Branch | Change        | Lowest MemAvailable | Max swap  | Output digest |
| ------- | ----- | ------- | ------ | ------------- | ------------------- | --------- | ------------- |
| 1       | AB    | 987 s   | 921 s  | −66 s (−6.7%) | 1,387 → 1,356 MiB   | 0 → 1 MiB | equal         |
| 2       | BA    | 1,050 s | 964 s  | −86 s (−8.2%) | 1,302 → 1,474 MiB   | 1 → 1 MiB | equal         |
| 3       | AB    | 813 s   | 784 s  | −29 s (−3.6%) | 1,293 → 1,287 MiB   | 1 → 1 MiB | equal         |

The mean is −60 s (−6.1%), shorter in 3 of 3 pairs, against a bar of at least 3% with every pair shorter. The digest covers all 11,645 output files. The lowest MemAvailable is 45 MiB higher on the mean.

## Decisions

### 1. Which byte-neutral render work leaves each render

- **Severity:** Medium. **Effort:** Medium.
- **Source:** Design.
- **Category:** Performance.
- **Location:** `packages/mokly/src/sidecar/json.ts:2`, `packages/mokly/src/sidecar/markup-records.ts:39`, `packages/mokly/src/authoring/usage.ts:15`, `packages/mokly/src/sidecar/styles.ts:124`, and `packages/mokly/src/sidecar/transport.ts:8`.
- **Terms:**
  - **Sidecar:** the Node process under `packages/mokly/src/sidecar` that bundles, evaluates, and renders the JavaScript entries. A build runs one for each core.
  - **Paired replay:** a run of the recorded requests of one sidecar against two dists in one process, which compares their response frames and their times.
  - **Marker comment:** the generated comment of an authenticated Mokly boundary, such as `mokly-slot:start id="r-4" instance="r-3" name="body"`.
  - **Style `Scope` element:** the React element that `collectStyles` adds around each component instance and slot, so that styled-components and Emotion attribute rules to their owner.
  - **Owner stack:** the `Error` stack that React's development build captures for an element. It captures one only for the first 10,000 elements in each second.
- **Background:** The follow-up item names five parts of each render that keep the bytes: the parse5 parse of each marker comment, the invocation source of each instance, the recursive response encoder, the request decoder, and the style `Scope` element. The measured split above confirms its shares. The paired replay measures each part as a prototype. Three parts give a gain outside the noise: the encoder, the strict reader, and the `Scope` element. The source paths hold 1.4% of the profile, within the noise of the replay. The decoder gives nothing measurable.
- **Problem:** Each render parses each of its own marker comments with a full HTML parser, resolves the same file name again for each instance, and builds its response text with a closure, an array, and a joined copy for each array. Catalogues without styled-components or Emotion still get one `Scope` element for each instance and slot.
- **Impact if no action:** About 10% of each sidecar render stays on work that does not change the output. The build stays further from its 5-minute goal.
- **Root question:** Which byte-neutral work can leave each sidecar render, within the options A and B of the follow-up item and with no state across renders, so that Cal's check passes: a whole-build mean at least 3% shorter, every pair shorter, identical output, and peak memory at most 2% above `main`? The options check widened the first question, which named only the mean.
- **Options:**
  - **A.** Change nothing. Record the numbers in the follow-up item and open a docs-only pull request, as the task says for a change that cannot reach its goal. Effort: Small.
  - **B.** The four parts with a measured or profiled gain. A strict reader of the marker attributes, with parse5 for any text outside the strict form. One source path for each file in a render. An exact faster encoder: the same `Object.entries` read order, the same array reads, and no joined copy for each array. No style `Scope` element when no adapter attributes rules. It saves 9.8% of the render time on the replay. It leaves out the decoder, which the option B of the follow-up item names. Effort: Medium.
  - **C.** B and the faster request decoder of the item. The decoder adds a parser and its tests for no measurable gain. Effort: Medium.
  - **D.** C and three byte-neutral parts from the profile: lazy error paths in `copyData`, a keyed style dedupe, and indexed instance lookups of the marker records. None of them shows a gain outside the noise, and the dedupe is 1.3% slower by the median. They are also outside the options of the follow-up item. Effort: Medium.
  - **E.** B, and each instance's props reach the encoder as finished text. `encodeProps` writes the text from its sorted tagged entries with the native `JSON.stringify`, and the render result passes it to the encoder through its replacement map. The bytes stay equal by construction. The options check added this option. A paired replay on top of B gives −0.8% and −2.2% on the sum in the two orders, within the noise, and is 0.2% to 0.4% slower on the median. So it gives no gain. Effort: Medium.
- **Left out:**
  - Memos across renders, and a source-path table for each generation: `plans/follow-ups/sidecar-render-memos.md` holds them, and they wait for a decision of Cal.
  - A React production build or another owner-stack limit: they change React's development behaviour, which waits for a decision of Cal.
  - The native `JSON.stringify` after a safety walk: it gains nothing on this data, and it reads each accessor twice, where `main` reads it once.
  - The native `JSON.stringify` without the key sort, or a wire format that sends the HTML outside the JSON text: both change the response bytes.
  - The instance wrapper's Fragment: the owner provider could take the two templates and the owned element as three arguments with the same HTML and `useId` values. It has no measured gain, and the task takes element changes only with one. The provider and the templates carry required behaviour. The slot's Fragment cannot go this way, because a child argument marks the consumer's element as validated.
  - Style hooks inside the wrappers, so that catalogues with styled-components or Emotion also lose `Scope`: Conductive has no style adapter, so this has no measured gain.
  - A tokenizer in place of the parse5 tree of the fragment, or the move of the marker checks into the core: the first cannot prove the same tree, and the second changes a contract. `plans/follow-ups/render-checks-in-core.md` holds it.
- **Wider fix:** None. Each part is a cost, not a defect class.
- **Previous examples:** #665 made each render about half as expensive with byte-identical output. #463 made the response encoder build object text in one pass with the same bytes.
- **Recommendation:** B. It keeps every part with a measured gain and the source paths, whose cost the profile shows, and it keeps every byte and contract for Conductive and `examples/basic`. C, D, and E add code without a measured gain.
- **Action:** ask the user, because the user asked to approve the planned change before any product code.
- **Answer:** B without the style `Scope` part, from Cal's performance orchestrator under Cal's performance delegation, 2026-12-02. Build the strict reader, the source paths, and the exact encoder. Reason: every speed change of this effort keeps the output bytes of every catalogue, not only Conductive and `examples/basic`. Without the `Scope` element, the `$ACTION_KEY` of a `useActionState` form with a server action can change in some other catalogue, so that part needs Cal's decision, like the React production build. C, D, and E stay out. Conditions:
  - Table tests compare the reader with parse5 and the encoder with the legacy encoder, with escaped slot names, text outside the strict form, getters, and array lengths. The randomized comparisons stay one-time proofs, and the pull request description gives their results.
  - The byte proofs cover the full Conductive #709 build and `examples/basic`, and a paired replay of the product dist gives equal frames.
  - A follow-up item asks Cal for the `Scope` part. It gives its measured gain, its risk, and at least one guarded option. The existing follow-up item records that the decoder has no measured gain.

## Design calls

- The encoder stays exact (my call, 2026-12-02). An object keeps `Object.entries`, so its getters run once, in property order. A plain array is read as the built-in array iterator reads it: its length before each element and once at the end. A plain array is not a proxy, has the prototype `Array.prototype` and no own `Symbol.iterator`, and the built-in iterator and its `next` are in place. Any other array, a proxy included, keeps `Array.from`. Keys sort by insertion for a short list and by the current sort for a long one. Catalogue code that replaces a built-in method, such as `join` or `sort`, is outside the claim, as for the rest of the sidecar. The new loop allows deeper nesting before the stack overflows, and `copyData` keeps every response value under 64 levels. The tests of `tests/sidecar_json.test.ts` keep their legacy comparison.
- The strict form of the marker attributes (my call, 2026-12-02) is `name="value"` pairs with one space between them. A name is lowercase ASCII letters. A value holds printable ASCII other than `"` and `&`, and the entities `&amp;`, `&quot;`, `&lt;`, and `&gt;`, which the slot name escape writes. A repeated name, any other character, and any other entity go to parse5, so each text keeps the attributes of `main`. The options check compared the prototype with parse5 on 600,256 texts and found no difference in the 154,742 that the strict form accepted.
- The source paths live on the render session (my call, 2026-12-02). One render keeps one result for each file name. A file name whose path is outside the source root throws each time, as before. Nothing is kept across renders.
- New tests (my call, 2026-12-02, with Cal's condition of 2026-12-02). A table test compares the strict reader with the parse5 read of `main` on edge cases, such as escaped slot names and text outside the strict form. New cases of `tests/sidecar_json.test.ts` compare the encoder with the legacy encoder on getters, array lengths, and proxies. A randomized comparison of each stays a one-time proof under `.context/`, and the pull request description gives its result. The source paths keep the behaviour, so they add no test.

## Milestone 1: Strict marker reader and source paths

Depends on: none

- [x] Add the strict reader of the marker attributes, with parse5 for any other text, and use it in `markerRecords`.
- [x] Add the table test of the reader against the parse5 read. See each new case fail on a stub first.
- [x] Keep one source path for each file name on the render session, and use it in the component wrapper.
- [x] Run the targeted sidecar and authoring tests of `AGENTS.md`.

Evidence: `.context/later-gains/tests/` (red run, break checks, targeted run).

## Milestone 2: Exact encoder

Depends on: none

- [x] Change `jsonText` in `packages/mokly/src/sidecar/json.ts` as the design call says.
- [x] Add the array and accessor cases to `tests/sidecar_json.test.ts`. See each new case fail when the code breaks on purpose, because the original encoder already passes them.
- [x] Run the targeted sidecar tests of `AGENTS.md`.

Evidence: `.context/later-gains/tests/break-checks-json.txt` and `targeted-1.txt`.

## Milestone 3: Proofs and local timing

Depends on: 1, 2

- [x] Run the randomized comparisons of the reader and the encoder once. Save their output under `.context/later-gains/`.
- [x] Replay the recorded Conductive requests against the dist of `main` and of this branch, paired. Save the frame hashes and the times.
- [x] Build Conductive PR #709 and `examples/basic` with `main` and with this branch. Compare the output trees, the standard output, and the distinct warning and diagnostic lines byte for byte.
- [x] Confirm that each tested dist holds the code that it claims.
- [x] Rewrite `plans/follow-ups/sidecar-render-later-gains.md` into the decision item of the style `Scope` element: its measured gain, its `$ACTION_KEY` risk, a guarded option, and the decoder's measured non-gain.

Evidence: `.context/later-gains/proofs/out/` and `.context/later-gains/replays/paired-branch1-full/`.

## Milestone 4: Verification, commit, review, and pull request

Depends on: every other milestone

- [ ] Run the targeted tests, the repository suite, and the complete gate named in `AGENTS.md`.
- [x] Commit with Conventional Commits and push the branch. Send the SHA to Cal for the official E2B check.
- [x] Review the complete local diff against `origin/main` with the `implementation-review` skill after the push. Report the findings, then apply the fix rule: fix the `fix now` findings, record follow-up items under `plans/follow-ups/` for the rest, re-review once, and report.
- [ ] Delete this plan when the `plans` skill says, under "Deleting the plan".
- [ ] Open the pull request. Its description gives the decisions and the design calls of this plan with their dates, a permalink to this plan, and the follow-up items that the change adds.
- [ ] Wait for CI with the `ci-wait.sh` script of the `finish-work` skill. Send the pull request link and the SHA to Cal.
