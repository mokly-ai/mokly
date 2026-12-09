# Upgrade guide overstates per-component providers

- **Severity:** Low. **Effort:** Small. **Confidence:** Medium. **Harder later:** No.
- **Kind:** Fix after merge.
- **Added:** 2026-11-17, from the gap list `plans/follow-ups/mokly-upstream-gaps-to-file.md`, which the Mokly 0.18.0 upgrade of the cloud wrote on 2026-11-02 on the branch `calummoore/mokly-cli-upgrade`. The move of Mokly Cloud into this repository split that list into items.
- **Location:** `docs/guides/start/upgrade.md:123-124`, `docs/protocol/mokly-rendering.md:64-74` ([Renderer Module](../../docs/protocol/mokly-rendering.md#renderer-module): "The optional `renderer` field of a part ..."), `packages/mokly/src/authoring/components.ts:97-110`, and `packages/mokly/src/authoring/usage.ts:83-98`.
- **Reason:** The fix is a guide change outside the scope of the change that moved Mokly Cloud into this repository.

- **Source:** Review.
- **Category:** Docs or spec.
- **Terms:**
  - **Renderer:** the consumer module that the `renderer` field of a configuration part names. The sidecar calls it around each React screen render and each React component render of that part, as `docs/protocol/mokly-rendering.md:64-74` ([Renderer Module](../../docs/protocol/mokly-rendering.md#renderer-module): "The optional `renderer` field of a part ...") states.
- **Background:**
  - `renderScreen` renders a React screen, and `renderComponent` renders one React component instance, as `docs/protocol/mokly-rendering.md:20-22` ([Rendering Boundary](../../docs/protocol/mokly-rendering.md#rendering-boundary): "JavaScript runs only in the sidecar: `renderScreen` ...") states. The renderer wraps each of these renders.
  - A registered component inside a React screen renders inline, in the React tree of the screen. Its instance wrapper passes the adapter at `packages/mokly/src/authoring/components.ts:97-110`. It renders the adapter between its markers at `packages/mokly/src/authoring/usage.ts:83-98`. So it shares the providers of the screen's renderer.
  - A component's own page and a component in an HTML screen render through `renderComponent`, inside the renderer of the component's own part.
  - `docs/guides/start/upgrade.md:123-124` says: "Each component render sets up its own providers, so pass values such as a palette through declared component props." The guides ship with the npm package.
  - The Mokly 0.18.0 upgrade of the cloud found this difference.
- **Problem:** The guide says that each component render sets up its own providers, but a component inside a React screen shares the providers of the screen.
- **Impact if no action:** An author can read a context value that only the screen supplies, and then see another result on the component's own page.
- **Root question:** What does the upgrade guide tell authors about the providers around a component render?
- **Options:**
  - **A.** Rewrite the sentence. A component's own page and a component in an HTML screen render inside their own renderer, and a component inside a React screen shares the providers of the screen. Keep the advice to pass values such as a palette through declared props, so that every page of the component gets them. Effort: Small.
  - **B.** Give each registered component inside a React screen its own renderer. It changes the rendered output and the Changes of every React screen with components. Effort: Large.
- **Left out:** Remove the sentence. Authors then lose the advice to pass shared values through props.
- **Wider fix:** None. `docs/protocol/mokly-rendering.md:64-74` ([Renderer Module](../../docs/protocol/mokly-rendering.md#renderer-module): "The optional `renderer` field of a part ...") already names the renders that the renderer wraps. Commit `082a2b99b` of the configuration parts change, of 2026-12-03, also added the sentence that a component that a React screen renders through its `Component` member renders inside the render of that screen.
- **Previous examples:** None found.
- **Related:** `plans/follow-ups/upgrade-guide-frame-wire-version-mismatch.md`: the same file and the same kind of fix, a sentence of `docs/guides/start/upgrade.md` that needs a correction. One guide change can carry both. [upgrade-guide-calls-every-story-a-variant.md](./upgrade-guide-calls-every-story-a-variant.md): the same file and the same kind of fix, the Storybook bullet at `docs/guides/start/upgrade.md:86-87`. One branch can fix both. Neither fix waits for the other. [upgrade-guide-passes-300-lines.md](./upgrade-guide-passes-300-lines.md): the same file. Its option B moves the Rust core sections, with `:109-110` and `:86-87` that this item cites, to a new guide. The branch that lands second updates the path and the lines. Neither item waits for the other. [upgrade-steps-name-no-removed-fields.md](./upgrade-steps-name-no-removed-fields.md): a weak link, the same file. That item asks how each upgrade step names every field that a release removes. Neither item waits for the other.
- **Recommendation:** A. The guide then matches the code and the protocol, and it keeps the advice.
- **Action:** fix after merge, apply A, because the guide contradicts the code and the fix is outside the scope of the change that found it.
