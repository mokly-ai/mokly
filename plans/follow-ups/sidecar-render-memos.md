# Sidecars validate equal props again each render

- **Severity:** Low. **Effort:** Medium. **Confidence:** Medium. **Harder later:** No.
- **Kind:** Needs decision.
- **Added:** 2026-12-02, from option H of decision 1 of the plan of branch
  `calummoore/conductive-cheaper-sidecar-renders-63nf`. On 2026-12-02 Cal
  chose option B for that branch and asked to record H as a later gain that
  waits for a separate decision.
- **Location:** `packages/mokly/src/authoring/components.ts:73`, the
  `validatePropValues` call of each component instance, and
  `packages/mokly/src/authoring/usage.ts:108-140`, `invocationSource`.
  The component wrapper and the Storybook use at
  `packages/mokly/src/sidecar/story-use-instance.ts:125-130` share the
  `sourcePaths` map from `packages/mokly/src/sidecar/render-session.ts:73`.
- **Reason:** A memo keeps state across renders, and the task of the branch
  above excluded a store or a cache of render results across views. Only the
  user can say whether such a memo falls under that exclusion.

- **Source:** Design.
- **Category:** Performance.
- **Terms:**
  - **Sidecar:** the Node process under `packages/mokly/src/sidecar` that
    bundles, evaluates, and renders the JavaScript entries.
  - **Props digest:** the SHA-256 of the canonical encoding of an instance's
    props, which `encodeProps` in `packages/mokly/src/authoring/data.ts`
    computes.
  - **Memo:** a bounded map of one sidecar process from an input to the
    result of a pure check of that input.
- **Background:**
  - Each component instance validates its props against the schema of its
    definition with `validatePropValues` of `@mokly/viewer/data`. The check
    reads the props and changes nothing.
  - Each instance also turns the JSX source of its invocation into a
    repository path with `invocationSource`. The result depends only on the
    file name, the line, the column, and the roots of the render.
  - Measured on 2026-12-02 on Conductive PR #709 after the change of the
    branch above: a replay of 500 recorded screen renders took 10.4 s of
    busy CPU. Prop validation took 0.4 s of it, and the invocation sources
    0.1 s.
  - A Conductive build renders the same components with the same props many
    times: in four views of each entry, and in the head and the base trees.
  - Since branch `calummoore/conductive-sidecar-render-later-gains-2xfa`, each
    render keeps one invocation-source result for each file name, in
    `sourcePaths` of the render session. So a memo across renders saves only
    the first resolution of each file in each render.
- **Problem:** Each render validates props and resolves invocation sources
  again, also for an input that the same sidecar already checked.
- **Impact if no action:** About 5% of the busy CPU of each sidecar stays on
  checks of inputs that it already checked.
- **Root question:** May a sidecar keep the results of pure per-value checks
  across renders, within the memory rules?
- **Options:**
  - **A.** Keep one invocation-source result for each file name within one
    render only. It keeps no state across renders, and it gains about 1%.
    Branch `calummoore/conductive-sidecar-render-later-gains-2xfa` applied it
    on 2026-12-02. Effort: Small.
  - **B.** Keep bounded memos across the renders of one sidecar: the
    validation verdict keyed by the schema and the props digest, and the
    invocation-source path keyed by the file name. The props digest must
    come before the validation. It gains about 5%. Effort: Medium.
  - **C.** Keep no memo. Effort: Small.
- **Left out:** A memo of render results: the remote render cache plan owns
  every store or cache of render results.
- **Wider fix:** None. This is a cost, not a defect class.
- **Previous examples:** The export-name cache of `describe` in
  `packages/mokly/src/sidecar/export-name-cache.ts` is a bounded memo of one
  sidecar process.
- **Related:**
  - `plans/follow-ups/sidecar-render-later-gains.md` holds the style `Scope`
    element, the other later gain of the same plan that waits for a decision.
  - `plans/follow-ups/builds-write-source-paths-readers-reject.md` also covers
    `invocationSource`, which applies the sidecar's copy of the source path
    rule. Its option C would allow a colon within a path segment. The memo
    from A already stores path results within each render. B would store
    them across renders. Both would use the new path rule. The two items
    can proceed independently.
  - `plans/follow-ups/storybook-merge-small-costs.md`: its option B adds a
    memo of `normalizeName` results for the whole sidecar process, a memo
    that keeps state across renders. So that option waits for the answer
    here.
- **Recommendation:** B, when the user confirms that a memo of a check is
  not a cache of render results. Otherwise C, because A is already in place.
- **Action:** ask the user, because the task excluded caches across views,
  and only the user can say whether a memo of a check is one.
