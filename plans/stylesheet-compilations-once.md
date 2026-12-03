# Stylesheet Compilations In The Comparison Captures

Status: Active. On branch `calummoore/conductive-stylesheet-compilations-once-3nk2`, no pull request yet. The pull request that completes the work deletes this plan, as the `plans` skill says.

`mokly build` and `mokly publish` with Changes compile the same stylesheet
roots again and again on a large catalogue. A cold build of the Conductive
pull request #709 catalogue made 6,390 stylesheet compilations, where 1,261
would compile each root once per side. 3,868 of them, 84.2 s of the 125.1 s
of summed `css.bundle` time, ran in the two comparison captures, which are
CPU-bound. This plan removes the capture compilations: each generation keeps
the compressed text of its stylesheets, and each capture keeps the same
buffers in place of its own copy. The output bytes and the warnings stay as
on `main`, and the memory stays within the bounds of the task: at most 2%
more peak use on the mean of the pairs, and at most 200 MiB less lowest
`MemAvailable` in any pair.

The change does not remove the second compilation of each root in graph
preparation, the render cache, the render store, a disk tier, or the files of
the serial-work branch. The section "Not in this change" says why.

Contract owners:

- [Imported styles](../docs/protocol/mokly-imported-styles.md#bundling): when
  a root's stylesheet builds again. It gains the rule of the kept text.
- [Runtime](../docs/protocol/mokly-runtime.md#render-graph-and-cache): the
  render cache. It stays as it is.
- [Startup diagnostics](../docs/protocol/mokly-timings.md): the `css.bundle`
  span and its `cache` field. It stays as it is.
- [Base and head capture](../docs/protocol/mokly-comparison-capture.md): the
  capture bound, which keeps the stylesheets of a side. It stays as it is.
- [Imported styles: PostCSS](../docs/protocol/mokly-imported-styles-postcss.md#dependency-retention)
  and [sidecar PostCSS](../docs/protocol/mokly-sidecar-postcss.md#used-contexts):
  the 64 MiB stylesheet store bound. It stays as it is.
- The [graph README](../crates/mokly-graph/README.md), the
  [render README](../crates/mokly-render/README.md), and the
  [compare README](../crates/mokly-compare/README.md).

## Measured split

Evidence: `.context/stylesheet-compilations/split.md` and
`.context/stylesheet-compilations/probe1-analysis.txt`.

A cold `mokly build --config mokly.config.json --base 9d94cdcc` of
Conductive at `fa86dd8b1`, on `main` at `45518b4f1` with a measurement probe,
on this workspace's computer (4 vCPU), with `--debug-timings`: 338.2 s, 844 s
of unit CPU. Head check 11.7 s, head capture 66.4 s, base preparation 23.3 s,
base capture 62.9 s, compare views 105.7 s, page writes 67.9 s.

| Side | Phase                           | `cache`     | Compilations | Summed |
| ---- | ------------------------------- | ----------- | ------------ | ------ |
| head | `catalogue.validate` class maps | `no-record` | 632          | 12.0 s |
| head | `graph.prepare`                 | `evicted`   | 632          | 8.9 s  |
| head | capture closure walks           | `evicted`   | 1,313        | 27.8 s |
| head | capture style step              | `evicted`   | 628          | 10.3 s |
| base | `catalogue.validate` class maps | `no-record` | 629          | 10.1 s |
| base | `graph.prepare`                 | `evicted`   | 629          | 9.8 s  |
| base | capture closure walks           | `evicted`   | 1,303        | 37.2 s |
| base | capture style step              | `evicted`   | 624          | 8.9 s  |

Compare views and the page writes compile nothing, because the captured
generations serve the CSS. A base root reused a head record only 10 times,
because the key of a PostCSS record holds the source root of its side.

Each later phase reads all 632 roots of a side in the same order as the phase
before it, so two uses of one root are about 600 other roots apart. A store
holds about 88 records at the mean charge of 762 KB. A simulation of the
requests of one side gives 2,508 misses with LRU and 2,293 with a clairvoyant
rule at 72 records, and 632 only when every root fits. It counts the parallel
duplicates as hits, so real misses are higher: 3,205 of 3,241 head requests.

## Causes

1. The captures read each generated stylesheet through
   `Session::resource`. The 256 MiB render cache, shared with documents, no
   longer holds the CSS that graph preparation put there: 22 of 1,371 head
   reads hit it. The store removed the record, so the bundler compiles.
   - A closure walk reads a generated stylesheet only when the reference
     index of its generation has no edges for it. 632 head walk reads were
     the first read of a stylesheet in the capture generation. 739 more read
     a stylesheet within 200 ms of the first read, on another worker: the
     capture window validates adjacent views of one entry at once, and each
     worker misses the index before the first compilation ends. The base
     side had 632 and 742.
   - The capture style step then reads every generated stylesheet once more:
     628 head and 624 base compilations.
2. Graph preparation compiles each root again after `catalogue.validate`.
   The class maps fill the store with 632 records of about 760 KB, and the
   store removes every record when one does not fit. Removing the second
   compilation needs records that all fit in 64 MiB, or a hand-off of the
   class-map bundles inside the attempt with its own memory design. Decision
   3 asks about it.

## Not in this change

- Graph preparation compiles each root a second time, 1,261 compilations and
  18.7 s summed on #709. Removing it needs compact records or a hand-off
  inside the attempt, and each needs its own memory design. Decision 3 asks
  whether it goes into this branch.
- The class maps of `catalogue.validate`, the render workers, and the
  comparison permits belong to the serial-work branch
  `calummoore/conductive-serial-work-in-base-prepare-m8mn`. This plan
  changes none of its files.
- The render store and the render cache belong to another workspace. This
  plan adds no disk tier and does not change the render cache. The capture
  style step no longer reads the stylesheets through the render cache, so
  the cache receives about 628 fewer CSS inserts per side.
- The capture's packed views belong to the capture work of
  `calummoore/conductive-captures-keep-more-views-in-fojz`. It changes
  `crates/mokly-compare/src/comparison_capture.rs`,
  `crates/mokly-graph/src/collection_input.rs`,
  `crates/mokly-graph/src/document_codec.rs`, and the capture wrappers that
  read the usage of kept views. This plan owns
  `crates/mokly-compare/src/capture_styles.rs` and the new `RenderGeneration`
  method, keeps its edits in shared capture wrappers such as
  `capture_generation.rs` small, and names every shared file in its pull
  request. The branch that merges second merges `main` and resolves.
- A larger stylesheet store bound was measured and rejected: 1 GiB removed
  90% of the compilations, but the core used about 290 MB more, the sidecar
  pool admitted fewer sidecars, and compare views became slower.

## Decisions

On 2026-12-03 the performance orchestrator, for Cal, decided all three items:
H, B, and A.

The options check of 2026-12-03, a fresh read-only Claude Opus agent at the
`max` effort, ran over these items before the E2B pair. It added options H,
I, J, and K to item 1, option D to item 2, and options D and E to item 3. It
changed the recommendation of item 1 from F to H, and it rewrote the root
questions of items 1 and 3. Its report is in
`.context/stylesheet-compilations/options-check.md`.

### 1. The captures compile every stylesheet again

- **Severity:** Medium. **Effort:** Medium.
- **Source:** Design.
- **Category:** Performance.
- **Location:** `crates/mokly-graph/src/evaluation.rs:22`, `crates/mokly-graph/src/closure_target.rs:23`, `crates/mokly-compare/src/capture_styles.rs:92`.
- **Terms:**
  - **Stylesheet store:** the byte-bounded record cache of `crates/mokly-render/src/stylesheet_store.rs`. It keeps at most 64 MiB of records and removes every record when a new one does not fit.
  - **Reference index:** the per-generation cache of parsed resource edges in `crates/mokly-graph/src/reference_index.rs`. A closure walk reads a generated stylesheet only when the index has no edges for it.
  - **Capture style step:** `crates/mokly-compare/src/capture_styles.rs`. It reads every generated stylesheet of a side once and keeps its compressed CSS and its digest in the capture bound.
  - **Kept stylesheet text:** the compressed CSS of each generated stylesheet, with its digest, which graph preparation would keep in its generation.
- **Background:** Graph preparation bundles every stylesheet root, puts its CSS into the 256 MiB render cache, and plans one generated route for it. Each capture walks the closure of every view and then runs the style step. Both read a generated stylesheet through `Session::resource`, which reads the render cache and then calls the stylesheet bundler. On #709 the render cache has dropped almost every stylesheet by then, and the stylesheet store has removed its record. The comparison result keeps both generations and both captures until the page writes end, where the lowest `MemAvailable` of a build occurs.
- **Problem:** The two captures make 3,868 stylesheet compilations, 84.2 s summed, on CPU-bound phases. They come from 3,997 reads: 1,264 first reads of a stylesheet in its capture, 1,481 reads of the same stylesheet by parallel workers within 200 ms, and 1,252 reads of the style step.
- **Impact if no action:** Each Conductive build keeps about 3,800 compilations of capture work, about 41 s of a 415 s build on E2B.
- **Root question:** How does each side of `build` and `publish` compile each stylesheet root about once, with no more memory than `main`?
- **Options:**
  - **B.** An eviction rule that removes fewer records: keep the records that fit and reject the new record. The serial-work branch measured 14% fewer compilations on #709. A simulation of this branch's requests gives at most about 9% fewer misses for any rule at 64 MiB, and it counts the parallel duplicates as hits, so real misses fall less. Expected gain about 10 s on #709: about 900 fewer compilations at the 10.7 ms of E2B build time that the prototype of F saved for each removed compilation. Memory: the stores stay full in place of a fill that drops to zero at each wipe, up to about 40 MB more at the low point. Effort: Small.
  - **C.** A read order with better reuse: start each sweep over the roots with the roots that the last sweep left in the store, for example graph preparation and the style step in reverse order. The capture walks keep route order, so two sweep boundaries per side can gain: about 350 to 700 hits, about 4 to 8 s on E2B. The order of reads, records, and the first failure must stay as on `main`, so the reversal needs its own ordering code. Memory unchanged. Effort: Medium.
  - **D.** The follow-up item's option D: seed the reference index with the edges and the content identity of each generated stylesheet during graph preparation. The closure walks then read no generated stylesheet: 2,616 compilations and 65.0 s summed go, about 28 s on E2B, and the walks no longer put CSS into the render cache. The style step keeps its 1,252 compilations. An edge error, such as an `image-set()` string URL, must still fail at the walk that reads the stylesheet. Memory: equal after the walks, because `main` holds the same 4,050 edges then. Effort: Medium.
  - **E.** Single flight per key in the bundler: a second request for a key that compiles now waits for that compilation and takes its record. It removes about 1,400 parallel duplicates, about 37 s summed and at most about 16 s on E2B, and keeps about 2,400 compilations. Memory unchanged. Waiting workers idle in a CPU-bound phase. Effort: Medium.
  - **F.** Kept stylesheet text: graph preparation keeps the zlib-compressed CSS of each generated stylesheet in its generation. `Session::resource` serves a render cache miss from it before it calls the bundler, and puts the bytes into the render cache as the compilation path does now. It removes all 3,868 capture compilations. A local timed prototype made 0 capture compilations against 3,741 on `main`, with byte-identical output. On E2B `mokly-build-v11`, two interleaved untimed pairs measured 383.1 s against 421.5 s and 363.1 s against 407.6 s: 41.4 s (10.0%) shorter on the mean, every pair shorter, identical output manifests, 23 MiB (0.35%) more peak use on the mean, and a lowest `MemAvailable` at most 46 MiB lower. Memory: about 12 MB per generation at the capture's zlib level. Both generations live until the page writes end, and each capture keeps its own second copy, so the low point carries about 25 MB more. Effort: Medium.
  - **G.** Compact records: share the input files, the CSS module maps, the stamps, and the evidence of one file across the records of a store, charge each shared part once, and keep the CSS compressed. The captures and graph preparation then find their records: 5,129 compilations and about 103 s summed go, about 47 s on E2B. A compact #709 store holds about 37 MB of real bytes, about 70 MB under the doubled charge of `crates/mokly-render/src/stylesheet_weight.rs:62`, so every root fits only with a smaller charge, and the stores then stay full for the life of each side. The stamp and evidence types change, and a stale record gives wrong output. Effort: Large.
  - **H.** Kept text that the capture shares: graph preparation keeps each stylesheet compressed at the capture's fast level, with its digest, as in F. A new `RenderGeneration` method, with a default of none, gives these bytes to the capture style step. The capture keeps the same buffer and charges it as now, and it skips the decompression, the second compression, and the second digest. Gain as F: all 3,868 capture compilations, about 41 s on E2B. Memory: equal to `main` at the low point on #709, because one copy serves both the generation and its capture, and about 12 MB more per side from graph preparation to its capture. The style step no longer puts 628 stylesheets per side into the render cache, so the render cache holds a little less CSS than on `main`. Effort: Medium.
  - **I.** A capture copy filled before the walks: the capture reads and compresses each stylesheet before its closure walks, and the generation serves the walks from that map. Nothing renders between graph preparation and the head capture, so these reads should hit the render cache, but nobody measured it. Gain up to about 41 s on E2B. Memory: no new owner and no rule from item 2, and about 12 MB more per side during its walks. The gain depends on the render cache, which another workspace owns. The capture must charge the styles after the walks and report a style error after the walk failures, as on `main`. Effort: Medium.
  - **J.** A capture without its own copy: with F, the capture keeps only each stylesheet's digest and reads the CSS from the generation's kept text. About 12 MB of each capture bound go to views, about 47 more kept views per side, below 1 s more gain. Memory as F. It rewrites the sentence of `docs/protocol/mokly-comparison-capture.md` that keeps the stylesheets of a side in its bound, and a stylesheet past the bound of item 2 still needs a captured copy, so the capture keeps two paths. Effort: Medium.
  - **K.** F or H, without the render cache insert of a kept-text read. Up to about 54 MB of render cache room per side then stays with documents. Gain unmeasured. Memory equal. It changes what the render cache holds, which another workspace tunes. Effort: Medium, because only its own measured pair can show a gain.
- **Left out:**
  - **A.** Change nothing. It fails the goal.
  - A larger store bound. It was measured at 1 GiB: about 290 MB more memory, fewer sidecars, and a slower comparison.
  - A disk tier for stylesheet records, or a compact stylesheet tier in the render cache. The brief forbids a disk cache in this workspace and gives the render store and the render cache to another workspace.
  - Faster compilations. The number of compilations stays the same.
  - Base reuse of head compilations. Each PostCSS key holds the source root of its side on purpose, and F and H remove the base capture compilations without a key change.
- **Wider fix:** H. It serves each generation's own output, whatever the record size or the store rule, and only the stylesheets past the bound of item 2 compile again. G is not a wider fix, because it must know that every compact record fits in 64 MiB.
- **Previous examples:** The compact tier of evicted documents in the render cache, `docs/protocol/mokly-runtime.md`. The shared PostCSS context evidence, `docs/protocol/mokly-imported-styles-postcss.md`.
- **Related:** Item 2 waits for this answer: its bound applies to F, H, and J. Item 3, option B is option G of this item.
- **Recommendation:** H, in place of F, which the first draft recommended. It removes the same 3,868 compilations as the measured prototype of F, and its one shared copy keeps the low point at the memory of `main`, where F adds about 25 MB. D could follow as a small addition, about 2 s.
- **Action:** ask the user, because the orchestrator asked to approve the planned change before product code.
- **Decision:** H, on 2026-12-03, by the performance orchestrator, for Cal. Reason given: it has the measured gain of F, and its one shared copy keeps the low point at the memory of `main`.

### 2. The kept stylesheet text needs a memory rule

- **Severity:** Medium. **Effort:** Small.
- **Source:** Design.
- **Category:** Docs or spec.
- **Location:** `docs/protocol/mokly-imported-styles.md:101`.
- **Background:** The protocol docs state the bound of each memory owner of a build: the render cache and each capture in `docs/protocol/mokly-runtime.md`, and the stylesheet stores in `docs/protocol/mokly-imported-styles-postcss.md`. The "Bundling" section of `docs/protocol/mokly-imported-styles.md` says when a root's stylesheet builds again. The runtime page is at its 250-line cap. Options F, H, and J of item 1 add text that each generation keeps until it ends. With H, a capture shares that text, so the bound limits only text that no capture shares: the Serve head, and a catalogue whose compressed CSS passes a capture bound.
- **Problem:** No requirement says how much memory a generation may keep for its stylesheet text.
- **Impact if no action:** A catalogue with many large stylesheets keeps a copy that grows without a bound.
- **Root question:** How much memory may a generation keep for its stylesheet text, and what happens beyond that?
- **Options:**
  - **A.** No bound. The "Bundling" section states that each generation keeps its stylesheet text compressed until it ends. On #709 that is about 12 MB per generation. Effort: Small.
  - **B.** A bound of 64 MiB of compressed text per generation, as for each stylesheet store. A stylesheet beyond the bound compiles again on a render cache miss, as on `main`. On #709 the bound holds every stylesheet about five times over. Effort: Small.
  - **C.** The kept text shares the 64 MiB bound of the stylesheet store of its side. The store then keeps fewer records, about 78 in place of 88 on #709, and the text and the records evict each other under one rule. Effort: Medium.
  - **D.** One 64 MiB bound for the kept text of all live generations. The worst case is 64 MiB in total. The head is prepared first and can fill the bound, so the base compiles again; the capture page rejected a shared bound between the sides for this reason. Effort: Medium.
- **Left out:** A bound inside the render cache, because another workspace owns it. A bound inside the capture bound, because a generation keeps its text before its capture exists, and the Serve head has no capture.
- **Wider fix:** None. The bound protects only this copy.
- **Previous examples:** The 64 MiB stylesheet store bound and the 256 MiB capture bound.
- **Related:** Waits for item 1: the bound applies only to F, H, and J.
- **Recommendation:** B. With H it costs nothing at the low point on #709, and it still bounds the Serve head and very large catalogues.
- **Action:** ask the user, because the bound is a new requirement at the memory boundary.
- **Decision:** B, on 2026-12-03, by the performance orchestrator, for Cal: 64 MiB of compressed text per generation, and a text past the bound compiles again as on `main`. Reason given: the protocol docs bound every memory owner of a build, so the new owner gets a bound in the same form as the store's, and it changes no output.

### 3. Graph preparation compiles each root a second time

- **Severity:** Low. **Effort:** Small.
- **Source:** Design.
- **Category:** Performance.
- **Location:** `crates/mokly-graph/src/graph.rs:126`, `crates/mokly-render/src/stylesheet_commit.rs:20`, `crates/mokly-render/src/stylesheet_store.rs:191`.
- **Background:** `catalogue.validate` compiles every root for its class maps, and graph preparation then compiles every root again, because the store kept only the last records. On #709 that is 1,261 compilations, 18.7 s summed, on the render workers. Graph preparation reuses the class-map attempt, and both class-map paths commit their records through `CachedStylesheets::commit`. The serial-work branch moves the base class maps onto the render workers too.
- **Problem:** Each root compiles twice per side even with option H of item 1.
- **Impact if no action:** Each Conductive build keeps 1,261 compilations of graph preparation work, about 6 s on E2B.
- **Root question:** How does graph preparation reuse the class-map compilation of each root, with no more memory than `main`?
- **Options:**
  - **A.** Not in this branch. Record the measurements, option G of item 1, and options D and E below in the follow-up item `plans/follow-ups/stylesheet-cache-thrash.md` after the serial-work branch merges. Effort: Small.
  - **B.** The compact records of item 1, option G, in this branch. Effort: Large.
  - **C.** A hand-off of the class-map bundles to graph preparation through the class-map code. Like D, it needs no file of the serial-work branch, and it holds the same memory as D. Effort: Medium.
  - **D.** A hand-off inside the attempt: `CachedStylesheets::commit` keeps each class-map bundle, and the first `bundle` call of graph preparation in the same attempt takes it. Gain: 1,261 compilations, about 6 s on E2B. Memory: full bundles hold about 140 MB or more per side from the class-map pass to the end of graph preparation. A compact form with compressed CSS and input digests holds about 30 MB per side, but it needs a change of the bundle type. Effort: Medium for full bundles, Large for the compact form.
  - **E.** Keep-first eviction, item 1's option B, for graph preparation alone: graph preparation then finds the first class-map records, about 88 per side, about 176 compilations and 1 s. Memory: the stores stay at their bound, up to about 40 MB more at the low point. Effort: Small.
- **Left out:** A larger store bound, because it fails the memory goal. Class maps of the CSS Module files only, because they change which reads validation makes and when a broken stylesheet fails. Base reuse of head compilations, because each PostCSS key holds the source root of its side on purpose.
- **Wider fix:** D. A hand-off removes the second compilation whatever the record size, where B works only while every compact record fits in 64 MiB.
- **Previous examples:** None found.
- **Related:** Option B is option G of item 1.
- **Recommendation:** A. A hand-off needs a memory design first, because full bundles hold about 140 MB or more per side, and the capture compilations of item 1 are three quarters of the repeated work.
- **Action:** ask the user, because the brief sets the goal of one compilation per side, and this plan reaches two.
- **Decision:** A, on 2026-12-03, by the performance orchestrator, for Cal: record the second compilation in `plans/follow-ups/stylesheet-cache-thrash.md` after the serial-work branch merges.

## Design calls

These calls apply the decided options: H of item 1 and B of item 2.

- 2026-12-03, my call: the kept text uses `Compression::fast()`, the level
  of the document codec and of the capture style step, and its digest is the
  SHA-256 digest that the capture keeps now. Graph preparation compresses and
  digests the text of each root on one thread, about 0.3 s per side on #709,
  and the capture then skips the same work.
- 2026-12-03, my call: a read of the kept text through `Session::resource`
  puts the bytes into the render cache, as a compilation does now, so the
  closure walks give the render cache the same inserts as on `main`.
- 2026-12-03, my call: a text that does not fit the rest of the bound stays
  out, and a later smaller text that fits stays in, in root order, as the
  capture does with views.

## Milestone 1: Documentation

Depends on: none

- [x] Write the rule of the kept stylesheet text in the "Bundling" section
      of `docs/protocol/mokly-imported-styles.md`, as decision 2 chooses.
- [x] Check the "Used contexts" sentence of
      `docs/protocol/mokly-sidecar-postcss.md` against the new read order,
      and keep that page within its 250-line cap.
- [x] Update the graph, render, and compare READMEs where they say that
      evicted stylesheet text compiles again or that the capture compresses
      the CSS.

## Milestone 2: Kept stylesheet text

Depends on: 1

- [x] Write the red tests first:
  - [x] A prepared generation serves a stylesheet that the render cache
        dropped from its kept text, without a second bundler call.
  - [x] The kept text keeps a stylesheet while it fits the bound and leaves
        out a stylesheet past it.
  - [x] The capture style step keeps the buffer that the generation gives,
        without a resource read of that route.
- [x] Keep the compressed text and the digest of each generated stylesheet
      in the generation during graph preparation. Serve it in
      `Session::resource` after the render cache and before the bundler.
- [x] Give the kept text to the capture through a new `RenderGeneration`
      method with a default of none. Forward it in each wrapper that the
      capture reads through, and keep the shared buffer in the capture.
- [x] Run `cargo nextest run -p mokly-graph -p mokly-render -p mokly-compare`.

## Milestone 3: Proof

Depends on: 2

Evidence: `.context/stylesheet-compilations/proof.md`.

- [x] Byte comparison against `main` of the full Conductive #709 output, its
      stdout, and its warnings, and of the `examples/basic` output. Save the
      results under `.context/stylesheet-compilations/`.
- [x] Count the `css.bundle` spans of a timed #709 build by phase and
      reason, and compare the unit CPU, the peak memory, and the lowest
      `MemAvailable` of local pairs against `main`.

## Milestone 4: Verification, commit, review, and pull request

Depends on: every other milestone

- [ ] After the serial-work branch merges, merge `main` and record decision
      3 in `plans/follow-ups/stylesheet-cache-thrash.md`: the second
      compilation, its measurements, and options B, D, and E of item 3.
- [x] After the packed-capture branch merges, merge `main` again. Add to
      `plans/follow-ups/compact-payload-doubled-blocks.md` each fact of
      review finding 6 that the item lacks, and name the source: the
      doubling of the capped writer, the shrink rule of mimalloc, and the
      exact-size copies of the kept stylesheets.

- [ ] Run the targeted tests, `cargo xtask check --suite repository`, and
      `cargo xtask check`.
- [ ] Commit with Conventional Commits and push the branch. Send the SHA to
      the orchestrator.
- [ ] Review the complete local diff against `origin/main` with the
      `implementation-review` skill after the push. Report the findings,
      then apply the fix rule: fix the `fix now` findings, record
      follow-up items under `plans/follow-ups/` for the rest, re-review
      once, and report.
- [ ] Delete this plan when the `plans` skill says, under "Deleting the
      plan".
- [ ] Open the pull request. Its description gives the decisions and the
      design calls of this plan with their dates, a permalink to this plan,
      and the follow-up items that the change adds.
