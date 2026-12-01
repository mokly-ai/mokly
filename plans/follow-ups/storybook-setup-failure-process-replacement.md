# A `beforeAll` setup can leak into other folders

- **Severity:** High. **Likelihood:** Rare. **Effort:** Medium. **Confidence:** Medium. **Harder later:** No.
- **Kind:** Needs decision.
- **Added:** 2026-12-01, from the branch `calummoore/mokly-storybook-integration`, Milestone 38 review round 1 of `plans/storybook-support.md`, finding 302, its option C, which the fix round split off, with the new problem of its check.
- **Location:** `packages/mokly/src/sidecar/story-setup.ts:10-24`, the `previewSetupHooks` function, `:35-68`, the `setupStories` function, and `:70-81`, the `drainCleanups` function. `packages/mokly/src/sidecar/vite-errors.ts:10-14`, the `FreshViteWorker` error. `crates/mokly-sidecar/src/pool_exchange.rs:102-113`, where the pool replaces a process and retries once. `packages/mokly/src/sidecar/README.md:110-123`, the entry of `story-setup.ts`. `docs/protocol/mokly-storybook-setup.md:40-65`, the setup rule of section "Setup Before Render". `docs/guides/authoring/storybook.md`, section "Loaders and hooks".
- **Reason:** On 2026-11-30 the user chose to decide every open follow-up item after the Storybook branch `calummoore/mokly-storybook-integration` merges into `main`. The recommended option E changes the failure rule of the setup page and adds a rule for a hook without a cleanup, and no recorded user decision covers either change.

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
    `docs/protocol/mokly-storybook-setup.md:40-49`.
  - When a `beforeAll` hook throws, it does not run again for that
    generation and folder. Each later story render of that generation and
    folder fails with its error, and the stories of other folders still
    render, at lines 52-55.
  - A design call of 2026-11-20 in the Storybook support plan set the first
    part: one active setup in each sidecar, and a hook that threw does not
    run again for its generation. A design call of 2026-11-25 gave each
    setup its Storybook folder too.
  - The decision at lines 60-65 keeps one active setup in a sidecar, because
    a setup changes globals that the whole process shares. One active setup
    for each folder was rejected.
  - On 2026-12-01 the branch applied option B below, in the commit
    `fix(sidecar): release preview setup hooks`. `previewSetupHooks` gives
    the ordered `beforeAll` hooks of the core, the addons, and the preview,
    at `story-setup.ts:10-24`. `setupStories` runs them in order and keeps
    the cleanup of each hook that returns one, at lines 55-61.
  - `drainCleanups` runs the kept cleanups in reverse order, on a hook error
    and on a switch, at lines 48-53, 65, and 70-81. A throwing cleanup does
    not skip the other cleanups.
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
- **Screenshot:** In Browse, open a story from the next folder, and box the
  output that still shows the previous folder's setup state.
- **Impact if no action:** A healthy folder can render with the state of
  another folder. Its output can then depend on the render order and on the
  process that renders it.
- **Root question:** How does a sidecar keep the changes of one folder's
  `beforeAll` setup out of the renders of other folders and later
  generations, also when a hook or a cleanup throws, or when a hook gives no
  cleanup?
- **Options:**
  - **A.** Capture each returned cleanup before Storybook combines the hooks.
    Run all captured cleanups on a failure and on a folder switch. Cost: the
    changes of a hook that throws stay. The branch applied B in place of A
    on 2026-12-01. Effort: Medium.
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
      process, which changes the rule at lines 52-55.
    - These tests change: `tests/sidecar_storybook_setup.test.ts:112` and
      `:227`, `tests/sidecar_storybook_folders.test.ts:199`, and
      `tests/sidecar_storybook_setup_unwind.test.ts:64` and `:82`. A pool
      test shows the retry, beside the test at
      `crates/mokly-sidecar/src/_tests_/pool_tests.rs:63`, which retries once
      after a timeout.
    - Update the entry of `story-setup.ts` in the sidecar README.
    - Costs: one process start, and a restore of the held generations, at
      each switch after an error. A cleanup outside the process does not run.
    - Effort: Medium.
  - **D.** Do C. Also replace the process before a switch away from an
    active setup whose hooks returned no cleanup. Cost: one process start and
    one restore at each such switch, also for a common hook that only starts
    a service and returns nothing. Effort: Medium.
  - **E.** Do C. Also write the rule for a hook without a cleanup in section
    "Setup Before Render" of the setup page and in the guide's section
    "Loaders and hooks". The changes of a `beforeAll` hook stay in the
    sidecar until its cleanup runs. So a hook whose changes must not reach
    the stories of another folder returns a cleanup. Cost: the rule leaves
    such a leak to the author. Effort: Medium.
- **Left out:**
  - Fail every later render of the process after a setup error. It breaks
    the rule at lines 52-55 that the stories of other folders still render.
  - A warning or a doc note alone for a failed setup. The changes still
    reach the later renders.
  - One process for each Storybook folder. It multiplies the process starts
    and the restores by the number of folders, and D gives the same
    isolation only where a setup needs it.
  - A fix in Storybook. It cannot undo the changes that a hook made before it
    threw.
  - A pool route for each folder. It is the same as one process for each
    folder.
- **Wider fix:** D. A fresh process then removes every change that the
  sidecar cannot undo. C covers failed setups only.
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
    the same setup record, and work that waits. Its option C runs the setup
    at `describe`. Under C here, a hook error at `describe` makes the next
    switch replace the process, so the `describe` request then needs the
    same retry.
  - [repeat-bundle-resets-story-setup.md](./repeat-bundle-resets-story-setup.md):
    the same check of the active generation in `setupStories`, at
    `story-setup.ts:42-46`. That item stops a repeat bundle from running the
    setup again. Neither item waits for the other.
- **Recommendation:** E, which is C with the rule for a hook without a
  cleanup. C removes the changes of a failed setup, and the rule tells
  authors how to keep a successful setup in its own folder. D isolates every
  setup, but it restarts the process at each switch for a common hook shape.
  If the user rejects the process replacement, B stays the fix of the
  failure cases.
- **Action:** ask the user, because C changes the failure rule of the setup
  page, and E adds a rule for a hook without a cleanup, and no recorded user
  decision covers either change.
- **Done when:** The setup page states what happens to the changes of a
  failed setup and of a hook without a cleanup, and the code and a test
  agree with it. The status line of `docs/protocol/mokly-storybook-setup.md`
  then no longer names this case.
