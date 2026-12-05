# Build And Publish Send Each View Through All Stages In One Pass

Status: Active. On branch `calummoore/screen-capture-optimization-dtjg`, no pull request yet. The pull request that completes the work deletes this plan, as the `plans` skill says. The performance orchestrator of workspace 4 manages the work since 2026-12-03. On 2026-12-04 Cal chose F for Decision 5, C for Decision 2, and D for Decision 3. The work of Decisions 2 and 3 moved to `plans/follow-ups/view-pass-progress-and-timings.md`, after the merge. On 2026-12-05 Cal chose C for Decision 4, C and D for the orchestrator's item 33, C for its item 29, and A for its item 34. The work of Decision 4 and of item 34 waits for later branches after the merge, in `plans/follow-ups/head-only-builds-view-pass.md` and `plans/follow-ups/serve-head-reads-base-renders.md`. Milestone 6d measures the answer to item 33.

`mokly build` and `mokly publish` run stage by stage. With Changes, the build
renders every head view into a head capture. Then it prepares the base,
renders every base view into a base capture, compares the two captures, and
writes the output. Each capture holds at most 256 MiB. A view that does not fit
renders again when a later stage reads it. An equal-key base view renders
again, because its head render left the render cache long before the base
reads it. A head-only build also renders into the head capture before it
writes. On Conductive pull request #709, with the packed captures of #681, each
capture keeps 6,651 of 6,868 views, and the build renders 14,371 times. A timed
build on a slow E2B host took 337.5 s, with about 61 s of CPU that sits idle
between the stages.

This change gives `build` and `publish` with Changes one pass over the views.
The build prepares the head, then the base. Then each view goes through its
head render, its base render, its comparison, and its writes in a sliding
window. The work that needs every view runs after the pass. An equal-key base
view takes the head render and does not render again. No stage holds a whole
side. Decision 4 asks whether head-only builds use the same pass. The change
does not touch Serve, which keeps its flow and its kept base. It adds no
render store use of its own, no cross-build cache, and no larger template.

Contract owners:

- [Base and head capture](../docs/protocol/mokly-comparison-capture.md) and
  [comparison serving](../docs/protocol/mokly-comparison-serving.md).
- [Static export](../docs/protocol/mokly-export.md),
  [build warnings](../docs/protocol/mokly-build-warnings.md), and
  [publication](../docs/protocol/mokly-publication.md).
- [Runtime](../docs/protocol/mokly-runtime.md),
  [on-demand rendering](../docs/protocol/mokly-on-demand.md),
  [catalogue Changes](../docs/protocol/mokly-catalogue-changes.md), and
  [shell delivery](../docs/protocol/mokly-shell-delivery.md).
- [Base preparation](../docs/protocol/mokly-base-preparation.md) and
  [eager base preparation](../docs/protocol/mokly-eager-base-preparation.md).
- [Sidecar source root scheduling](../docs/protocol/mokly-sidecar-root-scheduling.md).
- [Terminal progress](../docs/protocol/mokly-terminal-progress.md),
  [terminal steps](../docs/protocol/mokly-terminal-steps.md),
  [terminal output](../docs/protocol/mokly-terminal-output.md), and
  [terminal cache line](../docs/protocol/mokly-terminal-cache.md).
- [Timings](../docs/protocol/mokly-timings.md) and
  [review timing records](../docs/protocol/mokly-review-timings.md).
- The [Rust core architecture](../docs/architecture/rust-core.md).
- The READMEs of [`mokly-cli`](../crates/mokly-cli/README.md),
  [`mokly-compare`](../crates/mokly-compare/README.md),
  [`mokly-graph`](../crates/mokly-graph/README.md),
  [`mokly-static`](../crates/mokly-static/README.md),
  [`mokly-sidecar`](../crates/mokly-sidecar/README.md), and the
  [cloud mockups](../docs/mockups/README.md).

Replaced ways:

- The stage order of `build` and `publish` → the per-view pass. Moved in
  Milestones 5 and 6. Consumers:
  - `crates/mokly-cli/src/build_prepare.rs`, `build_changes.rs`,
    `static_build.rs`, and `render_counts.rs`.
  - The build path of `crates/mokly-compare/src/base_classification.rs` and
    `comparison.rs`.
  - `crates/mokly-static/src/assembly.rs`, `assembly_views.rs`,
    `comparison_output.rs`, and `comparison_files.rs`.
  - The base reads of `crates/mokly-compare/src/projection_inputs.rs` and
    `projection_removed.rs`.
  - The tests and the docs that the research under
    `.context/per-view-build-pass/` lists.
- The head capture → the pass window. Deleted in Milestone 6 when Decision 4
  chooses B. Under its option A, the head capture stays for head-only builds.
  Consumers:
  - `capture_head` of `ChangesService`, `PhasedChanges`, `Comparison`, and
    `CountedComparison`.
  - `CaptureSide::Head` and `DEFAULT_HEAD_CAPTURE_BYTES`.
  - The tests that refer to them.
- The base capture and the early base renders of `build` and `publish` → the
  pass. The base capture code stays for Serve. Deleted from the build path in
  Milestone 6, with each build-only part that no consumer then uses, such as
  the worker preparation of uncaptured views.
- The root bound of workspace 499 around the comparison of `build` and
  `publish` → the root limits of the pass. Consumers: `RootBoundComparison`,
  `render_counts::comparison`, and their tests. Moved in Milestone 4, and
  deleted in Milestone 6 when no consumer remains.

## Coordination

Open branches of the performance orchestrator change the same code.

- Workspace 504, `calummoore/conductive-stylesheet-compilations-once-3nk2`,
  merges first. It adds the kept stylesheet text of each generation in
  `mokly-graph` (`stylesheet_text.rs`, `RenderGeneration::kept_stylesheet`,
  `Session::resource`) and changes `crates/mokly-compare/src/capture_styles.rs`.
- Workspace 499, `calummoore/conductive-serial-work-in-base-prepare-m8mn`,
  merges after 504 and workspace 506. It adds the root bound of the sidecar
  pool (`pool_root_bound.rs`, `request_call`), `RootBoundComparison` and
  `render_counts::comparison` in `mokly-cli`, and the base class maps on the
  render workers. It deletes `comparison_read_limit.rs` and the read limit of
  `comparison_preparation.rs`, `comparison_resources.rs`,
  `comparison_views.rs`, and `rendered_moves.rs`. It changes neither
  `base_classification.rs` nor `changes_base.rs`.
- The notes in `.context/per-view-build-pass/research-5-branches-499-504.md`
  say how the seams of Milestones 3 and 4 fit these branches.
- Workspace 449, `calummoore/remote-cache-feature-jkjb`, adds the render
  store to `build` and `publish` in its stage 1. It reads the store after a
  render cache miss and offers each rendered document to the store writer,
  through the captures. It changes `session_render.rs`,
  `session_persistence.rs`, and `collection_jobs.rs` of `mokly-graph`,
  `comparison_capture.rs`, `static_setup.rs`, and `one_shot/phases.rs`. The
  pass keeps those reads and offers for each view. The branch that lands
  second moves them.
- Milestones 3 to 6 start after workspaces 504 and 499 are on `main`.
  Milestones 1 and 2 can start before. The orchestrator sets the merge order.

## Decisions

### 1. Running each screen through all stages

- **Severity:** Medium. **Effort:** Large.
- **Source:** Design. Cal's question of 2026-12-03 in workspace 507. The performance orchestrator recorded it first as its item 26.
- **Category:** Performance.
- **Location:** `crates/mokly-cli/src/build_prepare.rs:57-90`, `crates/mokly-compare/src/base_classification.rs:72-149`, `crates/mokly-compare/src/comparison.rs:119-234`, `docs/protocol/mokly-comparison-capture.md:11-15`, and `docs/protocol/mokly-export.md:128-129`.
- **Terms:**
  - **Capture:** the in-memory store of one side's rendered views, at most 256 MiB. A view that does not fit renders again when a later stage reads it.
  - **Render cache:** the 256 MiB in-memory cache of rendered views, keyed by a hash of each view's inputs. Both sides share it.
  - **Equal-key view:** a view with the same input hash on both sides. The base takes the head's render from the render cache while the cache still holds it.
  - **Base preparation:** the work before the first base render: Git extraction, the dependency choice and install, discovery, and the base JavaScript bundle.
- **Background:**
  - The protocol rejected this flow because "a reorder changes the build's stage order". Workspace 497 left out "reading each base view directly after its head view".
  - The base dependency choice uses the dependency folders of the head preparation, which ends before the first head render.
  - On #709, 4,140 of 6,868 views have equal keys, and all of them give the same bytes on both sides.
  - The orchestrator's stage split of `main` at `406de1f5f`, timed on a slow host: head check 20.7 s, head capture 113.2 s, base preparation 36.3 s, base capture 110.7 s, comparison 31.5 s, page writes 24.7 s. About 61 s of CPU sits idle across the stages.
  - Shared assumptions:
    - The output stays byte-identical.
    - Each sidecar serves one side.
    - The template stays at 4 vCPU and 8 GiB, by Cal's decision of 2026-12-02.
    - Serve keeps its flow.
  - The options check found one more shared assumption: `build` and `publish` use no render store. Its reason is gone. Cal chose the render store for `build` and `publish` on 2026-12-01, and on 2026-12-02 chose that they keep each entry that they write until they end. Stage 1 of workspace 449 builds it. Option H drops the assumption.
- **Problem:** Each stage waits until the previous stage has finished every view. So each side keeps its views until a later stage reads them, or renders them again.
- **Impact if no action:** About 4,775 renders of #709, a third of the total, stay in each build, unless item 25 B of the orchestrator removes the equal-key part. Each view that Conductive adds beyond the capture bound renders again.
- **Root question:** How should a pull request build hold each view in memory only briefly, and still render each view at most once? The options check gave a better question, after the decision: how should a pull request build give its shortest wall time on the fixed template, with no repeated render and memory that does not grow with the catalogue?
- **Options:**
  - **A.** Keep today's order. Let item 25 B of the orchestrator remove the equal-key base renders. Effort: Small.
  - **B.** Start the base preparation during the head capture. Workspace 499 measured about 4 to 5 s. Effort: Large.
  - **C.** Capture the head, then compare and write each view when its base render ends, with no base capture. Guess: 10 to 20 s. Effort: Large.
  - **D.** One pass per view: prepare the head, then the base, then send each view through head render, base render, comparison, and page write in a sliding window. Guess: 70 to 85 s faster on a slow host, timed, and about 0.4 GB less memory. Effort: Large.
  - **E.** Keep today's order, and write views that do not fit a capture to a private disk store. About 4 s on #709. Effort: Large.
  - **F.** Capture the base first, then one head pass renders, compares, and writes each view. Guess: 10 to 20 s. Effort: Large.
  - **G.** Added by the options check after the decision. Keep one side's capture. Stream the other side through all stages, and give it each equal-key composition from that capture. Sidecars serve one root at a time. Cost: a 256 MiB capture of a whole side stays, its views render again past about 6,650 Conductive views, and one wait between the sides stays. Effort: Large.
  - **H.** Added by the options check after the decision. Keep today's order, and use the render store of workspace 449's stage 1 with the side identity fix of `plans/follow-ups/side-specific-render-store-identity.md`. A dropped view and an equal-key base view then come from the store. Cost: each skipped render becomes a disk read and a decode, an offer that the store writer drops still renders, and the idle CPU between the stages and the capture memory stay. Effort: Medium for this plan, because stage 1 is its own branch.
- **Left out:**
  - Batches of views through all stages: they need every rule change of D and add a pause at each stage end.
  - Per-view renders before the base is prepared: no base render can start before base preparation ends. Head renders can start earlier, but that is the overlap of B, and a longer head lead holds a whole side.
  - A larger capture or template: Cal fixed the template on 2026-12-02, and memory would grow with the catalogue.
  - The same flow in Serve: Serve reuses a kept base across edits, and a per-view flow keeps no base.
- **Wider fix:** D. No stage waits for a whole side, so no view drops out of memory and renders again, at any catalogue size.
- **Previous examples:**
  - The rejected "reordered build" in `docs/protocol/mokly-comparison-capture.md:11-15`.
  - The left-out approach of `plans/follow-ups/equal-key-base-views-render.md`.
  - Option C of the deleted item `head-capture-overflow-renders-twice.md`, as it stood at commit `f9f482654` of 2026-12-03: assembly writes each head view to the private stage during the capture, at its turn in route order.
  - Commit `a9dd1e815` (#220), which added the bounded head capture.
- **Recommendation:** D. It keeps no whole side in memory or on disk, and it removes the equal-key base renders under the sharing rule in force. The options check kept D: G keeps a whole-side capture, and H keeps the idle CPU between the stages. H comes anyway with stage 1 of workspace 449, so D's gain over that `main` can be smaller than its guess.
- **Decision:** D, by Cal, on 2026-12-03: "D - make sure to test with E2B on the conductive repo." So Milestone 7 and the last milestone test the change with E2B builds of Conductive. The decision covers the costs that option D named: the change of the stage-order decision, the rule that all renders and Changes end before the first write, the rule that `build` prepares no base early, the progress phases that merge into one pass, both sides' sidecars at once with a split that follows the work, the deletion of comparison files after a base failure part way, a head error that shows after base work starts, and two flows for `build` and Serve.

### 2. Progress lines of the pass

- **Severity:** Medium. **Effort:** Medium.
- **Source:** Design.
- **Category:** UX wording.
- **Location:** `crates/mokly-cli/src/phase_format.rs:10-50`, `crates/mokly-cli/src/one_shot/phases.rs:19-113`, `crates/mokly-cli/src/render_counts.rs:13-98`, `docs/protocol/mokly-terminal-progress.md:17-75`, `docs/protocol/mokly-terminal-steps.md:16-22`, `docs/mockups/src/fixtures/build-publish-output.ts:55-110`, and `infra/scripts/catalogue_recording_streams.py:20-62`.
- **Terms:**
  - **Phase:** one line group of the terminal progress, such as `Rendering catalogue`, with a start line, count lines, and one end line.
  - **Step:** the words after the phase label, such as `Comparing with origin/main · reading base catalogue`.
- **Background:**
  - Today a Changes build prints `Rendering catalogue` with a count of head documents. Then it prints `Comparing with origin/main` with the steps `reading base catalogue`, `extracting base sources`, `installing base dependencies`, `rendering base catalogue` with a count of base documents, and `finding changes`. The Changes line, such as `Changes ready · 1 change · 1 moved · 2 ignored-only (1m 03s)`, ends that phase. Then `Writing static output` runs.
  - In the pass, the base preparation runs before any view renders. Both sides render together, and the writes happen during the pass.
  - The cloud build log mockup copies these lines. The parser of the catalogue recordings matches the phase labels, the step words, and both count forms.
  - Head-only builds keep `Rendering catalogue` with a count, and `Writing static output`.
  - Serve shares the comparison steps and keeps its flow. So a new or moved step applies only to `build` and `publish`.
  - Every option follows three rules:
    - The count totals the head and base documents of the pass. A document that takes the render of the other side counts when its read ends.
    - In a Changes build, the cache line waits until the head preparation ends. A cache that opens later writes the line at once. This replaces the rule that the line waits while the head renders, because the base caches now open before the head renders.
    - After a base failure, the line `Changes unavailable · reason (time)` replaces the Changes line, and the head-only pass follows.
- **Problem:** The old phases no longer match the work. `Rendering catalogue` would end only after the base work, and a base count has no pass of its own.
- **Impact if no action:** The interim lines of Milestone 6 stay. `Rendering catalogue` then ends after the head preparation, and the step `rendering base catalogue` covers the renders of both sides. So the phases and their times name the wrong work.
- **Root question:** Which phases, steps, counts, and end lines does a Changes build print, so that users see what runs, how far it is, and where the time went?
- **Options:**
  - **A.** Keep the phase labels and the end lines. `Rendering catalogue` covers the head preparation, the base preparation, and the pass. Its lines show the base steps and one count of the documents of both sides. `Comparing with origin/main` covers only `finding changes` and ends with the Changes line. After a base failure, `Changes unavailable` follows `Rendering catalogue (…)`. Cost: the base steps appear under `Rendering catalogue`, and the Changes line's time measures only the last seconds. Effort: Medium.
  - **B.** One `Comparing with origin/main` phase covers everything after the configuration. Its steps are `reading catalogue`, `reading base catalogue`, `extracting base sources`, `installing base dependencies`, `rendering both catalogues` with one count of the documents of both sides, and `finding changes`. The Changes line ends it, and its time covers the whole comparison. After a base failure, `Changes unavailable` ends the phase, and a second phase, `Rendering catalogue`, runs the head-only pass. Cost: Changes builds no longer print `Rendering catalogue (…)`, a head preparation failure shows under `Comparing with origin/main`, and the mockup and the parser change more. Effort: Medium.
  - **C.** Four phases: `Preparing catalogues` with the base steps, `Rendering catalogue` with one count of both sides, `Comparing with origin/main · finding changes` with the Changes line, and `Writing static output`. After a base failure in the preparation, `Changes unavailable` ends `Preparing catalogues`. After a base failure in the pass, it follows `Rendering catalogue (…)`. Cost: a new phase label, and the Changes line's time measures only the last seconds. Effort: Medium.
- **Left out:**
  - A count for each side on two lines at once: the progress shows one phase line at a time.
  - One line with a count for each side: the window keeps both sides within a few views of each other, so a second count adds length and no information.
  - Today's labels and step words, with the head preparation under `Rendering catalogue` and the pass under `rendering base catalogue`: the words would name the wrong work.
- **Wider fix:** None. The choice is about the words of one output, and no class of problem repeats.
- **Previous examples:** the comparison steps of `docs/protocol/mokly-terminal-steps.md`, which added the step words.
- **Related:** Decision 3: option C here and option D there time the same work, the pass. Milestones 1 and 6c wait for this answer.
- **Recommendation:** C. Each end line of C measures the work that it names, and Changes builds keep the `Rendering catalogue` line of head-only builds. The first draft recommended B. The options check found that B times the whole pass under `Comparing with origin/main`, shows head preparation failures under that phase, and needs a second phase after a base failure.
- **Action:** ask the user, because each option changes the progress lines that users see, and no requirement covers lines for the pass.
- **Decision:** C, by Cal, on 2026-12-04: "D2 = C". On the same day the performance orchestrator decided for Cal that this work happens after the merge, in a later branch, because it changes the progress lines, the mockups, and the timing records, not speed. `plans/follow-ups/view-pass-progress-and-timings.md` holds the work.

### 3. Timing records of the pass

- **Severity:** Low. **Effort:** Medium.
- **Source:** Design.
- **Category:** Docs or spec.
- **Location:** `docs/protocol/mokly-review-timings.md:8-25,76-80`, `docs/protocol/mokly-timings.md:59-65,116-119,167-172`, `crates/mokly-cli/src/serve_trace_cache.rs:7-16`, and `tests/static_capture_timing.test.ts:8-170`.
- **Terms:**
  - **Span:** one timed record pair of `--debug-timings`, with a stage name, a parent, and fields.
- **Background:**
  - Today a Changes build emits the head `review.capture-side` under `output.write`, then `changes.classify` with `review.base-tree`, which holds the base capture, and `review.compare-views`. Then `output.stage` runs.
  - The performance checks read these spans to split a build into stages.
  - The pass has no head capture, no base capture, and no separate page writes.
  - `admittedViews` of `review.compare-views` counts views that capture evidence proved equal. The pass has no capture, so the chosen option gives it a new meaning.
  - Every option also states the records of a base failure, the span that holds the closing writes, and the `render.cache` counts record of the pass span.
- **Problem:** The capture spans and the stage split describe work that the pass no longer does.
- **Impact if no action:** The interim records of Milestone 6 stay: no capture spans, and `changes.classify` and `review.compare-views` cover the whole pass. So the performance checks cannot split the pass into its parts.
- **Root question:** How do the timing records of `build` and `publish` split a build's time into its parts, idle time included, when head work, base work, comparisons, and writes overlap?
- **Options:**
  - **A.** One pass span, `output.views`, directly under `output.write`, in every build. It carries the counts of views, of head and base documents, of documents that took the render of the other side, and of rendered documents for each side, and the summed milliseconds of head reads, base reads, comparisons, and writes. `review.base-tree` covers the base preparation and moves under `output.write`. `changes.classify` covers the work after the pass and keeps the `review.compare-views` counts record. `review.capture-side` leaves `build` and `publish`. Effort: Medium.
  - **B.** `changes.classify` stays the parent of all Changes work: `review.base-tree`, a pass span `review.view-pass`, and `review.compare-views`. Head-only builds emit `output.views` for their pass. Cost: two names for one pass. Effort: Medium.
  - **C.** A span for each kind of work of each view inside the pass. Cost: about 55,000 more records on #709, a start and an end for each span. Effort: Medium.
  - **D.** Added by the options check. A, plus fields on `output.views`: the root limits H and B at the start of the pass, each root change, the summed sidecar time of each root, and the time that the window stayed full. Milestone 7 can then see whether one root's sidecars sat idle. Cost: four fields, their rule in `docs/protocol/mokly-review-timings.md`, and one test. Effort: Medium.
- **Left out:** No pass span: the records would then not show the largest part of a build.
- **Wider fix:** None. No class of problem repeats.
- **Previous examples:** the summed milliseconds of Serve's `review.compare-views` record in `docs/protocol/mokly-review-timings.md:49-63`.
- **Related:** Decision 2: option D here and option C there time the same work. Decision 5: option D here records each root change of its options F and G. Milestone 6c waits for this answer.
- **Recommendation:** D. One span name holds the pass of every build, its sums give the stage split that the performance checks use, and its root fields give the evidence that the fixed root split of the design waits for. The first draft recommended A, which has no record of idle sidecars.
- **Action:** ask the user, because each option adds timing records that no requirement covers.
- **Decision:** D, by Cal, on 2026-12-04: "D3 = D". The work happens after the merge, with the work of Decision 2, in `plans/follow-ups/view-pass-progress-and-timings.md`.

### 4. Head-only builds and the pass

- **Severity:** Medium. **Effort:** Medium.
- **Source:** Design. The options check of 2026-12-03 found that a design call of the first draft went beyond Decision 1.
- **Category:** Performance.
- **Location:** `crates/mokly-cli/src/build_prepare.rs:57-76`, `crates/mokly-static/src/assembly_views.rs:44-146`, `docs/protocol/mokly-comparison-capture.md:12-18`, `docs/protocol/mokly-export.md:130-135`, and `plans/follow-ups/head-only-builds-view-pass.md`.
- **Terms:**
  - **Head-only build:** a `build` or `publish` without a comparison: `--no-changes`, or a default-branch build of Mokly Cloud. No configuration setting turns Changes off.
- **Background:**
  - A head-only build also renders every view into the head capture before it writes. A view that does not fit renders again when the page writes read it. On #709 that is 217 views.
  - Decision 1 names the pass for pull request builds. Its text does not name head-only builds.
  - The user item `head-capture-overflow-renders-twice.md`, the overflow item, asked how head-only builds render each head view once. Its option C let head-only builds use the view pass. Since 2026-12-03 it recommended C, as this decision recommends B. Before, it recommended a private disk store. After Cal's answer of 2026-12-05, this branch deleted it and moved its facts into `plans/follow-ups/head-only-builds-view-pass.md`.
  - Mokly Cloud builds a project's default branch without Changes.
  - The protocol pages of Milestone 2 keep today's rules for head-only builds until this answer: the head capture, and a strict check before any write.
- **Problem:** After Decision 1, Changes builds and head-only builds run two flows, unless head-only builds join the pass.
- **Impact if no action:** Head-only builds keep the head capture, its code, and the second renders of the views that it drops. The build code keeps two flows.
- **Root question:** How do head-only builds render and write each view once, with memory that does not grow with the catalogue?
- **Options:**
  - **A.** Keep today's order for head-only builds. The head capture and its code stay, and Milestone 5 drops out. Effort: Small.
  - **B.** Head-only builds use the pass with no base side: they render, validate, and write each view at its turn. The head capture goes. The strict check of these builds also moves to before installation, as for Changes builds. It settles the overflow item with its option C. Effort: Medium.
  - **C.** Keep today's order for head-only builds, and write each view that the head capture cannot keep to a private disk store, as option B of the overflow item says. Cost: a disk store with its own cleanup rule, and the capture code stays. Effort: Large.
- **Left out:** A larger head capture: memory would grow with the catalogue.
- **Wider fix:** B. One flow serves every build, and no view of any build renders twice.
- **Previous examples:** option C of the deleted overflow item `head-capture-overflow-renders-twice.md`, and Decision 1 of this plan.
- **Related:** Milestone 5 and the last TODO of Milestone 2 held this work, which moved to `plans/follow-ups/head-only-builds-view-pass.md`. Milestone 6 keeps the head capture for head-only builds until that work lands. B settled the deleted overflow item `head-capture-overflow-renders-twice.md` with that item's option C, which the item recommended.
- **Recommendation:** B. It reuses the pass of Decision 1, deletes the head capture, and gives the default-branch builds of Mokly Cloud the same gain.
- **Action:** ask the user, because B applies Decision 1 to builds that its text does not name, and it settles an open user item.
- **Decision:** C of the deleted overflow item `head-capture-overflow-renders-twice.md`, the view pass for head-only builds, by Cal, on 2026-12-05: "3 = C". It is B here. The performance orchestrator starts that work in a later branch after the merge of this branch. `plans/follow-ups/head-only-builds-view-pass.md` holds it.

### 5. Sidecars of each root during the pass

- **Severity:** Medium. **Effort:** Medium.
- **Source:** Implementation. The research of the branches of workspaces 499 and 504 found it on 2026-12-03. Its options check widened it from a capacity of one to every capacity.
- **Category:** Performance.
- **Location:** `crates/mokly-sidecar/src/pool_affinity.rs:91-126`, `crates/mokly-sidecar/src/pool_sources.rs:36-58`, `crates/mokly-sidecar/src/pool_root_bound.rs:38` on the branch of workspace 499, and "Sidecar roots" in the design of this plan.
- **Terms:**
  - **Live capacity:** the number of sidecar processes that the pool may run. `--sidecars`, `MOKLY_SIDECARS`, the core count, and free memory set it.
- **Background:**
  - The pass needs one process on each root. The split of the design gives the base at least one process and the head the rest, so at a live capacity of one the head gets none.
  - A process changes its root only by a restart: the pool ends it, starts Node in the other root, and loads the bundle again.
  - Measured on 2026-12-03 in one E2B `mokly-build-v11` sandbox, on Conductive #709 at `fa86dd8b1` with `--base 9d94cdcc`, with a release core of `be5e12e36` and timing records. One root change costs about 2.6 s of one sidecar's time, the time of about 220 renders:
    - Stopping the old process: about 1 ms.
    - Starting the new process up to its hello: median 490 ms, at most 579 ms, over 94 changes.
    - The describe that each new process runs: median 1.71 s, at most 2.1 s.
    - The first render of the new process: median 451 ms, against about 11 ms for later renders.
    - No bundle compile: the core restores the compiled bundle.
  - With `--sidecars 2`, today's build took 449.2 s, timed, with 4 root changes. With `--sidecars 1`, it took 983.6 s, with 90 root changes. 75 of the 89 changed processes rendered one view before the next change, and the comparison stage took 297.5 s instead of 45.8 s. So today's comparison already changes roots for single views at a capacity of one, and those changes cost about 4 minutes.
  - A capacity of one comes from `--sidecars 1`, `MOKLY_SIDECARS=1`, a one-core host, a container with a quota of one CPU, or low free memory. The E2B template runs four.
  - The Milestone 6 pass, which has no root limits yet, made no root change on #709 with four sidecars on E2B on 2026-12-03. The comparison then left the sidecars partly idle for another reason, the second walk of each view's resource graph.
  - At higher capacities the fixed split has the same kind of gap: a run of moved-key views, a split rounded to whole processes, or a capacity that grows during the pass leaves the processes of one root waiting. With the head read first, a run of equal-key views, which only the head renders, leaves the base root idle.
  - The design call of a fixed split rejected a moving split because it needs a time-based hysteresis. A buffer's fill level gives a hysteresis without a timer, and a one-way move at the end of a side needs none.
  - Measured on 2026-12-03 on #709 with the base read first: the two base processes spent about 222 s of sidecar time on 6,868 renders, and the two head processes about 166 s on 2,728 renders. The moved-key views are the heavy screens, about 52 ms for each render against a 12 ms median for base renders. So the split by render counts of the design, three and one, misjudges the work, and two and two fitted better. The orchestrator asked on 2026-12-03 to keep this fact in this decision.
- **Problem:** At a live capacity of one, the pass has no process for one of its two roots. At higher capacities, a fixed split can leave the processes of one root idle.
- **Impact if no action:** A one-process build cannot run the pass, or it changes roots for most views and takes several times longer than today. A larger build can lose part of the gain of the pass to idle processes.
- **Root question:** How does the pass keep each allowed sidecar busy with work of its own root, at any live capacity, when a root change restarts the process?
- **Options:**
  - **A.** Give each root one process, so the pass runs one process above the live capacity. Cost: on a host that admits one process for memory, the second process can exhaust memory, and it breaks the exact size of `--sidecars 1` and `MOKLY_SIDECARS=1`. Effort: Small.
  - **B.** Keep one process. It changes roots when the window holds a read of the other root that waits and nothing of its own root can start. Cost: a root change of about 2.6 s for most views of #709, thousands of changes, because today's comparison already makes 90 changes for single views. Effort: Small.
  - **C.** Let held compositions of the side that reads first spill into a buffer of packed compositions of at most 256 MiB, the bound of today's head capture, when the other side falls behind. At a capacity of one, the one process changes roots when the buffer is full or the first side ends. Equal-key views of the second side take their composition from the buffer. Cost: a bounded buffer and its code. At every capacity the buffer can hold up to 256 MiB beyond the window while the other side falls behind, which takes back part of the memory gain. It does not help a run of equal-key views. Effort: Medium.
  - **D.** Added by the options check. At a capacity of one, keep today's stage order. Cost: two flows for Changes builds, each with its own progress lines and timing records, and the captures keep a consumer. Effort: Small.
  - **E.** Added by the options check. At a capacity of one only, render the base views that need a base render first, on the base root, into a packed buffer with C's bound. Then change roots and run the pass on the head root. Cost: a second order and a buffer that only a one-process build runs, and nothing for runs at a higher capacity. Effort: Medium.
  - **F.** Added by the options check. C, plus one rule at every capacity: the side that has no reads left to start gives its idle processes to the other root. The move goes one way only, so it needs no hysteresis. Cost: up to N − 1 root changes near the end of the pass, and a lower limit so that a move pays off. It does not help a run in the middle of the pass. Effort: Medium.
  - **G.** Added by the options check. C, plus a split that follows demand during the pass. A process moves to the other root when the buffer passes a high or a low mark, or when its side has no reads left. The split also takes in each process that the pool admits during the pass. Cost: each move restarts a process, the marks need the measured cost of a root change, and the design call of a fixed split goes. Effort: Large.
  - **H.** Added by the options check. The held compositions that the window cannot keep go to the private stage on disk. At a capacity of one, the process renders a whole side before it changes roots. Cost: a disk store with its own cleanup and failure rules, which saves only memory and a few root changes against C or E. Effort: Large.
- **Left out:**
  - One process for both roots: each process keeps one working directory for its whole life, under "Source Root Workers" in `docs/protocol/mokly-sidecar-modules.md`.
  - A refusal, or a head-only build, at a capacity of one: it fails the goal.
- **Wider fix:** G. It moves processes to the work in every shape of the gap, and at a capacity of one it is C's rule.
- **Previous examples:** Serve starts no eager base preparation at a configured pool size below three, in `docs/protocol/mokly-eager-base-preparation.md:45-49`.
- **Related:** Decision 3: its option D records each root change. Milestone 4 measures how the views that only one side renders spread over a build, which shows whether G pays off. Milestone 6b waits for this answer.
- **Recommendation:** F. It keeps all of C and gives the idle processes of the side that ends first to the other root, with no timer. On the E2B template it makes at most three root changes, about 8 s of sidecar time. G moves a process only when a run of one side's work outlasts a root change, about 220 renders for each moved process, and the spread measurement of Milestone 4 shows whether #709 has such runs. The first draft recommended C. G best protects the codebase.
- **Action:** ask the user, because the options trade memory risk, speed, and code size, and no option is clearly best.
- **Decision:** F, by Cal, on 2026-12-04: "31 = F". The performance orchestrator brought the question to Cal as its item 31 with the recommendation F. Milestone 6d implements it.

## Design

### Order

A Changes build of `build` or `publish` runs in this order:

1. Configuration, output admission, the base pin, and the input capture, as
   today.
2. Head preparation: discovery, validation, the bundle, the description, the
   class maps, the stylesheets, and the graph.
3. Base preparation: the sources, the extraction, the dependency choice with
   the head evidence, the install, the base validation, and the base graph.
   It starts no early base renders and fills no base capture. A base that the
   current validation rejects makes Changes unavailable, and the build runs the
   head-only pass.
4. Move pairing over the move candidates, and the other work that must end
   before the first view: the paths, the shared resource memo, and the plans.
5. The pass over every view.
6. The views of removed base entries that pairing does not compare, because a
   new entry of another kind uses their path.
7. The closing work: the closing head validation, the post-pass of the
   comparison, the strict check, the remaining writes, the input check, and
   installation.

Under option B of Decision 4, a head-only build runs steps 1, 2, 5, and 7,
with no base side.

### The pass

- A Changes build walks the views in the order of the comparison stream:
  pairing order, then view-key order. A head-only build walks route order.
  The comparison's memo calls and the attribution indexes keep their order.
  Write order does not change bytes, because the digests and the marker sort
  their paths.
- The pass reuses the comparison stream. Each slot of its window reads the
  head view, then the base view. Each read validates its view and keeps the
  facts that the closing validation needs.
- When both sides have the same document key, the base read finds the head
  composition in the render cache, which the slot filled moments before, and
  calls no sidecar. The base still walks its own closure, reads its own
  resources, and keeps its own warnings and link facts. Other reads render on
  their own root. So the published head page always comes from a head
  render, as in a head-only build.
- An ordered consumer runs the comparison of each view, then the writes of
  that view, and then drops both compositions. It keeps only compact facts:
  the comparison record, the usage links, the page observation, the warnings,
  the closure records, and the validation facts.
- The writes of a view are its head page with its usage in its detail, and,
  in a Changes build, its before document when the bytes differ. A before
  document that repeats the current document goes through the existing
  deferred store: up to 16 MiB in memory, the rest in the private stage, until
  the embed scan ends after the pass.
- The pass holds at most twice the worker count of views at once, the window
  of the comparison stream and of today's output assembly.

### Sidecar roots

- The pass holds one limit for each source root: H for the head root and B for
  the base root, with H plus B at most the live pool capacity N.
- Before the pass, the build compares the document keys of both sides. With h
  head views to render and m base views to render, B is N × m / (h + m),
  rounded, and at least one. H is N − B. Each slot reads the head first, so
  the head renders every head view, and the base renders only its moved-key
  and removed views.
- Risk found on 2026-12-03: counts misjudge the work. On #709 the 2,728
  moved-key views are the heavy screens, about 52 ms for each render against
  12 ms for the median base render. With the base read first, the base root
  spent about 222 s of sidecar time and the head root about 166 s, so two
  processes for each root fit better than the three and one of the counts.
  Milestone 4 weighs the split by render time, or Decision 5 moves processes
  to the work.
- A request waits for the limit of its own root. It replaces an idle process
  of the other root only while that root holds more processes than its limit.
  So the pass moves the processes that the base preparation left on the base
  root, and no request waits for ever. The docs work found the deadlock of a
  stricter rule on 2026-12-03.
- Risk: the split comes from counts of the whole catalogue, and the window is
  small. A run of moved-key views, or of equal-key views, in walk order can
  leave one root idle. Nobody has measured how these views spread in walk
  order. Milestone 4 measures it, and the root fields of Decision 3's option D
  show the idle time. Decision 5 asks how the pass keeps the processes of
  both roots busy, at a capacity of one and above.
- At a live capacity of one, the answer of Decision 5 applies.

### Closing work

- The closing head validation aggregates the failures of every view in route
  order, and runs the cross-view anchor check and the closure name check, as
  the capture does today.
- The post-pass of the comparison runs CSS attribution, the impact and
  use-case propagation, the affected consumers, the entry classification, the
  review result, and the snapshot, from the compact facts.
- The strict check runs after the post-pass and before installation. A failure
  abandons the private stage, so the output directory and the published
  catalogue stay unchanged.
- The remaining writes are the public files of both sides, the head workspaces,
  the current and removed details, the embed scan close and the deferred
  documents, the comparison generation's finish, the removed stubs, the index,
  `deployment.json`, the publish manifest, and the marker.

### Failures

- A head failure stops the base reads, the comparisons, and the writes. The
  pass still reads and validates every other head view, so the build reports
  every head failure in route order, as today.
- A base failure stops the comparisons and the comparison writes, and the
  build drops the pending comparison generation from the private stage. The
  pass still reads the other base views, so today's policy decides between
  Changes unavailable and a failed build from the full set of base failures.
  When Changes becomes unavailable, the head pages stay, and the output has no
  comparison generation.
- When both sides fail, the build reports the head failures. My call of
  2026-12-03: today the head fails before any base work starts, so a
  catalogue with a failing head keeps its error output.
- Cancellation, the input recheck, and a cleanup failure keep today's rules.

### Design calls

These are my calls, made on 2026-12-03 under Decision 1:

- The pass writes the base outputs of each view at its turn and keeps compact
  facts. Rejected: a base capture filled during the pass, because it keeps a
  whole side, and reads through the render cache after the pass, because they
  render views again.
- An equal-key view renders once, through the render cache inside its slot.
  My first call was a hand-off of the held head composition to the base read.
  On 2026-12-03 I changed it: the comparison stream already reads the base,
  then the head, in one slot, so the second read finds the first in the
  render cache, and the change needs no edit of the files of workspace 499.
  The cache cannot pin an entry, so Milestone 7 counts the renders. When the
  count shows misses, a hold of the slot's documents in the render cache
  follows, in `mokly-graph`.
- Each slot reads the head first, then the base. My earlier call read the
  base first. I changed it on 2026-12-03, after a fresh check of the
  follow-up items: with the base first, the published head page of an
  equal-key view came from the base render, so an input that no key covers
  could reach the published page. With the head first, a key gap can hide a
  difference only in the comparison, as a head-only build shows. The order
  sits in `SlotReads::run`, a file of this branch, so it needs no edit of the
  files of workspace 499. The E2B data of #709 shows no balance cost, because
  the heavy moved-key views render on both roots in either order.
- The window has no byte bound beyond its view count. My first call was a
  64 MiB bound. On 2026-12-03 I dropped it, because the comparison stream and
  today's output assembly bound their windows by a view count only, and a
  window of eight typical views holds about 16 MiB.
- The split between the roots is fixed for the pass and comes from the key
  counts. Rejected: a split that follows demand while the pass runs, because it
  needs a time-based hysteresis. A follow-up item adds it if Milestone 7 shows
  idle sidecars. Decision 5 can replace this call: its options F and G move
  processes without a timer.
- The base preparation starts after the head preparation, not beside it. The
  head check is 89% busy, so the overlap saves at most a few seconds, as
  workspace 499 found for a similar overlap.
- The pass keeps at most 8 MiB of serialized base usage of its changed views
  in memory, and spills the rest to the private stage. My call of
  2026-12-03, with the implementor's choice of the value: it is half of the
  16 MiB allowance of repeated before documents, so the two retained
  payloads stay within 24 MiB. The rule only applies the existing
  requirement that the memory of assembly does not grow with the bytes of
  the output.
- Head renders do not start during the base preparation. The window fills in
  seconds, and a larger window holds a whole side again.
- Move pairing reads its candidates through the render cache, as today. A
  candidate that left the cache before its turn in the pass renders again.
  The stylesheet reads of the pass also enter the render cache and can push
  candidates out. Milestone 7 counts these renders.
- A new method of the `Comparison` or `RenderGeneration` trait for the pass
  has no default body. Every decorator, such as `CountedComparison` and
  `RootBoundComparison`, must then forward it, so that no decorator drops a
  limit or a count without a compile error.
- The rules of the pass go on a new protocol page, because the runtime, root
  scheduling, timings, and base preparation pages are at or near 250 lines.
- I proposed bars for the proof. The orchestrator adopted them on
  2026-12-03, before any data, with two clarifications. Its official check
  uses these bars:
  - Three interleaved untimed pairs on E2B `mokly-build-v11`, with
    Conductive at `fa86dd8b1` and `--base 9d94cdcc`, the branch's commit
    against the `main` of that moment.
  - Byte-identical output.
  - A mean at least 10% shorter, with every pair shorter.
  - Peak use not higher on the mean of the pairs.
  - Lowest MemAvailable at most 200 MiB lower in each pair.
  - At most 10,500 sidecar renders, counted as `render.fragment` records, in
    one timed #709 build.
- The proof also compares `examples/basic` with `--strict`, and normalized
  stdout, which may differ only in the lines that Decision 2 changes.

### Follow-up items that the pass changes

The pass fixes or changes these open items. Milestone 6 checked each one again
on 2026-12-03 and updated or deleted it, as the `plans` skill says.

- `plans/follow-ups/equal-key-base-views-render.md`: deleted. The pass
  renders each equal-key view once. Its two remaining risks moved: a render
  cache eviction inside a slot goes to the new item
  `plans/follow-ups/equal-key-reads-miss-render-cache.md`, and the head read
  now comes first, so a key gap cannot reach a published head page.
- `plans/follow-ups/parallel-snapshot-renders.md`: deleted. The pass writes
  each before document at its view's turn.
- `plans/follow-ups/head-capture-overflow-renders-twice.md`: deleted on
  2026-12-05. Milestone 6 narrowed it to head-only builds, and it recommended
  its option C, the pass of Decision 4. Cal chose C, and
  `plans/follow-ups/head-only-builds-view-pass.md` holds its facts and the
  work.
- `plans/follow-ups/input-changes-from-view-comparison.md`: updated for the
  bounded store of base usage.
- `plans/follow-ups/unchanged-uncaptured-views-render-base.md` and
  `plans/follow-ups/early-base-capture-evicted-results.md`: now cover Serve
  only, because `build` and `publish` have no uncaptured views and start no
  early base renders.

## Milestone 1: Mockups

Tags: mockup

Depends on: none

The cloud build log mockup shows the publish progress lines of a Changes
build. It changes to the lines that Decision 2 chooses. This milestone starts
after Cal answers Decision 2.

Moved on 2026-12-04 to `plans/follow-ups/view-pass-progress-and-timings.md`,
with the work of Decision 2, after the merge.

- [ ] Read the `mockups` skill.
- [ ] Update `publishingOutput`, `publishStoppedOutput`, and `publishedOutput`
      in `docs/mockups/src/fixtures/build-publish-output.ts` to the lines of
      Decision 2. Search `docs/mockups/src` for each phase label and step word
      of a Changes build, and update every other copy.
- [ ] Run the mockup check that `docs/mockups/README.md` gives. Smoke-test the
      build log screens.
- [ ] Update the design and the TODOs of this plan for each problem that the
      mockups show.

## Milestone 2: Documentation and protocol

Depends on: none

The protocol states the requirements of the pass and the decisions in force
before the code changes. Each changed page gets a status line that links the
milestone that builds its behaviour. The orchestrator started this milestone
before Milestone 1 on 2026-12-03, because Milestone 1 waits for Decision 2.
The TODOs for the progress pages, the timing pages, and the rules of
head-only builds wait for Decisions 2, 3, and 4.

- [x] Read the `documentation` skill.
- [x] Add `docs/protocol/mokly-build-pass.md`, and add it to the protocol
      index. It states, for Changes builds, the order of the pass, one render
      for each view and side, the sharing of equal-key views, the window and
      its memory bound, the root limits, the per-view writes to the private
      stage, the strict check before installation, and the failure outcomes.
      It records Decision 1 in force, with the rejected stage order.
- [x] Update the capture contract: Changes builds of `build` and `publish`
      capture no side and run the pass, Serve keeps its base capture, and the
      stage-order decision gives way to the pass. The head capture of
      head-only builds keeps its text until Decision 4.
- [x] Update the strict rule and the write rules: `mokly-export.md`,
      `mokly-terminal-output.md`, `mokly-runtime.md`, `mokly-on-demand.md`,
      `mokly-catalogue-changes.md`, `mokly-publication.md`,
      `mokly-comparison-serving.md`, and `mokly-shell-delivery.md`. Check
      `docs/guides/authoring/links.md` and the help text of `--strict`.
- [x] Update `mokly-eager-base-preparation.md` and `mokly-base-preparation.md`:
      `build` and `publish` prepare their base before the pass and start no
      early base renders.
- [x] Update `mokly-sidecar-root-scheduling.md`: the root limits of the pass
      override the warm head rule while the pass runs.
- [x] Update `docs/architecture/rust-core.md`, and split it, because it passes
      250 lines.
- [x] Keep each protocol page within 250 lines. Run
      `node --import tsx --test tests/markdown_links.test.ts`, which needs no
      build, and `npm run format:check`.
- The report of the docs work is in
  `.context/per-view-build-pass/reports/m2-docs-agent.md`.
- [ ] After Decision 2: update the progress pages with its lines.
  - Moved on 2026-12-04 to `plans/follow-ups/view-pass-progress-and-timings.md`.
- [ ] After Decision 3: update the timing pages with its records.
  - Moved on 2026-12-04 to `plans/follow-ups/view-pass-progress-and-timings.md`.
- [ ] After Decision 4: state the rules of head-only builds on the new page,
      in the capture contract, and in the strict rule.
  - Moved on 2026-12-04 to `plans/follow-ups/head-only-builds-view-pass.md`.

## Milestone 3: Engine, graph, and stage seams

Depends on: 2

The comparison engine, the graph, and the stage writer get the seams that the
pass needs. Behaviour does not change, and Serve and `build` keep their flows.

- [x] Move move pairing into a pre-pass method that returns the memo, the
      plans, the pairing, and the paths.
- [x] Give the per-view step a sink that receives both compositions of a view
      before its comparison drops them.
- [x] Move the post-pass into its own method and file, because `comparison.rs`
      is near 300 lines. Let `compare_reusing` call the pre-pass, the view
      step, and the post-pass in turn.
- [x] Split the base preparation into a prepare part and a capture-and-keep
      part, and keep the failure handling for both.
- [x] Expose per-view validation in `mokly-graph`: the validated view, the
      closing summary, and the render store offer, so that a caller validates
      views one at a time.
- [x] Let head documents and a pending comparison generation share the stage
      writer.
- [x] Write unit tests for each seam first. Run
      `cargo nextest run -p mokly-compare -p mokly-graph -p mokly-static -p mokly-server`.
- The implementor's report, the logs, and the byte comparison are in
  `.context/per-view-build-pass/milestone-3/`.

## Milestone 4: Root limits for the pass

Depends on: 3

Dropped. Decided by the performance orchestrator, for Cal, on 2026-12-04:
option A of the follow-up item `view-pass-root-limits.md`. The pass keeps
its slot read permits as its split between the roots, and the pool holds no
limit for each source root. It replaces the second step of the decision of
2026-12-03 under Milestone 6. Reason: on the four-CPU template the CPUs bound
the pass, so limits for each side cannot add speed there, and the half split
of the permits fits the work of #709. Commit `0133b1c36` recorded the
decision in the item, and the next commit made the protocol pages state the
permit rule and deleted the item. The answer of Decision 5 now works through
the permits, as `plans/follow-ups/view-pass-root-split.md` says.

The sidecar pool holds one limit for each source root while a pass runs.

- [ ] Extend the root bound of workspace 499 to one limit for each root,
      keyed by the source root, and held for the whole pass. Today one bound
      applies to every root. Calls that name no root keep counting under the
      launch repository. Serve installs none.
- [ ] While the pass holds its limits, let `acquire` replace an idle process
      of the other root only while that root holds more processes than its
      limit. Today it takes any idle process except the warm head process.
- [ ] Give each side its own render workers in the pass, so that a base read
      that waits for its root limit holds no head slot.
- [ ] Drop the slot read permits of the pass when the bound for each root
      holds, and replace the pass's own threads of option A with the workers
      of each side. This is option B of the orchestrator's item 2, decided
      for Cal on 2026-12-03.
- [ ] Add the split of the design: B from the key counts, at least one, and H
      from the rest of the live capacity. Apply the answer of Decision 5.
- [x] Measure the cost of a root change on Conductive, a process start and a
      generation restore, before Decision 5 sets its limits. Save it under
      `.context/per-view-build-pass/`.
  - Measured on 2026-12-03, before Milestone 4 started: about 2.6 s for each
    change. The scripts, logs, and analyses are in
    `.context/per-view-build-pass/e2b/`.
- [ ] Move the tests of `RootBoundComparison` and `render_counts::comparison`
      to the root limits of the pass, with every assertion that still holds.
- [ ] Measure how the moved-key views of #709 spread in walk order, from the
      key dump on workspace 497's research branch
      `calummoore/research-key-dump-u6oz`. Size the view bound of the window
      so that a run of moved-key views does not leave the head root idle.
      Save the result under `.context/per-view-build-pass/`. When a fixed
      split cannot keep both roots busy, raise a decision before Milestone 6.
- [ ] Write pool tests with a probe pool: each root stays within its limit, a
      request replaces a process of the other root only while that root holds
      more processes than its limit, a request under its limit never waits for
      ever, and a failed call releases its limit.
- [ ] Run `cargo nextest run -p mokly-sidecar -p mokly-cli`.

## Milestone 5: The pass for head-only builds

Depends on: 3

`build --no-changes` and builds with Changes off render, validate, and write
each view in one pass. Changes builds keep the old flow until Milestone 6.
This milestone runs only when Decision 4 chooses B. Under its option A, it
drops out, and Milestone 6 keeps the head capture for head-only builds.

Moved on 2026-12-04 to `plans/follow-ups/head-only-builds-view-pass.md`. Cal
chose B on 2026-12-05, so that item holds the work, and a later branch does it
after the merge.

- [ ] Write the failing tests first: the event order with stage writes during
      the pass, the strict failure that abandons the stage, the report of every
      head failure in route order, and the protection of the output before the
      first stage write.
- [ ] Run the head-only pass: the head window, the per-view validation and
      writes, the closing validation, the strict check, and the remaining
      writes.
- [ ] Move the output protection before the first stage write. Keep the
      publication timestamp late.
- [ ] Keep the progress lines of head-only builds.
- [ ] Move the tests that assert the old head-only order, with every
      assertion.
- [ ] When Milestone 6 is done, delete the head capture and the capture
      observers of `render_counts.rs`. Run the deletion audit of the
      `git-commit` skill.
- [ ] Update the READMEs whose entry points change.
- [ ] Remove or narrow the status lines that link this milestone.
- [ ] Run the targeted tests of `mokly-cli`, `mokly-static`, and the Node
      tests of the static build.

## Milestone 6: The pass for Changes builds

Depends on: 3

`build --base` and `publish --base` run the order of the design, without the
root limits of Milestone 4. The base capture of the build path and the early
base renders go. Head-only builds keep the head capture until Milestone 5.
The orchestrator asked on 2026-12-03 for this draft while Milestone 4 waits
for workspace 499. Until Milestone 6c, the progress lines keep today's line
forms in the new order: `Rendering catalogue` for the head preparation, then
`Comparing with origin/main` with today's step words for the base
preparation, the pass, and `finding changes`, then the Changes line and
`Writing static output`. The timing records keep today's span names where
the work still exists, and the capture spans leave Changes builds.

- [x] Write the failing tests first: an equal-key view that renders once,
      the base failure part way with Changes unavailable and no comparison
      generation, the base failure set that fails the build, the head failure
      after base work, the removed entries that pairing does not compare, and
      the strict failure that abandons a stage with pass writes.
- [x] Run the order of the design: the head preparation, the base preparation
      without early renders or a base capture, move pairing, the pass over
      the comparison stream with both sides uncaptured, the removed base
      views, and the closing work.
- [x] Validate each head view and each base view at its read with the
      per-view validation of Milestone 3, and close each side's validation
      after the pass.
- [x] Write the per-view outputs through the view sink of Milestone 3 at
      each view's turn, and the outputs that need every view after the pass.
- [x] Move the output protection before the first stage write. Keep the
      publication timestamp late.
- [x] Apply the failure rules of the design.
- [x] Keep the interim progress lines and timing records above. Keep the
      line forms that `infra/scripts/catalogue_recording_streams.py` accepts.
- [x] Delete the base capture of the build path, the early base renders of
      the build, and each build-only part that no consumer then uses. When
      Milestone 5 is done, also delete the head capture and the capture
      observers of `render_counts.rs`. Run the deletion audit of the
      `git-commit` skill.
- [x] Move the tests that assert the old order, with every assertion.
- [x] Change the `--strict` help text of `build` from "before writing output"
      to "before installing output", in `crates/mokly-cli/src/grammar.rs` and
      `docs/protocol/mokly-terminal-help.md`. Change "before output is
      written" in `docs/guides/authoring/links.md` to "before the output is
      installed".
- [x] Delete the capture decision that each side has its own bound because the
      head is captured first, when no build captures two sides any more.
- [x] Align `docs/protocol/mokly-build-pass.md` with the design calls of
      2026-12-03: one render of an equal-key view through the render cache,
      a window bounded by its view count, and the counts of the root limits
      when each slot reads the base first.
- [x] Update the READMEs whose entry points change.
- [x] Remove or narrow the status lines that link this milestone.
- [x] Check each item under "Follow-up items that the pass changes" again,
      with the fresh item check of the `plans` skill. Delete each item that
      the pass fixes, and update the others.
  - Done on 2026-12-03. A fresh check found stale facts in the 53 changed
    items, and a docs agent fixed them at `6b6dfa06d`. The reports are in
    `.context/per-view-build-pass/reports/followups-fresh-check.md` and
    `followups-fix-report.md`.
- [x] Prove the output of `examples/basic` with `--strict` and of Conductive
      #709 byte-identical to `main`, and count the renders of #709.
  - `examples/basic` matched the `main` baseline in all 1,358 files on
    2026-12-03. The local #709 baseline ran out of memory, so #709 runs on
    E2B.
  - On E2B on 2026-12-03, #709 at `3dea0cd2c` matched the `main` baseline in
    all 11,645 files, with 9,596 sidecar renders against 14,315: one render
    for each base view and each moved-key head view. The build was only 8.7 s
    shorter, timed. The summary is in
    `.context/per-view-build-pass/e2b/proof-results/summary.md`.
- [x] Let the comparison reuse each view's closure from its validation at the
      read, as the captures did, so that the pass walks each view's resource
      graph once. On #709 the pass spent 125.6 s in `review.resource-graph`,
      against 15.3 s with captures.
- [x] Let the comparison admit a view whose two documents have equal bytes
      with the identity of both reads, as the captures did. On #709 the pass
      admitted 4,140 views, against 6,651 with captures.
  - Done in `b37b5e2b0`. On a local #709 build, `review.resource-graph` took
    1.7 s, and the comparison admitted all 6,868 views. About two sidecars
    still stay busy, because the comparison's side read limit admits two
    reads per side with four sidecars. Workspace 499 removes that limit.
- [x] Send every build with a ready comparison through the pass, and delete
      the old comparison writer of static output that only tests still reach:
      the free function `comparison_output::append`, its `write_before` path,
      and the helpers that nothing else uses. Move their tests to the pass
      path, with every assertion.
  - The dead-code searches are in
    `.context/per-view-build-pass/milestone-6/dead-code-searches.txt`, and
    the moved tests in
    `.context/per-view-build-pass/milestone-6/dead-writer-and-usage/test-ports.md`.
    No test was deleted. No cloud crate uses `mokly-static`.
- [x] Update the follow-up items that describe the deleted writer, among them `unread-comparison-snapshots.md`,
      `frame-fact-defaults-to-skip.md`, `base-only-fallback-copies.md`,
      `embedded-document-closures.md`, `stage-entries-before-install.md`,
      `asset-copies-retain-payloads.md`, `snapshot-resource-copies.md`,
      `ordered-results-helper.md`, `ordered-stream-jobs-skip-cancel-check.md`,
      `detail-view-match-copies.md`, `generation-layout-requirement.md`, and
      `serve-edit-salted-identities.md`.
  - Done on 2026-12-03. `frame-fact-defaults-to-skip.md` is deleted, because
    no fact decides the embed scan any more. The others are updated.
- [x] Keep the base usage of the changed views of the pass in a bounded
      store, as the deferred before documents do: up to a fixed amount in
      memory, and the rest in the private stage until the closing work.
      Today `BeforeFiles.usage` keeps the whole base usage of each changed
      view until the closing work, so memory grows with the number of changed
      views, against the memory rule of `docs/protocol/mokly-export.md`.
  - The bound is 8 MiB of serialized base usage, and the rest spills to the
    private stage. `docs/protocol/mokly-export.md` states it beside the
    16 MiB rule of repeated before documents.
- [ ] Measure the time split of the pass on #709 on E2B again, and find any
      other place where the pass leaves the sidecars idle. The orchestrator
      set three rules on 2026-12-03:
  - Build the baseline core from `main` at `68a6f6904` or later, so that both
    cores have #687, which turns huge pages off. #687 alone gave −2.0 % time
    and about +800 MiB of lowest MemAvailable in its six pairs.
  - Report the sidecar concurrency of the pass from the `render.fragment`
    spans: the mean and its profile over time. The first measurement gave
    about 1.75 of 4 sidecars busy. The pass should keep close to 4 busy.
  - Report one untimed run of each core too, because the official bar uses
    untimed builds.
  - The official check later compares against the `main` of that moment,
    likely with workspace 512's change of about −21 s, so the pass must gain
    its 10 % on top of it.
  - Measured on 2026-12-03 with `b37b5e2b0` against `68a6f6904`, in one
    sandbox: −12.3 % untimed and −12.3 % timed, byte-identical trees, 9,596
    renders, and about 1.92 of 4 sidecars busy in the pass. The lowest
    MemAvailable was 231 MiB and 274 MiB lower, so the memory bar failed.
    The summary is in `.context/per-view-build-pass/e2b/proof3-results/`.
  - Diagnosis of the memory gap: the lowest point comes at the start of
    `output.stage`. The core peaks there while the four idle sidecars still
    hold about 2.6 GiB. No render runs after the pass.
  - Diagnosis of the idle sidecars: the four render workers sleep about 79 %
    of the time. Each slot holds a read permit, two for each side, through the
    whole read, the core's work included. The four workers and the two
    permits for each side each cap the pass at about two busy sidecars. My
    earlier note that the read limit is not the cap was wrong: that
    experiment turned off only the limit of the preparation, not the limit of
    the slot reads.
  - Twice the workers and a window of four times the workers gave about
    −11 % pass time in one sandbox, with the read limits still on. A larger
    window alone gave about −2 %.
- [x] Read the head first in each slot, as the design call says. Prove it
      with a test that the head side renders an equal-key view, and with the
      byte proof of `examples/basic`.
  - Done on 2026-12-03. The new test failed with `[Before]` before the
    change. `examples/basic` matched `main` at `68a6f6904` in all 1,358
    files. The orchestrator agreed with the call on 2026-12-03. The logs are
    in `.context/per-view-build-pass/milestone-6/head-first/`.
- [x] End the idle sidecars of a build when the pass returns, so that the
      closing work runs without them. Serve keeps its sidecars. The end must
      not race with a request in flight, and a later request, such as PostCSS
      during closing, must still get a process.
  - Decided by the performance orchestrator, for Cal, on 2026-12-03: option
    A of its item 1, `Pool::release_idle` in a new
    `crates/mokly-sidecar/src/pool_idle.rs`. Approved touches: that file, one
    module line in the crate's `lib.rs`, `static_runtime.rs:266-290`, and
    `static_build.rs:70-77` with the call after line 188. Conditions: reuse
    the existing exit grace and kill path of `Pool::shutdown` and the drain
    of the recycle path, with no new duration constant. Serve and head-only
    builds never call it. A test shows that a request after the release gets
    a new process.
  - Measured with a test core that shut the pool down after the pass: the
    lowest MemAvailable moved into the pass, 312 MiB higher than the
    reference in the same sandbox.
  - Done on 2026-12-03: `Pool::release_idle` in the new `pool_idle.rs`
    shares the drain of `recycle`. The build calls it before assembly when
    the pass returns its views. The orchestrator saw the lines before the
    commit. The logs are in
    `.context/per-view-build-pass/milestone-6/release-idle/`.
- [x] Raise the sidecar concurrency of the pass, and measure the memory of
      the larger window, as the orchestrator asked on 2026-12-03.
  - With both read limits off and twice the workers, the pool changed roots
    985 times in 17 minutes on #709 and finished half of the renders. So the
    slot permits stay until a bound for each root at the sidecar call
    replaces them, the root bound of workspace 499.
  - Decided by the performance orchestrator, for Cal, on 2026-12-03: option
    C of its item 2. Now, option A: the pass of a build with Changes runs its
    slots on twice the worker count, with a window of four times that count,
    under the window's memory bound. `docs/protocol/mokly-build-pass.md`
    states it. The general worker count of
    `docs/protocol/mokly-on-demand-background.md` stays, and head-only builds
    keep their threads and window. Send the orchestrator the lines of
    `Slots::new` and `comparison_stream.rs` before the commit.
  - Later, option B: after the root bound of workspace 499 lands, or a
    per-root bound built from `main` if Cal does not approve #690, Milestone
    4 gives each side its own workers and drops the slot permits. Its split
    follows Decision 5.
  - The lowest MemAvailable inside the pass did not change with twice the
    workers and the larger window: 2,796 MiB against 2,794 MiB.
  - Option A done on 2026-12-03: a pass with slot reads runs its stream on
    its own `ThreadWorkers` of twice the worker count, with a window of four
    views for each pass thread. The orchestrator saw the lines of
    `comparison_views.rs` and `comparison_stream.rs` before the commit.
    Option B moved to Milestone 4. The logs are in
    `.context/per-view-build-pass/milestone-6/pass-threads/`.
- [x] After the draft is committed, merge `main` at `68a6f6904` or later.
      #687 moved the memory section of `docs/architecture/rust-core.md` into
      `docs/architecture/memory-bounds.md`, so the merge conflicts in
      `rust-core.md`. The new page still says that a build holds a head and a
      base capture, so it needs the view-pass text and a status line that
      links this milestone. `crates/mokly-cli/README.md` merges without a
      conflict.
  - Merged as `51a2418ca`. The merge decisions are in
    `.context/per-view-build-pass/merge-decisions.md`. The follow-up commit
    updates `memory-bounds.md` and the builds page, which needs no status line
    for this milestone any more.
- [x] Merge `main` at `34d63bcf6` before the orchestrator's official check.
  - Merged as `c527c3367` on 2026-12-03. No path changed on both sides, so the
    merge had no conflict. The changed paths of `main` are in
    `.context/per-view-build-pass/merge-34d63bcf6-main-paths.txt`.
- [ ] Measure `d7e31058e` against `main` at `68a6f6904` on E2B before the
      official check, with the lowest MemAvailable and its moment for each
      run, as the orchestrator asked on 2026-12-03.
  - Two untimed pairs gave −10.5 % and −19.2 %, byte-identical trees, and a
    lowest MemAvailable 65 MiB lower and 32 MiB higher. The candidate's low
    point moved to the end of the pass. The timed run kept two sidecars for
    the whole pass and took 378 s: its side read limit was one for each side.
    The results are in `.context/per-view-build-pass/e2b/proof8-results/`.
  - Suspected cause: E2B runs commands in the cgroup `/user` with a
    `memory.max` of 7.65 GiB. The pool's estimate credits only
    `inactive_file`, and the pass needs pool growth late in the build, when
    much file cache is active. A diagnostic run samples the cgroup values.
  - Confirmed on 2026-12-03 in four builds of one sandbox. Three builds had
    246 to 389 MiB of `active_file` at the pass start and grew to four
    sidecars. The fourth had 1,314 MiB, its estimate allowed growth 1, so
    its capacity was 3, its side read limit 1, and it kept two sidecars and
    took 354 s against about 245 s. With `active_file` credited, its
    estimate would have allowed four. The results are in
    `.context/per-view-build-pass/e2b/proof9-results/`.
  - Decided by the performance orchestrator, for Cal, on 2026-12-03: option
    D of its item 3. B credits `active_file` as well as `inactive_file` in
    the cgroup estimate of the sidecar pool, v1 and v2, in its own commit so
    that it can be reverted alone. Its protocol lines give the reason:
    file-backed pages, active or inactive, can be reclaimed without an
    out-of-memory kill, while shared memory and tmpfs pages sit on the anon
    lists and stay counted as used. The pull request names B and its effect
    on Serve: more sidecars on a warm machine under a cgroup limit. C gives
    the head side the extra slot read when the capacity is odd, until the
    bound for each root replaces the read limit.
- [x] Credit `active_file` in the cgroup estimate, option B of the
      orchestrator's item 3, in its own commit.
  - Done in `59d038719` on 2026-12-03. The logs are in
    `.context/per-view-build-pass/milestone-6/cgroup-active-file/`.
- [x] Give the head side the extra slot read of an odd capacity, option C of
      the orchestrator's item 3.
  - Done on 2026-12-03 with the new `PassReadLimit` of the pass. The logs
    are in `.context/per-view-build-pass/milestone-6/odd-capacity/`.
  - `static_runtime.rs` had passed the 300-line cap after `d7e31058e`, so
    `76a452328` moved the pool drain into `pool_drain.rs`.
- [x] Run a warm-case sandbox: show that a warm build gets four sidecars,
      that swap does not grow, and the lowest MemAvailable with its moment.
      Then send the orchestrator the SHA for its official check.
  - Measured on 2026-12-03 with `3fe2cbecf` against `68a6f6904`: the pairs
    gave −21.9 % and −21.8 %, every tree was byte-identical, and every build
    of the branch grew to four sidecars, the two warm builds with about
    1,320 MiB of `active_file` included. Swap use stayed between 0 and
    3 MiB. The branch's lowest MemAvailable came at the end of the pass, 24
    and 56 MiB under the `main` build of its pair. The results are in
    `.context/per-view-build-pass/e2b/proof10-results/`.
- [x] Merge `main` at `584b8cb1a`, which holds #698 of workspace 512.
  - Merged as `28f948c13` on 2026-12-03. Six follow-up items conflicted, and
    each kept the facts of both sides. The record is in
    `.context/per-view-build-pass/merge-decisions-584b8cb1a.md`.
- [x] Run the targeted tests and the `examples/basic` byte proof after the
      merge, then send the orchestrator the SHA for its official check.
  - Done on 2026-12-03 at `e85193db0`: `cargo nextest run` of seven crates,
    `mokly-render` included, passed 2,316 tests, the Node tests of the static
    build and the link test passed 176, and `examples/basic` matched a
    release core of `main` at `584b8cb1a` in all 1,358 files. The logs are in
    `.context/per-view-build-pass/milestone-6/`.
- [x] The orchestrator's official check: three untimed pairs against `main`
      at `584b8cb1a`, and one timed build for the render count.
  - Result of 2026-12-03 for `2b0010e33`: a mean of −49.4 s (−19.0 %),
    shorter in 3 of 3 pairs, equal digests in 3 of 3, and 9,596 renders.
    The lowest MemAvailable was −34, +97, and −165 MiB for each pair. Peak
    use was +0.63 % on the mean (+34 MiB), which misses the bar "not higher
    on the mean". The orchestrator brings this to Cal with its
    recommendation to merge as an exception, and a follow-up item records
    the end-of-pass memory.
  - Decided by the performance orchestrator, for Cal, on 2026-12-03, as
    option A of its item 4: if the check passes, the pull request deletes
    this plan. Each open milestone becomes a follow-up item, and Decisions 2
    to 5 become needs-decision items that keep their options and
    recommendations for Cal. Each status line links its item.
- [ ] Measure 2b0010e33 against `main` at `584b8cb1a` on #709 with
      `--sidecars 1` and `--sidecars 2`, one build of each, in one E2B
      sandbox: the wall time, the root changes, and the byte comparison. The
      orchestrator set this merge condition on 2026-12-03: the pass finishes
      with identical output at both settings and is not clearly slower than
      `main` at either. If it is slower, tell the orchestrator before the
      pull request.
  - Measured on 2026-12-04 with `e85193db0`, whose runtime equals
    `2b0010e33`, in one sandbox. At two sidecars the pass took 367.0 s
    against 463.1 s for `main`, with identical output and no root change.
    At one sidecar `main` took 1,001.0 s with 102 root changes. The pass did
    not finish in 1,500 s: it made 558 root changes and 1,189 of 9,596
    renders in 1,437 s of the pass. So the condition fails at one sidecar.
    I asked the orchestrator on 2026-12-04, as its item 5. The results are
    in `.context/per-view-build-pass/e2b/proof11-results/`.
- [ ] Merge `main` at `9feb888ea` or later before the pull request.
- [ ] Run the targeted tests of `mokly-cli`, `mokly-compare`, `mokly-static`,
      `mokly-graph`, and `mokly-server`, and the Node tests of the static
      build.
- The implementor's reports, logs, and proofs are in
  `.context/per-view-build-pass/milestone-6/`.

## Milestone 6b: The pass under the root limits

Depends on: 4, 6

Dropped with Milestone 4 on 2026-12-04.

The pass holds the root limits of Milestone 4, with the answer of
Decision 5.

- [ ] Hold the root limits of Milestone 4 from move pairing through the
      removed base views. Size them from the renders that each side needs in
      the pass.
- [ ] Apply the answer of Decision 5.
- [ ] Delete `RootBoundComparison`, `render_counts::comparison`, and each
      other part of workspace 499's root bound that no consumer then uses.
      Update its follow-up item `one-shot-root-bound-depends-on-wiring.md`,
      whose test asserts the old order.
- [ ] Move the reuse digest out of `comparison_views::collect`, and replace
      its `(policy, sink)` tuple parameter with a named options struct.
      Milestone 3 left both, because workspace 499 still changed that file.
- [ ] Remove or narrow the status lines that link Milestone 4.
- [ ] Run the targeted tests of `mokly-sidecar`, `mokly-cli`, and
      `mokly-compare`.

## Milestone 6c: Progress lines and timing records of the pass

Depends on: 6

Changes builds print the progress lines of Decision 2 and emit the timing
records of Decision 3.

Moved on 2026-12-04 to `plans/follow-ups/view-pass-progress-and-timings.md`,
after the merge.

- [ ] Print the progress lines of Decision 2. Update
      `infra/scripts/catalogue_recording_streams.py` and its test.
- [ ] Emit the timing records of Decision 3.
- [ ] Move the tests that assert the interim lines and records, with every
      assertion that still holds.
- [ ] Run the targeted tests of `mokly-cli`, the Node tests of the static
      build, and the infra test of the recording parser.

## Milestone 6d: Option F of Decision 5

Depends on: 6. Cal chose F on 2026-12-04. The performance orchestrator set
the order: F with its tests, the runtime findings of review round 2, the
low-capacity runs at one and two sidecars, a report of what F changes on the
four-sidecar path of #709, and the official check only after Cal answers its
item 32.

Design of F, my calls of 2026-12-04 under Cal's choice:

- The side scheduler replaces `PassReadLimit` in
  `crates/mokly-compare/src/pass_read_limit.rs`. It is a pure state machine
  under one mutex and one condvar, so that its rules have unit tests without
  threads. Every read of the pass, also the head read of a view with no base
  side, holds a permit of its side. A nested read keeps the thread's permit,
  as today.
- Shared mode, at a capture parallelism N of two or more: the limits of
  today, half of N for the base, rounded down, and the rest for the head.
  The one-way move: when one side has no reads left to start, the other side
  gets one more read for each 220 reads that it still has to start, up to N.
  One root change costs about 2.6 s of sidecar time, the time of about 220
  renders, so a smaller rest does not pay for the change.
- Exclusive mode, at N of one: one side owns the one read at a time. The
  owner keeps it while it has a read to start. It hands it over when it has
  none and the other side has a waiting read. A waiting read of the owner
  with the smallest stream index starts first, so the window moves on.
- The lead buffer: a thread that waits for a base permit while the head side
  has a free permit, no waiting head read, and room in the buffer, reads the
  head of the next view beyond the admitted views instead. It validates the
  view, packs its document and closure, and keeps them by stream index. The
  buffer stops new lead reads at 256 MiB of charge, the bound of the head
  capture and its charge rule. When the window admits the view, its slot
  takes the packed read instead of reading the head again. The slot uses the
  document of the render cache when the cache still holds the head key.
  Otherwise it restores the packed document and puts it into the render
  cache when the base read has the same document key, so that the base read
  renders nothing. Lead reads record the validation facts of the view, as a
  slot read does.
- At N of one, the lead buffer gives the rule of option C: the head side
  reads ahead until the buffer is full or the head has no reads left, then
  the base side takes over until it has no waiting read.
- `review.compare-views` records `leadViews`, the number of lead reads, and
  `leadPeakBytes`, the highest charge of the buffer, so that a timed build
  shows how much of the pass went through the buffer.
- Rejected: a separate lead thread, because the waiting threads already have
  the time, and a new thread needs its own cancellation and context.
- Decided by the performance orchestrator, for Cal, on 2026-12-04, from
  finding 14 of review round 3: a lead read may read any view whose slot
  thread has not started, so the build pass page follows the code. The page
  had said "beyond the window". Reason: the rule is on this branch's own new
  page and not in force on `main`, Cal's choice of F covers how the pass
  reads ahead, and the measured behaviour spares about six root changes in
  each head phase at one sidecar.

- [x] Record Cal's decision in the plan and in
      `plans/follow-ups/view-pass-root-split.md`.
  - Done on 2026-12-04.
- [x] Implement the side scheduler, the lead buffer, and the validation API
      that packs a lead read and installs it in a slot, with unit tests of
      each rule and an engine test of a pass at one worker that buffers views
      and keeps the outputs of a pass without the buffer.
- [x] Make the docs changes of the "Done when" of
      `plans/follow-ups/view-pass-root-split.md`, with
      `docs/architecture/rust-core-builds.md`, the review timings page, and
      the READMEs of `mokly-compare` and `mokly-graph`. Delete the item.
- [ ] Add the runtime fixes of review round 2 to the same round.
- [ ] Run the targeted tests, Clippy, the formatter, the Rust length lint,
      and the `examples/basic` byte proof against `main`.
- [x] Run the low-capacity builds in one E2B sandbox: `main` and the pass at
      `--sidecars 1` and at `--sidecars 2`. Report the wall times, the root
      changes, and the byte comparisons. Merge condition: identical output,
      and not clearly slower than `main` at either setting.
  - Measured on 2026-12-04 with the runtime of `376abfc4a`, one timed build
    each, against `main` at `9feb888ea`, whose core equals `584b8cb1a`. At
    two sidecars: 330.6 s against 409.6 s, 0 root changes against 4. At one
    sidecar: 521.5 s against 942.0 s, 5 root changes against 100. Every
    tree was byte-identical, and F made 9,596 renders at every capacity. So
    the merge condition holds. The results are in
    `.context/per-view-build-pass/e2b/proof12-results/`.
- [x] Report what F changes on the four-sidecar path of #709: the root
      changes and the lead reads of one timed build.
  - Measured in the same sandbox: 3,981 lead reads with a peak of 61.7 MB,
    2 root changes near the end, and 9,596 renders. The build took 231.4 s
    against 217.7 s for the core of `2b0010e33`, and 664 CPU seconds
    against 636: the packing of the lead reads costs CPU on the busy
    four-CPU template. Reported to the orchestrator on 2026-12-04 with
    three options: keep F, lead reads only at a read capacity of one, or
    lead reads only when the read capacity is below the core count, which I
    recommend.
- [x] Apply option D of review finding 1, the orchestrator's item 32, which
      Cal chose on 2026-12-04: "F1 = D". In a build with Changes, each side
      has its own handle on the one render cache. A base read takes a head
      render under an equal key first and keeps its own renders under a base
      marker, so a head read never takes a base render. Serve keeps two-way
      sharing.
  - Commit `4c2638698`.
- [x] Implement Cal's answer to the orchestrator's item 33, the lead reads at
      four sidecars, in one round with D.
  - Cal chose on 2026-12-05: "2 = C + D". C: lead reads run only at a read
    capacity of one, or below the core count. D: while its thread runs a lead
    read, a waiting base read holds back no other base read.
  - Design call of 2026-12-05, approved by the performance orchestrator on the
    same day: lead reads still run at a read capacity of one, also on a
    one-core host. Reason: Cal chose F to keep one-sidecar builds at least as
    fast as `main`. Without lead reads, one sidecar changes roots for nearly
    every view. C targets the case where the CPUs are already full and
    read-ahead only adds pack work.
  - Commit `100a81e1d`.
- The orchestrator's item 29, the peak memory of +0.63 % in its official
  check: C, by Cal, on 2026-12-05: "5 = C". Cal accepts it as his exception,
  and `plans/follow-ups/view-pass-end-peak-memory.md` keeps the end-of-pass
  memory. The next official check uses the bar of +2 % on the mean.
- The orchestrator's item 34, Serve shares renders one way: A, by Cal, on
  2026-12-05: "1 = A". A later branch after the merge does it, as
  `plans/follow-ups/serve-head-reads-base-renders.md` says.
- [x] Measure the lead-read variant in one E2B sandbox: four sidecars against
      the core of `2b0010e33`, and one and two sidecars against `main`.
  - Measured on 2026-12-05 with the core of `c1d05afec`, one timed build each,
    against `main` at `218468b1e` and the core of `2b0010e33`. One sidecar:
    547.4 s against 938.5 s, 5 root changes against 104. Two sidecars: 330.7 s
    against 398.4 s, 0 root changes against 4. Four sidecars: 231.8 s against
    223.2 s for `2b0010e33`, with no lead read and no root change. Every tree
    was byte-identical, and every pass made 9,596 renders. The results are in
    `.context/per-view-build-pass/e2b/proof13-results/`.
- [x] Merge the newest `main` right before the SHA. Send the orchestrator one
      SHA, and name the `main` commit that it contains.
  - Sent `c1d05afec` on 2026-12-05. It contains `main` `218468b1e`. The
    orchestrator started its official check at 11:44 UTC.

## Milestone 7: Proof on Conductive with E2B

Depends on: 6, 6b

Cal asked for E2B tests on the Conductive repository. This milestone proves
the change against the bars of the design before the branch goes on.

- [ ] Build `main` and the branch in separate worktrees and target folders,
      with `CARGO_PROFILE_DEV_DEBUG=0` and `CARGO_PROFILE_TEST_DEBUG=0`, as
      `.agents/setup` and CI do. Full debug info fills the disk of this
      computer.
- [ ] Compare a cold Conductive #709 build of both, at head `fa86dd8b1` with
      `--base 9d94cdcc`: the whole static output tree, normalized stdout, and
      stderr. Do the same for `examples/basic` with `--strict`.
- [ ] Count the renders of each side, the shared base documents, and the
      candidate renders again, from a `--debug-timings` build.
- [ ] For own iteration, run at most one E2B sandbox at a time through
      `run_with_secrets` with the secret `e2b_key`. Read the key only from the
      environment, never print it, and stop the sandbox after use. Build each
      core in its own worktree and target folder, and use the npm package
      version that equals the core's `--version`.
- [ ] Send the commit to the orchestrator. It runs the three official pairs
      and the timed build with its harness, against the bars of the design.
- [ ] When a bar fails, stop, and report to Cal and the orchestrator. The
      next milestone waits for their answer.

## Milestone 8: Verification, commit, review, and pull request

Depends on: 1, 2, 3, 4, 5, 6, 6b, 6c, 7

- [ ] Run the targeted tests and the complete gate named in `AGENTS.md`.
- [ ] Commit with Conventional Commits and push the branch.
- [ ] Ask the orchestrator for its official E2B check of the final commit on
      Conductive #709, with the bars of the design.
- [ ] Keep the merge rules of the orchestrator: the pull request contains the
      `main` of that moment, it adds no active plan when it merges, and its
      runtime code equals the commit that the orchestrator checked. Tell the
      orchestrator before any later runtime change.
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

## Post-merge follow-up (non-blocking)

- [ ] Measure a managed Mokly Cloud build of Conductive after a release with
      the pass and a pin bump in Conductive, as the orchestrator's item 15
      plans.
