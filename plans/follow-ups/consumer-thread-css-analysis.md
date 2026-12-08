# One consumer thread runs every CSS analysis

- **Severity:** Medium. **Effort:** Large. **Confidence:** High. **Harder later:** No.
- **Kind:** Fix after merge.
- **Added:** 2026-12-07, from branch `calummoore/build-memory-when-most-views-are-added-i4cl`, item 4 of its research report on build memory when most views are added.
- **Location:**
  - `crates/mokly-graph/src/comparison_stream.rs:65`, where `parallel` calls `consumer.consume(index)` on the calling thread, in stream order.
  - `crates/mokly-compare/src/comparison_pipeline.rs:118`, where `consume_view` gives each prepared view to the consumer.
  - `crates/mokly-compare/src/comparison_consumer.rs:52-245`, `Consumer::consume`, with `comparison_resources::evidence` at line 80, `owned_styles::compare` at line 123, `inline_styles::compare` at line 150, and `observation::merge` at line 167.
  - `crates/mokly-compare/src/comparison_views.rs:119`, the doc comment "Keep entry outputs and every memo call in pairing and view order."
- **Reason:** On 2026-12-07 the performance orchestrator, for Cal, chose option A for a later branch, after the memory changes of the branch that adds this item merge, so that A gets its own measurement.

- **Terms:**
  - **View pass:** the flow of a `mokly build` or `mokly publish` with Changes, under `docs/protocol/mokly-build-pass.md`. Pass threads read and prepare the views of a sliding window in parallel.
  - **Consumer:** the calling thread of the view pass. It takes each prepared view in stream order and compares it.
  - **CSS analysis:** the rule diff of each stylesheet of a view against its base, the matching of each changed rule against the composed document, and the rule observations that the closing comparison reduces to the rule evidence of the entry details.
  - **Added view:** a head view with no base view. Every rule of every stylesheet that the view reaches is a changed rule.
  - **Resource memo:** `Memo` in `crates/mokly-compare/src/resource_memo.rs`, the cache of the resource bytes, equality facts, and rule diffs of one comparison.
- **Background:**
  - The pass threads read both sides of each view and build its resource lists and its parsed element trees. For an entry that did not move, they also compare its document content.
  - `comparison_stream::parallel` calls `consume` on the calling thread. So the consumer runs the CSS analysis of every view on one thread. It also compares the document content of a moved entry, at `comparison_consumer.rs:98-115`.
  - For an added view, the consumer matches every rule of every stylesheet that the view reaches.
  - The branch that adds this item changes `attribution::observe_owned` so that it keeps only the selectors that match or are unresolved, plus one marker rule. The matching of every rule stays on the consumer.
  - A fix touches these rules of the code. Preparation works "without resource memo or parsed CSS access" (`comparison_preparation.rs:1`). The consumer owns the "ordered memo, CSS, proof, state, and usage work" (`comparison_consumer.rs:1`). The memo holds one `Mutex<MemoState>` (`resource_memo.rs:66-70`).
  - The `ResourceWork` totals of the memo (`resource_memo.rs:19-34`), which `comparison_closing.rs:169` reads, must equal those of a one-thread comparison since commit `86b7d5765`. Serve records the memo calls of each view through `RecordingMemo` (`reuse_memo.rs`) and one `Recorder` for each view (`reuse_reads.rs`), which `consume_view` sets up at `comparison_pipeline.rs:96-112`. The consumer merges in stream order at `comparison_consumer.rs:73-75` and `:191-240`, and at `comparison_pipeline.rs:114-134`.
- **Problem:** A build of Conductive #709 with 6,868 added views, on `main` at `dd92c9bca` on a 4-vCPU machine, spent 122.7 s in the timing span `review.css-analysis` during a view pass of about 148 s. That span wraps only `comparison_resources::evidence`, so the owned-style and inline-style comparisons of the same thread come on top. In a #709 build whose base is its own head, with no added view, the span took 44.5 s of a 374 s pass.
- **Impact if no action:** A build with many added views, such as the first pull request that adds Mokly to a repository, keeps a view pass that one core bounds while the render processes wait. Cal's goal of 2026-12-01 gets less margin: a cloud pull-request build of Conductive under 5 minutes in the E2B template `mokly-build-v11`, with 4 vCPU and 8 GiB.
- **Root question:** How does a build with many added views keep its view pass from being bound by one core, with the same rule evidence?
- **Options:**
  - **A.** Move the rule diff, the matching, and the observation of each view into the slot preparation on the pass threads. Keep only the merges in stream order on the consumer. This changes the preparation rule and the memo order rule. The parallel memo calls share one lock. The `ResourceWork` totals and Serve's recording must stay equal to those of a one-thread comparison. Effort: Large, because it moves memo work out of the ordered consumer, in code that Serve shares, and it needs a byte proof on #709.
  - **B.** Keep the memo calls `equal`, `diff`, and `read` on the consumer, in stream order. Send only the matching and the observation of each view to the pool, with its rule diffs and element trees. Merge each result in stream order. This keeps the memo rule, the `ResourceWork` totals, and Serve's recording. The consumer still runs the memo calls, which the memo mostly serves from its cache. Effort: Medium, because it adds one ordered hand-off for each view, in `mokly-compare` only.
  - **C.** Skip the CSS analysis of added views. This changes the rule evidence of added views in the entry details, and the rows "Added or removed view" and "Added stylesheet" of `docs/protocol/mokly-css-attribution-rules.md`, so Cal decides. Effort: Medium.
- **Left out:** Only making the analysis cheaper on the consumer: the prune of the branch that adds this item cuts allocations, but the matching of every rule stays on one thread, so it fails the goal.
- **Wider fix:** A, because it moves every part of the CSS analysis of every view kind off the consumer. B moves the larger part.
- **Previous examples:**
  - Commit `86b7d5765` (#296, 2026-11-17) moved view preparation to the pool and kept the comparison on the calling thread.
  - Commit `5a8de4f2c` (#654, 2026-12-02) moved the preparation of uncaptured views to workers. Its message says that the calling thread kept about one CPU busy on #709.
  - Commits `8e8f6a8ed` (#652) and `1de574856` (#744) moved work of each entry to the render workers.
- **Related:**
  - `plans/follow-ups/comparison-reads-bypass-side-permits.md` covers the same consumer step: the resource reads of the CSS evidence take no read permit. A and B move work off the consumer, so the two fixes should agree on where those reads take their permits.
  - `plans/follow-ups/page-write-window-head-of-line.md` shares the ordered stream at `crates/mokly-graph/src/comparison_stream.rs:38-66`. A slow consumer holds the window in the same way.
  - `plans/follow-ups/ordered-results-helper.md` shares the ordered stream and the slot store of `crates/mokly-compare/src/comparison_slots.rs`, which A fills with CSS results.
  - `plans/follow-ups/ordered-stream-jobs-skip-cancel-check.md` shares the slot jobs of the ordered stream, which run the CSS analysis under A.
  - `plans/follow-ups/css-evidence-skips-frame-documents.md`, `plans/follow-ups/srcdoc-frames-pair-by-element-number.md`, and `plans/follow-ups/mixed-case-public-html.md` change `comparison_resources::evidence`, which A and B move.
  - `plans/follow-ups/one-sided-ignore-region-leaves-css-matching.md` shares the CSS matching of one-sided views in `owned_styles.rs` and `inline_styles.rs`. An added view is one-sided.
  - `plans/follow-ups/view-pass-cloud-build-time.md` measures the same Conductive build time on `mokly-build-v11`.
- **Recommendation:** A, because the performance orchestrator chose it on 2026-12-07. B keeps the memo order rule with less change, so the later branch brings B to the user before it starts.
- **Action:** fix after merge, apply A, because the performance orchestrator chose A on 2026-12-07, for a later branch with its own measurement after the memory changes merge.

Measurement method of the numbers above: Conductive #709 is pull request #709 of `Firna-AI/conductive`, a large Mokly catalogue that the team uses to measure build time. The build ran at `fa86dd8b1` with `mokly build --config mokly.config.json --base 1b50a5d43~1 --debug-timings` and four render processes. `1b50a5d43~1` is `641a12f43`, the commit before Conductive added its Mokly configuration. The baseline used `--base fa86dd8b1`. `--debug-timings` writes timing JSON to standard error. The time is the sum of the `durationMs` of the core `review.css-analysis` end records. These spans do not overlap, because `evidence` has one caller, on the consumer thread, at `comparison_consumer.rs:80`. The span row of `docs/protocol/mokly-timings.md:67` says that the span covers one changed stylesheet and one document pair, but the code wraps one whole `evidence` call for each view. Cal is the maintainer of Mokly. The performance orchestrator is the agent session that runs the official measurements and the merges of the performance work for Cal.
