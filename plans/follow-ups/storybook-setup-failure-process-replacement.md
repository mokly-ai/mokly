# A `beforeAll` setup can leak into other folders

- **Severity:** High. **Likelihood:** Rare. **Effort:** Medium. **Confidence:** Medium. **Harder later:** No.
- **Kind:** Needs decision.
- **Added:** 2026-12-01, from the branch `calummoore/mokly-storybook-integration`, Milestone 38 review round 1 of `plans/storybook-support.md`, finding 302, its option C, which the fix round split off, with the new problem of its check. Review round 2 of the same milestone added the wider fix of finding 502 as option A and option F, the new problem of the check of finding 551, and the conflict with the re-check of finding 303.
- **Location:** `packages/mokly/src/sidecar/story-setup.ts:10-25`, the `previewSetupHooks` function, `:36-69`, the `setupStories` function, and `:71-82`, the `drainCleanups` function. `packages/mokly/src/sidecar/story-reader.ts:169-174`, where `readStories` reads the hooks, and `:86-87`, where it composes the project annotations. `packages/mokly/src/sidecar/vite-errors.ts:10-14`, the `FreshViteWorker` error. `crates/mokly-sidecar/src/pool_exchange.rs:102-113`, where the pool replaces a process and retries once. `packages/mokly/src/sidecar/README.md:119-133`, the entry of `story-setup.ts`. `docs/protocol/mokly-storybook-setup.md:40-61`, the setup rule of section "Setup Before Render", and `:63-70`, its decisions. `docs/guides/authoring/storybook.md`, section "Loaders and hooks".
- **Reason:** The recommended option E changes the failure rule of the setup page and adds a rule for a hook without a cleanup, and no recorded user decision covers either change.

- **Source:** Review.
- **Category:** Product bug.
- **Terms:**
  - **`beforeAll` hook:** a Storybook preview hook that sets up shared state
    once for the stories of a preview. It can return a cleanup function that
    undoes its changes.
  - **Storybook folder:** a folder such as `.storybook` with a `main.*` file
    and an optional `preview.*` file. Each folder sets up the stories of its
    root.
  - **Generation:** a compiled and evaluated copy of the catalogue
    JavaScript that a sidecar holds.
  - **Active setup:** the one `beforeAll` setup that a sidecar keeps at a
    time. It belongs to one generation and one Storybook folder.
  - **Pool:** the set of sidecar processes of the binary. It sends each
    render to one process, and it replaces a process that it cannot reuse.
- **Background:**
  - Before a story render, the sidecar makes the setup of the story's
    generation and folder active. When the active setup belongs to another
    generation or folder, the sidecar runs its cleanup first, under
    `docs/protocol/mokly-storybook-setup.md:40-48`.
  - The setup runs each `beforeAll` hook that Storybook composes for the
    preview, in Storybook's order, and it keeps the cleanup of each hook, at
    lines 49-53.
  - When a `beforeAll` hook throws, it does not run again for that
    generation and folder. Each later story render of that generation and
    folder fails with its error, and the stories of other folders still
    render, at lines 57-60.
  - A design call of 2026-11-20 in the Storybook work set the first part of
    these rules. Each sidecar keeps one active setup, and a hook that threw
    does not run again for its generation. A design call of 2026-11-25 gave
    each setup its Storybook folder too.
  - The decision at lines 65-70 keeps one active setup in a sidecar, because
    a setup changes globals that the whole process shares. One active setup
    for each folder was rejected.
  - On 2026-12-01 the branch applied option B below, in the commit
    `fix(sidecar): release preview setup hooks`. `previewSetupHooks`, at
    `story-setup.ts:10-25`, gives the ordered `beforeAll` hooks: first those
    of Storybook's core annotations, then for a plain preview those of the
    React renderer's default annotations and of the preview module, or for a
    `definePreview` preview those of its addons and its settings. A plain
    preview exports its settings. A `definePreview` preview exports the
    result of `definePreview`, for CSF Factories. The
    commit `fix(sidecar): run renderer setup` of 2026-12-01 added the
    renderer's default annotations, which the list had missed. No public
    Storybook API gives the composed hooks one by one, so Mokly names these
    sources itself.
  - `setupStories` runs the hooks in order and keeps the cleanup of each hook
    that returns one, at lines 56-62. `drainCleanups` runs the kept cleanups
    in reverse order, on a hook error and on a switch, at lines 49-54, 66,
    and 71-82. A throwing cleanup does not skip the other cleanups.
  - In Storybook 10.6.2, the one `beforeAll` hook of the core annotations
    returns no cleanup, and so does the React renderer's own hook, which a
    `definePreview` preview holds through its addons. The renderer's default
    annotations of a plain preview combine that hook into one hook that
    returns an empty cleanup.
  - The pool already replaces a process and retries a request once after a
    `fresh-worker-required` error, at `pool_exchange.rs:102-113`. The sidecar
    raises it as `FreshViteWorker`, at `vite-errors.ts:10-14`, when a Vite
    setup must load again, at `packages/mokly/src/sidecar/vite-context.ts:172`.
- **Problem:**
  - A failed setup can still leave changes that no cleanup undoes. A hook
    that throws after it changed the process state returns no cleanup. A
    cleanup that throws partway undoes only part of its hook's changes. The
    renders of the next folder in the same sidecar then see those changes.
  - A `beforeAll` hook that returns no cleanup keeps its changes in the
    renders of other folders in the same sidecar, with no error. So the
    output of a render can depend on the render order.
  - The setup page and the guide do not tell authors that a hook must return
    a cleanup to keep its changes in its own folder.
  - This comes from a read of the code. A probe of 2026-12-01 with
    Storybook 10.6.2 showed the two cases that option B fixed: a lost addon
    cleanup and a skipped cleanup.
- **Screenshot:** None, because the problem needs its own reproduction
  project with two Storybook folders in a running Serve. A picture would
  show a story of the next folder in Browse, with a box around the output
  that still shows the setup state of the previous folder.
- **Impact if no action:** A healthy folder can render with the state of
  another folder. Its output can then depend on the render order and on the
  process that renders it.
- **Root question:** How does a sidecar keep the changes of one folder's
  `beforeAll` setup out of the renders of other folders and later
  generations, also when a hook or a cleanup throws, or when a hook gives no
  cleanup?
- **Options:**
  - **A.** Let Storybook choose the hooks and their order, and capture each
    returned cleanup before Storybook combines the hooks:
    - For a plain preview, give `setProjectAnnotations` a copy of the
      preview whose `beforeAll` hooks put their cleanups on the setup list
      and return nothing. Then run the composed `project.beforeAll()`.
    - For a `definePreview` preview, build it again with `definePreview`
      from its `input` with the wrapped hooks. Then run its
      `composed.beforeAll()`.
    - Put Storybook's combined cleanup first on the list, so that it runs
      last. Run all captured cleanups on a failure and on a folder switch.
    - This removes `previewSetupHooks`, so Mokly no longer names the sources
      of the hooks itself. That list missed the renderer's default hook
      until the commit `fix(sidecar): run renderer setup`.
    - Probes kept React's settings and the order of the hooks, and they kept
      the earlier cleanup when a later hook threw.
    - Costs: the changes of a hook that throws stay. A hook that throws also
      loses the cleanups of Storybook's own hooks, which do nothing in
      10.6.2. So the rule at lines 49-53 becomes narrower.
    - The branch applied B in place of A on 2026-12-01.
    - Effort: Medium.
  - **B.** Give one setup runner the ordered hooks of the preview and its
    addons. It owns the list of cleanups from the first successful hook, and
    it drains the list in reverse order on every exit. Cost: the changes of a
    hook that throws and of a hook without a cleanup stay. The branch applied
    B on 2026-12-01. Effort: Medium.
  - **C.** Replace the process after a setup error:
    - When a `beforeAll` hook or its cleanup throws, `setupStories` marks the
      state of the process as unknown.
    - The process keeps its cached error, and it keeps answering the renders
      of the failed generation and folder.
    - Before it makes another setup active, it throws `fresh-worker-required`.
      The pool then replaces the process and retries the render once.
    - This removes every change of the failed setup, also a change without a
      cleanup.
    - The cache of a failed generation and folder becomes a cache of one
      process, which changes the rule at lines 57-60.
    - These tests change: `tests/sidecar_storybook_setup.test.ts:112` and
      `:227`, `tests/sidecar_storybook_folders.test.ts:199`, and
      `tests/sidecar_storybook_setup_unwind.test.ts:64` and `:82`. A pool
      test shows the retry, beside the test at
      `crates/mokly-sidecar/src/_tests_/pool_tests.rs:63`, which retries once
      after a timeout.
    - Update the entry of `story-setup.ts` in the sidecar README.
    - Costs: one process start, and a restore of the held generations, at
      each switch after an error. The restore is the `restore` method of the
      pool, at `crates/mokly-sidecar/src/pool_preparation.rs:173-220`. It
      sends the new process a `restoreGeneration` request, the CSS module
      maps, a `describe`, and the bindings of each generation. A cleanup outside the process does
      not run.
    - Effort: Medium.
  - **D.** Do C. Also replace the process before a switch away from an
    active setup whose hooks returned no cleanup. Cost: one process start and
    one restore at each such switch, also for a common hook that only starts
    a service and returns nothing. As written, D applies at almost every
    switch, because the hook of the core annotations is in the list of every
    folder and returns no cleanup, and so does the renderer's hook of a
    `definePreview` preview. So D must leave out the hooks that Storybook
    adds itself. Effort: Medium.
  - **E.** Do C. Also write the rule for a hook without a cleanup in section
    "Setup Before Render" of the setup page and in the guide's section
    "Loaders and hooks". The changes of a `beforeAll` hook stay in the
    sidecar until its cleanup runs. So a hook whose changes must not reach
    the stories of another folder returns a cleanup. Cost: the rule leaves
    such a leak to the author. Effort: Medium.
  - **F.** Do C. Also run Storybook's combined `beforeAll` and keep its one
    cleanup, as the branch did before the commit
    `fix(sidecar): release preview setup hooks`. Run `project.beforeAll()`
    for a plain preview, and `preview.composed.beforeAll()` for a
    `definePreview` preview, whose project annotations hold the renderer's
    default annotations twice. Remove `previewSetupHooks`. Storybook then
    chooses the hooks and their order, and the process replacement removes
    the changes that a lost cleanup leaves. Cost: the rule at lines 49-53
    that keeps the cleanup of each hook goes. F waits for the answer to C.
    Effort: Medium.
- **Left out:**
  - Fail every later render of the process after a setup error. It breaks
    the rule at lines 57-60 that the stories of other folders still render.
  - A warning or a doc note alone for a failed setup. The changes still
    reach the later renders.
  - One process for each Storybook folder. It multiplies the process starts
    and the restores by the number of folders, and D gives the same
    isolation only where a setup needs it.
  - A fix in Storybook. It cannot undo the changes that a hook made before it
    threw.
  - A pool route for each folder. It is the same as one process for each
    folder.
- **Wider fix:** D, with the hooks that Storybook adds itself left out. A
  fresh process then removes every change that the sidecar cannot undo. C
  covers failed setups only. A and F also stop Mokly's own list of hooks
  from differing from Storybook's composition, as it did when it missed the
  renderer's default hook.
- **Previous examples:** Commit `28f41dab4` kept the cleanups of earlier
  `beforeEach` hooks when a later hook threw.
  [screen-renders-skip-story-setup.md](./screen-renders-skip-story-setup.md)
  records the same class across render kinds: a screen render can see the
  setup state of an earlier story render.
- **Related:**
  - [storybook-render-listener-leak.md](./storybook-render-listener-leak.md):
    the same setup record in `story-setup.ts`. That item frees released
    generations. Neither item waits for the other.
  - [screen-renders-skip-story-setup.md](./screen-renders-skip-story-setup.md):
    the same setup record and the same class. Its option B releases the
    active setup before each screen render, and a hook without a cleanup
    defeats it too. The rule of E here also serves that item.
  - [story-errors-hide-fatal-cleanup-errors.md](./story-errors-hide-fatal-cleanup-errors.md):
    the same code, the cleanup errors of a render. It decides which cleanup
    error wins, which also decides which error the setup runner of B keeps.
  - [storybook-setup-before-describe.md](./storybook-setup-before-describe.md):
    options that conflict. Its option C runs the setup at each `describe`.
    Under C, D, E, or F here, each new process runs `describe` before its
    first render, at `crates/mokly-sidecar/src/pool_preparation.rs:204`.
    Under its C, that `describe` runs the failing hook again, so the new
    process fails in the same way. The pool retries a request only once, at
    `crates/mokly-sidecar/src/pool_exchange.rs:75`, so the stories of the
    other folders never render, against the rule at lines 57-60. Its option
    E runs the setup only in the catalogue's `describe`, so it works with
    the process replacement. The user decides both items together.
  - [repeat-bundle-resets-story-setup.md](./repeat-bundle-resets-story-setup.md):
    the same check of the active generation in `setupStories`, at
    `story-setup.ts:43-47`. That item stops a repeat bundle from running the
    setup again. Neither item waits for the other.
  - [storybook-renderer-defaults-composition.md](./storybook-renderer-defaults-composition.md):
    the same code. The project annotations of a `definePreview` preview hold
    the renderer's default annotations twice, at `story-reader.ts:86-87`. So
    F here runs the combined hook of the composed preview, not of the
    project. A fix of that item can change which combined hook F runs.
  - [sidecar-readme-split.md](./sidecar-readme-split.md): a weak link, the same
    file. Its options B and C move or rewrite the text of
    `packages/mokly/src/sidecar/README.md` that the **Location** here names, so
    a line pointer here can move. Neither item waits for the other.
  - [storybook-guide-passes-300-lines.md](./storybook-guide-passes-300-lines.md):
    the same file, `docs/guides/authoring/storybook.md`. That item splits the
    guide into pages by concept. Its options A and B move the section "Loaders
    and hooks", which the **Location** here names, to a new page, such as
    `authoring/story-rendering.md`. Option E here changes the text of that
    section, and that text then goes to the page that takes the section. The
    branch that lands second updates the path. Neither item waits for the other.
  - [warning-subject-type-picked-by-hand.md](./warning-subject-type-picked-by-hand.md):
    a weak link, the same status line. Both items have a clause on the status
    line of `docs/protocol/mokly-storybook-setup.md`, and the **Done when** of
    each item narrows that line. The change that lands second keeps the
    clauses of the others. Neither item waits for the other.
- **Recommendation:** E, which is C with the rule for a hook without a
  cleanup. C removes the changes of a failed setup, and the rule tells
  authors how to keep a successful setup in its own folder. D isolates every
  setup, but it restarts the process at each switch for a common hook shape.
  If the user rejects the process replacement, B stays the fix of the
  failure cases. The user decides this item together with
  `storybook-setup-before-describe.md`: under C, D, E, or F here, that item
  needs its option E, not its option C.
- **Action:** decide after merge, because E changes the failure rule of the
  setup page, and the process replacement conflicts with option C of
  `storybook-setup-before-describe.md`, which no rule settles.
- **Done when:** The setup page states what happens to the changes of a
  failed setup and of a hook without a cleanup, and the code and a test
  agree with it. The status line of `docs/protocol/mokly-storybook-setup.md`
  then no longer names this case.
