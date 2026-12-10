# Story description runs before the `beforeAll` setup

- **Severity:** High. **Likelihood:** Rare. **Effort:** Medium. **Confidence:** High. **Harder later:** No.
- **Kind:** Needs decision.
- **Added:** 2026-12-01, from the branch `calummoore/mokly-storybook-integration`, Milestone 38 review round 1 of `plans/storybook-support.md`, finding 303, with the two new problems of its check and the new problem of the check of finding 301. Review round 2 of the same milestone added option E and the conflict with the process replacement, from the re-check of finding 303.
- **Location:** `packages/mokly/src/sidecar/describe.ts:207-218`, the loop that describes each stories file, and `:31`, which answers with the cached definitions. `packages/mokly/src/sidecar/stories.ts:56-85`, in the `describeStoryFile` function, which stores the data keys of each story at line 84, and `:140-168`, the `storyProps` function. `packages/mokly/src/sidecar/story-reader.ts:67`, where `readStories` finds the folder, `:144`, where it composes each story for `describe`, and `:169-174`, where it reads the hooks with `previewSetupHooks`. `packages/mokly/src/sidecar/story-render.ts:110-153`, the `prepareStory` function, which runs `setupStories` at line 118 and removes the omitted data keys at lines 123-125. `packages/mokly/src/sidecar/story-setup.ts:36-69`, the `setupStories` function. `crates/mokly-sidecar/src/pool_preparation.rs:204-214`, where a process runs `describe` before its first render. `crates/mokly-sidecar/src/methods.rs:41`, the `Describe` request, and `packages/mokly/src/generated/sidecar/DescribeParams.ts`, its generated type. `packages/mokly/src/sidecar/README.md:69-79`, `:86-104`, and `:160-173`, the entries of `describe.ts`, `story-reader.ts`, and `story-render.ts`. `docs/protocol/mokly-storybook.md:118-132` ([The Entry And Its Variants](../../docs/protocol/mokly-storybook.md#the-entry-and-its-variants): "The story id is the file path ..."), section "The Entry And Its Variants", and `:141-164` ([Args And Props](../../docs/protocol/mokly-storybook.md#args-and-props): "Mokly classifies the args of a story ..."), section "Args And Props". `docs/protocol/mokly-storybook-setup.md:11-16` and `:40-61`, section "Setup Before Render". `docs/guides/authoring/storybook.md`, section "Loaders and hooks".
- **Reason:** The recommended option C runs the setup at `describe`, which the setup page sentence states but the code never did, and it needs a new rule for a hook error at `describe`. Its options also conflict with the process replacement of `storybook-setup-failure-process-replacement.md`, so the user decides both items together.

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
  - **Generation:** a compiled and evaluated copy of the catalogue
    JavaScript that a sidecar holds.
- **Background:**
  - `describe` collects the data args of each story as its saved props,
    through `storyProps` at `stories.ts:140-168`. It stores the keys of those
    props for the render, at line 84.
  - Each story render makes the preview's `beforeAll` setup active, composes
    the story again, and removes each stored key that the request leaves
    out, at `story-render.ts:118-125`.
  - The rule of `docs/protocol/mokly-storybook.md:121-125`
    ([The Entry And Its Variants](../../docs/protocol/mokly-storybook.md#the-entry-and-its-variants):
    "Each included story renders with its own ..."): each story renders
    with its own non-data args and exactly the data props of its render
    request. A design call of 2026-11-23 in the Storybook work gives this
    rule. It reads two user choices of 2026-11-06 as a need that each
    story renders as in Storybook: the first story in source order is the
    parent page, and Mokly follows the composed argTypes of each story.
  - `describe` composes the stories with no setup, or under a setup that an
    earlier render left active, at `describe.ts:207-218`. Only
    `prepareStory` calls `setupStories`.
  - `readStories` reads the folder at `story-reader.ts:67`, composes each
    story for `describe` at line 144, and reads the hooks with
    `previewSetupHooks` only after that, at lines 169-174. Since the commit
    `fix(sidecar): run renderer setup` of 2026-12-01, that list also holds
    the default hook of the React renderer for a plain preview.
  - The setup page says: "Before the sidecar composes a story, it makes the
    setup of the story's generation and folder active", at
    `docs/protocol/mokly-storybook-setup.md:42-44`. Since the commit
    `docs(protocol): add status lines of review round 1` of 2026-12-01, the
    status line of that page names this gap. The body of the page still
    names no exception for `describe`, and it gives no rule for a hook error
    there.
  - The pool is the set of sidecar processes of the binary. Each new process
    of the pool runs `describe` before its first render, at
    `crates/mokly-sidecar/src/pool_preparation.rs:204-214`. This `describe`
    stores the stories in the process for its renders, and the pool drops
    its reply. The catalogue keeps the reply of its own `describe`. A sidecar answers a
    repeated `describe` of a generation with its cached reply, at
    `describe.ts:31`.
  - The pool retries a request once after a process failure, at
    `crates/mokly-sidecar/src/pool_exchange.rs:75`.
  - Storybook's own preview runs its `beforeAll` hook before it loads the
    story index and prepares any story.
  - Since the commit `fix(sidecar): compose eligible stories individually` of
    2026-12-01, `readStories` composes each included story on its own. One
    composition path for each story serves the description and the render.
- **Problem:**
  - The render removes omitted keys by the list from `describe`. In a probe
    with Storybook 10.6.2, an args enhancer, a preview function that changes
    the args of each story, added a data key after the `beforeAll` hook. A
    request with `{}` then rendered that value.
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
- **Screenshot:** None, because the problem needs its own reproduction
  project in a running Serve. A picture would show the Props preview in
  Browse after the user clears the value, with a box around the output that
  still shows the value from the setup.
- **Impact if no action:** Saved and edited views can show values that their
  props do not hold, or lose content that the story supplies. The saved
  props can differ from Storybook's controls and between two sidecars.
- **Root question:** Which composition of a story decides its data args, so
  that the saved props, the controls, and each render agree, as in
  Storybook?
- **Options:**
  - **A.** Compute the data keys again from the fresh story right before
    Mokly applies the request. Share the classification with `describe`.
    Cost: the saved props still come from a story without the setup, so a
    saved view drops a value that Storybook shows. A also limits the setup
    page sentence at lines 42-44 to the composition of a render, which
    changes a requirement. Effort: Small.
  - **B.** Split the args of each composed story once. Use the data part for
    `describe`, and join the other part with the request props for the
    render. Remove the stored key list. Since each story has one composition
    path, B changes one place. Cost: the same drop as A, because `describe`
    still composes without the setup. B also limits the setup page sentence
    as A does. Effort: Small.
  - **C.** Make the setup active before `describe` composes the stories:
    - Read the hooks with `previewSetupHooks` before the compositions of a
      file, and call `setupStories` for the generation and the folder, as the
      render does.
    - Also apply B at the render.
    - Group the stories files by folder. When the hook throws, keep its
      cached error, and describe the folder without the setup.
    - Update section "Setup Before Render" of the setup page, the guide's
      section "Loaders and hooks", and the sidecar README entries of
      `describe.ts`, `story-reader.ts`, and `story-render.ts`.
    - Costs: every sidecar that describes runs the hook of each folder at
      `describe`, also each render process at its first `describe`, whose
      reply the pool drops. The hook traces change in
      `tests/sidecar_storybook_setup.test.ts`,
      `tests/sidecar_storybook_folders.test.ts:160` and `:199`, and
      `tests/sidecar_storybook_setup_unwind.test.ts:64` and `:82`. A
      `beforeAll` cleanup that throws during `describe` needs a new rule. The
      story loop of `describe` becomes asynchronous.
    - Effort: Medium.
  - **D.** Keep the render code. Change the rule at
    `mokly-storybook.md:121-125`
    ([The Entry And Its Variants](../../docs/protocol/mokly-storybook.md#the-entry-and-its-variants):
    "Each included story renders with its own ..."): the classification at
    `describe` decides
    which args are props, and a render removes or replaces only those keys.
    Also limit the setup page sentence at lines 42-44 to the composition of
    a render. Cost: a user cannot edit an arg that the setup adds. It
    narrows the design call of 2026-11-23. Effort: Small.
  - **E.** Run the setup only in the `describe` whose reply the catalogue
    keeps, and apply B at each render:
    - The `describe` that a render process runs before its first render
      composes without the setup, because the pool drops its reply.
    - After a setup error, the catalogue's `describe` makes no other setup
      active, and it reads the remaining folders without their setup.
    - E gives the same saved props as C, and it works with the process
      replacement of `storybook-setup-failure-process-replacement.md`.
    - Costs: a field of the `Describe` request that Rust and TypeScript
      share, at `crates/mokly-sidecar/src/methods.rs:41` and in the generated
      `DescribeParams.ts`, a pool change, and a guard so that a cached reply without the
      setup, at `describe.ts:31`, does not answer the catalogue. After a hook
      fails, the folders that `describe` reads after it keep this gap.
    - Effort: Large.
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
  without the setup. Its option E makes the setup active before `describe`
  reads the stories. C and E here both do that: C in every `describe`, and E
  only in the `describe` whose reply the catalogue keeps.
- **Related:**
  - [storybook-setup-failure-process-replacement.md](./storybook-setup-failure-process-replacement.md):
    options that conflict. Its options C, D, and E replace the process after
    a setup error. Each new process runs `describe` before its first render,
    at `pool_preparation.rs:204`. Under C here, that `describe` runs the
    failing hook again, so the new process fails in the same way. The pool
    retries a request only once, at `pool_exchange.rs:75`. So the stories of
    the other folders never render, against the rule at
    `docs/protocol/mokly-storybook-setup.md:60`. E here runs the setup only
    in the catalogue's `describe`, so it works with the process replacement.
    The user decides both items together. If that item replaces
    `previewSetupHooks` with Storybook's own composition of the hooks, C and E
    here take the hooks from that source.
  - [storybook-renderer-defaults-composition.md](./storybook-renderer-defaults-composition.md):
    a weak link. Its option A changes the composition that `describe` uses,
    and its option B changes the source of the setup hooks, which C and E
    here run at `describe`. Neither item waits for the other.
  - [prepare-only-describe.md](./prepare-only-describe.md): the same code,
    for option E only. Both change the `describe` that a process runs before
    its first render, at `pool_preparation.rs:204-214`. E marks the
    `describe` whose reply the catalogue keeps, and that item stops the other
    `describe` from returning its definitions. Make one change of the
    `Describe` request.
  - [storybook-listing-composition-failures.md](./storybook-listing-composition-failures.md):
    work that waits for this answer. Under C here, a `beforeAll` error at
    `describe` must not stop the build, so the listing rules of that item
    must say what such an error gives.
  - [mokly-parameter-getters-run-early.md](./mokly-parameter-getters-run-early.md):
    the same option. Its option E makes the setup active before `describe`
    reads the stories, and C and E here both match it: C in every `describe`,
    and E only in the `describe` whose reply the catalogue keeps. So an answer
    of C or E here also settles its option E. There it fixes only a getter
    that needs the setup.
  - [screen-renders-skip-story-setup.md](./screen-renders-skip-story-setup.md):
    the same question of when the setup is active. Its option A makes the
    setup active before every render of a generation.
  - [repeat-bundle-resets-story-setup.md](./repeat-bundle-resets-story-setup.md):
    the same `setupStories` function. A repeat bundle there can run the
    setup again, and C here adds calls of it at `describe`.
  - [storybook-render-listener-leak.md](./storybook-render-listener-leak.md):
    a weak link, the same `prepareStory` and `setupStories` code.
  - [describe-walks-authored-array-length.md](./describe-walks-authored-array-length.md):
    the same `storyProps` function. Its fix bounds the element-array test of
    the args, so a change of when `describe` reads the args must keep that
    bound.
  - [sidecar-readme-split.md](./sidecar-readme-split.md): a weak link, the same file. Its options B and C move or rewrite the text of `packages/mokly/src/sidecar/README.md` that the **Location** here names, so a line pointer here can move. Neither item waits for the other.
  - [storybook-guide-passes-300-lines.md](./storybook-guide-passes-300-lines.md):
    the same file, `docs/guides/authoring/storybook.md`. That item splits the
    guide into pages by concept. Its options A and B move the section "Loaders
    and hooks", which the **Location** here names, to a new page, such as
    `authoring/story-rendering.md`. Option C here changes the text of that
    section, and that text then goes to the page that takes the section. The
    branch that lands second updates the path. Neither item waits for the other.
  - [warning-subject-type-picked-by-hand.md](./warning-subject-type-picked-by-hand.md):
    a weak link, the same status line. Both items have a clause on the status
    line of `docs/protocol/mokly-storybook-setup.md`, and the **Done when** of
    each item narrows that line. The change that lands second keeps the
    clauses of the others. Neither item waits for the other.
- **Recommendation:** C, changed from the review's B by its check. C removes
  the cause with sidecar changes only. A probe with Storybook 10.6.2 gave
  `{label, extra}` in Storybook and in today's saved view, and `{label}`
  under the rule of A. So A and B make a saved view drop a value that
  Storybook shows. If the user chooses the process replacement of
  `storybook-setup-failure-process-replacement.md`, apply E. If the user
  declines both C and E, apply B. The user decides this item and that item
  together.
- **Action:** decide after merge, because C needs a new rule for a hook error at
  `describe`, and its options conflict with the process replacement of
  `storybook-setup-failure-process-replacement.md`, which no rule settles.
- **Done when:** `describe` and each render compose under the setup that the
  answer chooses, and the setup page sentence names the composition that it
  covers. Under A, B, or D, that sentence covers only the composition of a
  render. The status lines of `docs/protocol/mokly-storybook-setup.md` and
  `docs/protocol/mokly-storybook.md` then no longer name this case.
