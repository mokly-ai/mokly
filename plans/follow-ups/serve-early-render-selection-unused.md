# The Serve early-render selection has no effect

- **Severity:** Low. **Effort:** Small. **Confidence:** Medium. **Harder later:** No.
- **Kind:** Fix after merge.
- **Added:** 2026-12-02, from the round 2 check of finding 9 in the review of
  the branch `calummoore/conductive-captures-at-full-cpu-75ve`. It was a new
  problem inside the scope, and no review round followed it.
- **Location:** `crates/mokly-cli/src/render_runtime.rs:145-148` and
  `crates/mokly-cli/src/serve_capture_workers.rs:32`.
- **Reason:** The branch used its last fix round on findings 8, 9, and 11. The
  value that this item names is the same in both places, so nothing breaks
  until they differ.

- **Terms:**
  - **Early render:** a render of a base view that starts before the base
    capture reaches that view.
  - **`EarlyRenderThreads`:** the field of `CaptureWorkers` that selects
    whether early renders share the capture pool (`Shared`) or get a
    short-lived pool of their own (`Own`).
- **Background:**
  - `Services::with_profile` wraps the render workers of every command in
    `CaptureWorkers`, and it selects `Own` for `build` and `publish` and
    `Shared` for Serve.
  - A Serve classification wraps those workers again, in
    `serve_capture_workers::workers`, with a fixed `Shared`. The graph's
    `prefetch_tasks` asks the outer wrapper for the workers of each batch, so
    the outer value decides. The eager path adopts the same wrapped workers.
  - The command profile tests check Serve's early renders through
    `serve_capture_workers::workers`, where the value takes effect.
- **Problem:** The Serve arm of the selection in `Services::with_profile` does
  not decide any early render, so a change to it changes nothing, and a reader
  can think that it does.
- **Impact if no action:** A later change of Serve's early-render threads can
  edit the wrong place and see no effect.
- **Root question:** How does each command set the threads of its early renders
  in exactly one place?
- **Options:**
  - **A.** Keep the code, and say in `crates/mokly-cli/README.md` that a Serve
    classification sets its own early-render threads in
    `serve_capture_workers.rs`, and that the Serve arm of `with_profile` only
    keeps the default. Effort: Small.
  - **B.** Remove the early-render choice from the Serve composition: give
    `with_profile` the `CaptureWorkers` selection only for the one-shot
    profile, and let `serve_capture_workers.rs` stay the only place that sets
    Serve's value. First check that no Serve path starts early renders on the
    outer workers. Effort: Small.
- **Left out:** A test that the Serve arm has no effect, because a test of an
  unused value protects nothing.
- **Wider fix:** B. Each command then has one place that sets the value.
- **Previous examples:** None found.
- **Related:**
  - `plans/follow-ups/scheduler-defaults-hide-missing-forwards.md`: a weak
    link, the same code. The Background here relies on the `prefetch_tasks`
    default, which asks the outer wrapper for the workers of each batch.
    Option B of that item gives `CaptureWorkers` an explicit `prefetch_tasks`
    body in place of that default, so the branch that lands second checks
    that fact again. Neither item waits for the other.
- **Recommendation:** B. It removes the setting that has no effect, so the
  next change edits the right place.
- **Action:** fix after merge, apply B, because the two values agree today and
  the change needs a check of every Serve path that starts early renders.
