# Story renders keep released generations reachable

- **Severity:** Low. **Effort:** Medium. **Confidence:** High. **Harder later:** No.
- **Kind:** Fix after merge.
- **Added:** 2026-12-01, from the branch `calummoore/mokly-storybook-integration`, Milestone 38 review round 1 of `plans/storybook-support.md`, the two new problems of the check of finding 307, with option D of that check. The branch applied option C of the same check on 2026-12-01.
- **Location:** `packages/mokly/src/sidecar/story-render.ts:75-108`, the `renderStoredStory` function, `:110-153`, the `prepareStory` function, which captures the prepared story context and calls the story function at lines 146-149, `packages/mokly/src/sidecar/story-reader.ts:86-88`, the `setProject` function, which calls `setProjectAnnotations`, `:116-141`, the `compose` function, and `packages/mokly/src/sidecar/story-setup.ts:27-69`, the active setup record and `setupStories`.
- **Reason:** The leak costs memory only until the pool recycles the process, and it gives no wrong output.

- **Source:** Review.
- **Category:** Performance.
- **Terms:**
  - **Sidecar:** the Node process that reads and renders the stories for
    Mokly's Rust core. A pool runs several sidecars.
  - **Generation:** a compiled and evaluated copy of the catalogue
    JavaScript that a sidecar holds. A released generation should become
    free for garbage collection.
  - **Hooks context:** the `hooks` object of a prepared Storybook story
    context. Storybook's decorator hooks keep their state in it.
  - **Addons channel:** the event channel of Storybook's preview, in
    `globalThis.__STORYBOOK_ADDONS_CHANNEL__`.
  - **Project annotations:** the composed settings of a preview file, which
    Storybook's `setProjectAnnotations` keeps in
    `globalThis.globalProjectAnnotations`.
- **Background:**
  - The section "Sampling And Recycling" of
    `docs/protocol/mokly-sidecar-memory.md` recycles a sidecar after 500
    renders, or when its resident memory passes 1 GiB.
  - The section "Setup Before Render" of
    `docs/protocol/mokly-storybook-setup.md` keeps at most one active
    `beforeAll` setup in a sidecar. The release of a generation runs no
    cleanup.
  - Storybook 10.6.2 wraps each story function and decorator with
    `applyHooks`. After each render, it calls `hooks.addRenderListeners()`,
    which adds one `STORY_RENDERED` listener for that hooks context to the
    addons channel. Only a `STORY_RENDERED` event with the ID of the story,
    or `hooks.clean()`, removes it. See
    `node_modules/storybook/dist/_browser-chunks/chunk-M6YZR3ZW.js:107-136`
    and `:153-170` in that version.
  - Mokly never emits `STORY_RENDERED`, and it never calls `hooks.clean()`.
  - Storybook's `setProjectAnnotations` writes the composed annotations to
    `globalThis.globalProjectAnnotations`, at `chunk-M6YZR3ZW.js:1077-1083`.
    Mokly calls it through `setProject`: once when it reads the stories of a
    file, at `story-reader.ts:88`, and again for each render-time
    composition, at `:156`.
  - `compose` passes no project annotations to `composeStory`, at
    `story-reader.ts:132-137`. So each composition reads the global, and a
    restore must come after `composeStory` returns.
  - The check of 2026-12-01 found four holders that keep a released
    generation reachable. The active setup record held the generation
    itself. It also held Storybook's combined `beforeAll` cleanup, a closure
    that keeps the hook list, with the heap path cleanup, `hooks`,
    `beforeAll`, `moklyStory`, and the generation of `StoryUses`. The other
    two holders are the listeners and the global annotations below.
  - On 2026-12-01 the branch applied option C of that check, which removes
    the first two holders. The active setup record keeps a weak reference to
    its generation, its folder, and only the cleanups that the hooks
    returned.
- **Problem:**
  - Each story render leaves one `STORY_RENDERED` listener on the addons
    channel. The listener keeps its hooks context, which keeps the story
    context and the generation that rendered it.
  - A probe of 2026-12-01 on Node 24.22.1 with `--expose-gc`, `WeakRef`,
    and a heap snapshot counted 5, 8, and 10 listeners after 5, 3, and 2
    renders. Every released generation that rendered a story stayed
    reachable.
  - `globalThis.globalProjectAnnotations` keeps the annotations of the last
    composed preview. So that generation stays reachable after its release,
    until the next composition.
  - So the fix of the active setup record frees no memory while these two
    holders keep the generation.
- **Impact if no action:** A Serve sidecar keeps every generation that
  rendered a story, until the pool recycles it at 500 renders or 1 GiB. Its
  memory grows with each edit, and memory recycles come earlier.
- **Root question:** How can a released generation become free for garbage
  collection while its `beforeAll` setup stays active until the next switch?
- **Options:**
  - **A.** Keep a weak reference to the generation, and keep the cleanup
    callback apart. C holds A. Effort: Small.
  - **B.** Give each generation object its own setup token, and keep only
    the token, the folder, and the callback in the active record. Effort:
    Small.
  - **C.** Build A into the cleanup capture of the active setup record. The
    branch applied C on 2026-12-01. C alone frees nothing while the two
    holders of the problem stay. Effort: Small.
  - **D.** C, and release Storybook's process-wide state:
    - Call `hooks.clean()` on the prepared context after each story render,
      in the same path that runs the render cleanups.
    - Restore `globalThis.globalProjectAnnotations` to its earlier value
      after each composition. First check that `load()` and the render read
      no project annotations from the global after the composition.
    - Prove the fix once with a heap probe, as the check did, and save its
      output under `.context/`. A garbage-collection check is a performance
      run, which never gets a test under the `testing` skill.
    - Effort: Medium.
  - **E.** Recycle a sidecar when its last held generation is released and
    it has rendered a story. This changes the recycle rule of
    `docs/protocol/mokly-sidecar-memory.md`, so it needs the user. Effort:
    Medium.
  - **F.** Give bundle code no strong reference to its generation. The
    compiled JSX module source sets `moklyStory` to `runtime.storyUses`, and
    `StoryUses` keeps the generation, at
    `packages/mokly/src/sidecar/story-use.ts:54`. Effort: Medium.
  - **G.** Run the cleanup of the active setup when the sidecar releases its
    generation, and then drop the record. This changes the rule of
    `docs/protocol/mokly-storybook-setup.md` that the release of a
    generation runs no cleanup, so it needs the user. Effort: Medium.
- **Left out:**
  - Clear the setup at release without its cleanup. It breaks the rule that
    the cleanup of the active setup runs before the next setup.
  - A garbage-collection hook that runs the cleanup. The decision of the
    setup page that the release runs no cleanup rejected it.
  - A test that checks garbage collection. It is a performance run, which
    never gets a test.
- **Wider fix:** F. With no strong reference from bundle code, no kept
  closure of a bundle can keep its whole generation. D removes the two
  holders that the probe found.
- **Previous examples:** Commit `2ca577425` separated the retained compiled
  recipes from released generations.
- **Related:**
  - [storybook-setup-failure-process-replacement.md](./storybook-setup-failure-process-replacement.md):
    the same setup record in `story-setup.ts`. That item changes the process
    lifetime after a setup error. Neither item waits for the other.
  - [storybook-setup-before-describe.md](./storybook-setup-before-describe.md):
    the same code, `prepareStory` and `setupStories`. Its option C runs the
    setup before `describe`, which calls `setProject` at
    `story-reader.ts:88`, where D here restores the global. Neither item
    waits for the other.
  - [repeat-bundle-resets-story-setup.md](./repeat-bundle-resets-story-setup.md):
    the same setup record. It records a defect of the identity check at
    `story-setup.ts:43-47`. Option B here keys the setup by a token of each
    generation object, so B would keep that defect. C keeps the same object
    identity check. Neither item waits for the other.
  - [storybook-listing-composition-failures.md](./storybook-listing-composition-failures.md):
    a weak link, the same composition path at `story-reader.ts:142-161`.
    That item decides how a composition error while Mokly reads the stories
    of a file fails. D here restores the global after each composition on
    that path.
  - [storybook-renderer-defaults-composition.md](./storybook-renderer-defaults-composition.md):
    a weak link, the same `setProject` call at `story-reader.ts:86-87`. Its
    option A changes the default annotations that the call composes for a
    `definePreview` preview, and D here restores the global that the call
    writes. Neither item waits for the other.
- **Recommendation:** D. It removes both holders that the probe found, so
  the fix of the setup record can free the generation. F best protects the
  codebase.
- **Action:** fix after merge, apply D, because the leak costs memory only
  until the pool recycles the process, and the fix costs the same after the
  merge.
