# The JSX shim repeats work for each element

- **Severity:** Low. **Effort:** Small. **Confidence:** Medium. **Harder later:** No.
- **Kind:** Outside the scope.
- **Added:** 2026-12-02, from the options check of decision 1 of the plan of branch `calummoore/conductive-sidecar-render-later-gains-2xfa`.
- **Location:** `packages/mokly/src/sidecar/jsx-module-source.ts:30-42` and
  `:48-66`, the `jsxDEV`, `locate`, and `record` functions in the JSX shim.
  `packages/mokly/src/sidecar/plugins.ts:143-159` and
  `packages/mokly/src/sidecar/vite-plugin.ts:166-179` load this shim.
- **Reason:** The change of that branch keeps to the options of `plans/follow-ups/sidecar-render-later-gains.md`, and a change of the shim changes the compiled bundle text of every generation.

- **Source:** Review.
- **Category:** Performance.
- **Terms:**
  - **JSX shim:** the module that the sidecar's bundle plugins write for the JSX runtime. Its `jsxDEV` forwards each element to the consumer's JSX runtime and gives Mokly component wrappers the call site as `__moklySource`.
  - **Replay:** a run of the recorded render requests of one Conductive sidecar in one process, which times each render and hashes each response frame.
- **Background:**
  - The catalogue bundle calls `jsxDEV` once for each JSX element of each render.
  - For each element with a type, `record` evaluates `type[Symbol.for("mokly.component")]`, which looks the key up in the global symbol registry.
  - When the shim records story uses or wraps an installed `jsxDEV`, its `jsxDEV` resolves each source file name against the configuration directory with `path.resolve`. In the other shim, only `record` resolves it, for a Mokly component, since commit `2772ccd6a`. For a Mokly component, `record` copies the props to add the call site.
  - Measured on 2026-12-02 on Conductive PR #709 (`fa86dd8b1`) with `main` at `3205652bf`: a replay of 4,133 render requests of one sidecar took 152 s of busy CPU. `jsxDEV` took 1.2 s of it as self time, 0.8%.
- **Problem:** The shim repeats a registry lookup for each element and a path resolution for each component element, although both give the same value within a generation.
- **Impact if no action:** About 0.8% of each sidecar render stays on work that does not change the output.
- **Root question:** How can the JSX shim give the same props to each element with less work for each element?
- **Options:**
  - **A.** Change nothing. Effort: Small.
  - **B.** Hoist `Symbol.for("mokly.component")` to a constant of the shim module. The compiled bundle text of every generation changes once, so the recipe identities of one build change. Effort: Small.
  - **C.** B, and pass the raw call site to the wrapper, which resolves the file name with the per-render source paths of the sidecar. The wrapper's input changes shape, so its tests change. Effort: Medium.
- **Left out:** A change of the JSX development mode: it waits for a decision of Cal.
- **Wider fix:** None. This is a cost, not a defect class.
- **Previous examples:** None found.
- **Related:** `plans/follow-ups/storybook-merge-small-costs.md`: other per-render costs of the same sidecar render path; both items can land in one sidecar change.
- **Recommendation:** B. It removes the repeated registry lookup with a one-line change and no change of the wrapper's input.
- **Action:** fix after merge, apply B, because the branch that found it keeps to the options of its follow-up item.
