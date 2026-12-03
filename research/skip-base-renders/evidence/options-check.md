# Options check of items-draft.md (fresh Claude Opus agent, max effort, 2026-12-03)

Summary of its result. The full text is in the orchestrator's conversation. The
orchestrator re-checked every adopted code claim (see ledger).

- Item 1 (skip design): change.
  - Refuted the shared assumption "the key covers every supported input": a
    one-shot build starts the base runtime with empty observed-resource and
    closure stores (crates/mokly-render/src/runtime.rs:161-186, 221-222; called at
    crates/mokly-cli/src/changes_base.rs:164). A file that a JavaScript render
    references is in neither key. Equal keys prove an equal composition
    (crates/mokly-html/src/composition.rs:41-54); the closure, resource bytes,
    closure warnings, and link checks stay side facts
    (crates/mokly-graph/src/session_render.rs:101-109).
  - Refuted "the base capture copies the head view's validation facts": it would
    lose resource changes, base-only before-generation files
    (mokly-comparison-serving.md:88-92), base link failures (line 169), and base
    closure warnings. Replacement: the base takes only the composition and keeps
    its closure work, which moves to the comparison.
  - A: one effort grade (Medium); add 449 stage 2 (base fetch of default-branch
    documents, 449-plan.md:314-320, 492-495).
  - C: its warning fails --strict builds (mokly-runtime.md:103); the sample must
    bypass the render cache.
  - D (Git diff): reverses the decision that rejected edited-file lists as proofs
    (mokly-changes-serving.md:98-99); must cover uncommitted and untracked inputs
    and observed closure files.
  - New option: share sidecar fragments by fragment key (fragments.rs:15-18,
    50-83); covers entry-add PRs; keeps the base composition (~12 ms per view,
    guess).
  - Left out reasons fixed: larger capture bound fails the goal (keeps 4,279 first
    base renders); keeping head documents needs ~1.1 GB (guess); base-after-head
    order breaks mokly-comparison-capture.md:11-15.
- Item 2 (projection): A's guess is a fact (serialize.rs:203-215). New option:
  find input changes in the comparison (comparison_consumer.rs:228); it is the
  structural wider fix. Root question and impact reworded. Left out: counterpart
  filter fails (projection_context.rs:26-39).
- Item 3 (store identity): category Performance (render-store.md:56-57 can mean
  equal store keys); add stage-2 impact; root question reworded; Left out reason
  and decision line range (58-63) corrected.
- Item 4 (routing): B's precedent does not work across sides (base has own
  stores); add a target record only when it differs; use composed link records
  (composition.rs:53), not only MockLink markers; effort Large. New option:
  fragment-level sharing. Left out reason fixed.
- Item 5 (E2B): documented evidence for tier 1 on E2B (cloud-build-runner.md:
  164-168, 179; mokly-base-dependencies.md:14). Recommend asking 463/467 first;
  C's effort Medium. Guess: 463/467 compared store keys.
- No new items. Head re-renders belong to 449 stage 1 and
  plans/follow-ups/head-capture-overflow-renders-twice.md.

# Transcript search (second agent)

- The zero-equal claim is in the workspace 467 orchestrator session
  PN7xsL4LXi07Pp6F3B14m2aIlqkRBa7jKsXCaFm_fUw, full-detail lines ~510-526 and
  ~555-565 (2026-12-02, ~02:06-02:20 UTC): "no head read was served from the
  render cache after the before read of the same route. So no route has the same
  document key on both sides".
- Method: a scratch patch on core 08d1344de (main 41d89192c, 0.24.0) rendered
  the head document after each before render in write_before; counts read from
  --debug-timings logs. No key dump, no direct key comparison. Tier not recorded
  (guess: tier 1). Workspace 463 makes no such claim.
- Orchestrator check: no key-related file changed between 41d89192c and
  56c586ed0; run2 shows cross-side cache hits for equal keys (0 head renders for
  1,579 equal-key views in compare-views, while all 2,106 moved-key views
  rendered on the head).
