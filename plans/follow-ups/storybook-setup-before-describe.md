# Story description runs before the `beforeAll` setup

- **Severity:** High. **Likelihood:** Rare. **Effort:** Medium. **Confidence:** High. **Harder later:** No.
- **Kind:** Needs decision.
- **Added:** 2026-12-01, from the branch `calummoore/mokly-storybook-integration`, Milestone 38 review round 1 of `plans/storybook-support.md`, finding 303, with the two new problems of its check and the new problem of the check of finding 301.
- **Location:** `packages/mokly/src/sidecar/describe.ts:207-218`, the loop that describes each stories file. `packages/mokly/src/sidecar/stories.ts:56-85`, in the `describeStoryFile` function, which stores the data keys of each story at line 84, and `:140-168`, the `storyProps` function. `packages/mokly/src/sidecar/story-reader.ts:67`, where `readStories` finds the folder, `:144`, where it composes each story for `describe`, and `:169`, where it reads the hooks with `previewSetupHooks`. `packages/mokly/src/sidecar/story-render.ts:110-153`, the `prepareStory` function, which runs `setupStories` at line 118 and removes the omitted data keys at lines 123-125. `packages/mokly/src/sidecar/story-setup.ts:35-68`, the `setupStories` function. `packages/mokly/src/sidecar/README.md:77-95` and `:141-153`, the entries of `story-reader.ts` and `story-render.ts`. `docs/protocol/mokly-storybook.md:98-111`, section "The Entry And Its Variants", and `:116-139`, section "Args And Props". `docs/protocol/mokly-storybook-setup.md:11-16` and `:40-47`, section "Setup Before Render". `docs/guides/authoring/storybook.md`, section "Loaders and hooks".
- **Reason:** On 2026-11-30 the user chose to decide every open follow-up item after the Storybook branch `calummoore/mokly-storybook-integration` merges into `main`. The recommended option C runs the setup at `describe`, which the setup page sentence states but the code never did, and it needs a new rule for a hook error at `describe`, while the fallback B renders other args than Storybook shows.

- **Source:** Review.
- **Category:** Product bug.
- **Terms:**
  - **`beforeAll` hook:** a Storybook preview hook that sets up shared state
    once for the stories of a preview, before Storybook prepares a story.
  - **Data args:** the plain data args of a story, which Mokly exposes as
    props. The section "Args And Props" of `docs/protocol/mokly-storybook.md`
    classifies them by the composed argTypes.
  - **`describe`:** the sidecar request that lists every included story of
    a generation, with its saved props and its controls.
  - **Composition:** Storybook's step that combines a story with the settings
    of its file and its preview.
- **Background:**
  - `describe` collects the data args of each story as its saved props,
    through `storyProps` at `stories.ts:140-168`. It stores the keys of those
    props for the render, at line 84.
  - Each story render makes the preview's `beforeAll` setup active, composes
    the story again, and removes each stored key that the request leaves
    out, at `story-render.ts:118-125`.
  - The rule of `docs/protocol/mokly-storybook.md:101-104`: each story renders
    with its own non-data args and exactly the data props of its render
    request. A design call of 2026-11-23 in the Storybook support plan gives
    this rule. It reads two user choices of 2026-11-06 as a need that each
    story renders as in Storybook: the first story in source order is the
    parent page, and Mokly follows the composed argTypes of each story.
  - `describe` composes the stories with no setup, or under a setup that an
    earlier render left active, at `describe.ts:207-218`. Only
    `prepareStory` calls `setupStories`.
  - `readStories` reads the folder at `story-reader.ts:67`, composes each
    story for `describe` at line 144, and reads the hooks with
    `previewSetupHooks` only after that, at line 169.
  - The setup page says: "Before the sidecar composes a story, it makes the
    setup of the story's generation and folder active", at
    `docs/protocol/mokly-storybook-setup.md:42-44`. The page names no
    exception for `describe`, and it gives no rule for a hook error there.
  - Storybook's own preview runs its `beforeAll` hook before it loads the
    story index and prepares any story.
  - Since the commit `fix(sidecar): compose eligible stories individually` of
    2026-12-01, `readStories` composes each included story on its own. One
    composition path for each story serves the description and the render.
- **Problem:**
  - The render removes omitted keys by the list from `describe`. In a probe
    with Storybook 10.6.2, an args enhancer added a data key after the
    `beforeAll` hook, and a request with `{}` rendered that value.
  - In the reverse case, a key changed from plain data to a React element
    after the setup. The render then removed the element.
  - `describe` reads each story's args before the setup. An arg whose value
    depends on the setup goes into the saved props with its value from
    before the setup. A probe gave `greeting: "greeting.key"` at `describe`
    and `"Hello"` after the setup.
  - `describe` composes under whatever setup the process left active, which
    can belong to an earlier generation. So the described props can depend
    on which sidecar describes.
  - The setup page sentence at lines 42-44 says that the setup is active
    before each composition, but `describe` composes with no setup.
- **Screenshot:** In Browse, open the Props preview after clearing the
  affected value, and box the output that still shows the value from the
  setup.
- **Impact if no action:** Saved and edited views can show values that their
  props do not hold, or lose content that the story supplies. The saved
  props can differ from Storybook's controls and between two sidecars.
- **Root question:** How do the description and the render compose a story
  under the same `beforeAll` setup, so that its props, its controls, and its
  rendered args agree, as in Storybook?
- **Options:**
  - **A.** Compute the data keys again from the fresh story right before
    Mokly applies the request. Share the classification with `describe`.
    Cost: the saved props still come from a story without the setup, so a
    saved view drops a value that Storybook shows. Effort: Small.
  - **B.** Split the args of each composed story once. Use the data part for
    `describe`, and join the other part with the request props for the
    render. Remove the stored key list. Cost: the same drop as A, because
    `describe` still composes without the setup. Effort: Small.
  - **C.** Make the setup active before `describe` composes the stories:
    - Read the hooks with `previewSetupHooks` before the compositions of a
      file, and call `setupStories` for the generation and the folder, as the
      render does.
    - Also apply B at the render.
    - Group the stories files by folder. When the hook throws, keep its
      cached error, and describe the folder without the setup.
    - Update section "Setup Before Render" of the setup page, the guide's
      section "Loaders and hooks", and the sidecar README entries of
      `story-reader.ts` and `story-render.ts`.
    - Costs: every sidecar that describes runs the hook of each folder at
      `describe`. The hook traces change in
      `tests/sidecar_storybook_setup.test.ts`,
      `tests/sidecar_storybook_folders.test.ts:160` and `:199`, and
      `tests/sidecar_storybook_setup_unwind.test.ts:64` and `:82`. A
      `beforeAll` cleanup that throws during `describe` needs a new rule. The
      story loop of `describe` becomes asynchronous.
    - Effort: Medium.
  - **D.** Keep the render code. Change the rule at
    `mokly-storybook.md:101-104`: the classification at `describe` decides
    which args are props, and a render removes or replaces only those keys.
    Cost: a user cannot edit an arg that the setup adds. It narrows the
    design call of 2026-11-23. Effort: Small.
- **Left out:**
  - Use the request as the whole args object. It drops the callbacks and the
    elements that the story supplies.
  - Compose the render before the setup. It breaks the rule that the
    composition sees the setup.
  - A warning or a failed view when the two classifications differ. It
    still renders the wrong args, and it adds a stricter check, which needs
    the user.
  - A fix in the core or in the request. The request already holds the
    complete data props, and the core cannot see the args that the render's
    composition adds.
- **Wider fix:** C. It removes the cause, because both steps compose under
  the same setup. B fixes only the key list.
- **Previous examples:**
  [mokly-parameter-getters-run-early.md](./mokly-parameter-getters-run-early.md),
  of 2026-11-25: a getter of the `mokly` parameter runs at `describe`
  without the setup. Its option E is C here.
- **Related:**
  - [storybook-setup-failure-process-replacement.md](./storybook-setup-failure-process-replacement.md):
    the same setup record, and work that waits. Under its option C, a hook
    error at `describe` makes the next switch replace the process, so the
    `describe` request needs the same retry. The setup runner of the branch
    runs the cleanups that the earlier hooks returned when a hook throws at
    `describe`.
  - [storybook-listing-composition-failures.md](./storybook-listing-composition-failures.md):
    work that waits for this answer. Under C here, a `beforeAll` error at
    `describe` must not stop the build, so the listing rules of that item
    must say what such an error gives.
  - [mokly-parameter-getters-run-early.md](./mokly-parameter-getters-run-early.md):
    the same option. Its option E is C here, so one answer of C settles both.
    There it fixes only a getter that needs the setup.
  - [screen-renders-skip-story-setup.md](./screen-renders-skip-story-setup.md):
    the same question of when the setup is active. Its option A makes the
    setup active before every render of a generation.
  - [repeat-bundle-resets-story-setup.md](./repeat-bundle-resets-story-setup.md):
    the same `setupStories` function. A repeat bundle there can run the
    setup again, and C here adds calls of it at `describe`.
  - [storybook-render-listener-leak.md](./storybook-render-listener-leak.md):
    a weak link, the same `prepareStory` and `setupStories` code.
- **Recommendation:** C, changed from the review's B by its check. C removes
  the cause. A probe with Storybook 10.6.2 gave `{label, extra}` in Storybook
  and in today's saved view, and `{label}` under the rule of A. So A and B
  make a saved view drop a value that Storybook shows. If the user declines
  C, apply B.
- **Action:** ask the user, because C makes `describe` run the setup, which
  the setup page sentence states but the code never did, and it needs a new
  rule for a hook error there. The user decides which side of that sentence
  is right.
- **Done when:** `describe` and each render compose under the setup that the
  answer chooses, and the setup page sentence names the composition that it
  covers. The status line of `docs/protocol/mokly-storybook-setup.md` then
  no longer names this case.
