# Discovery reads the unused `framework` field

- **Severity:** Medium. **Likelihood:** Rare. **Effort:** Small. **Confidence:** High. **Harder later:** No.
- **Kind:** Fix after merge.
- **Added:** 2026-11-30, from the branch
  `calummoore/storybook-track-g-storybook-links-gkdf`, review round 4,
  finding 104. The severity and option D come from the finding check of
  that finding.
- **Location:**
  - `packages/mokly/src/sidecar/storybook-main-worker.ts:111` to line 120,
    in `read`. There the worker loads `main.*`, reads `config.framework` for
    each request, and reads `stories` only when asked.
  - `packages/mokly/src/sidecar/load-storybook-main.ts:21` to line 35,
    `MainRequest` with its `stories` flag, and `MainResult` with its
    `framework` and `entries` fields.
  - `packages/mokly/src/sidecar/storybook-main.ts:124` to line 130, in
    `readProjectMain`, where the read before discovery calls `loadMain` with
    `stories` set to `true`.
  - `packages/mokly/src/sidecar/storybook-main.ts:212` to line 218, in
    `frameworkMain`, where the framework lookup calls `loadMain` with
    `stories` set to `false`.
  - `tests/storybook_links.test.ts:199`, the test "Build reads stories for
    discovery and loads the framework independently".
  - The sections "The Main File", "The Framework Lookup", and "Failures" of
    `docs/protocol/mokly-storybook-main.md`.
- **Reason:** The bug needs a `framework` getter, which the project's own
  Storybook also runs, and the review fix rounds of the branch had ended.

- **Source:** Review.
- **Category:** Product bug.
- **Terms:**
  - **`main.*`:** The Storybook configuration file of a Storybook folder,
    such as `.storybook/main.ts`. Mokly runs it with Storybook's loader in a
    worker thread.
  - **Read before discovery:** The sidecar request `readStorybook`. It loads
    `main.*` and returns its `stories` entries, for a root without `dir` or
    for the story links of a root with `url`.
  - **Link-only read:** A read before discovery for a root with `dir` and
    `url`. It gives only the title prefixes of the Storybook ids. When it
    fails, the root falls back with no error.
  - **Framework lookup:** A read of `main.*` during a compile. It resolves
    `@storybook/react` through the framework package that `main.*` names,
    when the configuration directory does not resolve `@storybook/react`.
  - **Getter:** A property whose read runs a function, such as
    `get framework() { ... }` in the exported object of `main.*`.
- **Background:**
  - The section "The Main File" of `docs/protocol/mokly-storybook-main.md`
    says that Mokly reads two fields of `main.*`: `stories` and `framework`.
    The section "The Framework Lookup" says that only a compile reads
    `main.*` for the lookup, and that this read takes no `stories`.
  - The worker's `read` loads the module with Storybook's `serverRequire`
    at line 111. Line 112 then reads `config.framework` for every request.
    Lines 114 to 116 read `stories` only when `MainRequest.stories` is true.
  - `readProjectMain` sends `stories: true` for the read before discovery.
    `frameworkMain` sends `stories: false` for the framework lookup. So on
    the default compiler, the framework lookup already skips `stories`. The
    read before discovery still reads `framework`, and its reply has no
    `framework` field.
  - Under the Vite adapter, the framework lookup reuses the load of the
    Storybook setup, under the section "Inputs" of
    `docs/protocol/mokly-storybook-main.md`. That load runs Storybook's
    preset loader at `packages/mokly/src/sidecar/storybook-vite.ts:105`, and
    it fills the cache that `frameworkMain` reads
    (`packages/mokly/src/sidecar/vite-project-config.ts:81`). It reads every
    field of `main.*` to build the setup, as Storybook does. The options
    below leave that load as it is.
  - A getter that throws ends in the `catch` at line 121, which returns
    `error`. A required read then fails the configuration with
    `config-invalid`. A link-only read falls back, so its Storybook ids lose
    the `titlePrefix` of `main.*`. This happens also when
    `@storybook/react` resolves directly and no framework lookup runs.
  - A getter that succeeds runs under the resolve hook and the read
    observers of the worker. Each file that it loads becomes an input of the
    read before discovery. A Serve edit of that file is then a configuration
    change. Under the section "Configuration Changes" of
    `docs/protocol/mokly-watch-runtime.md`, Serve then runs the reads before
    discovery and discovery again.
  - For a root without `dir`, the package directories of those files also
    count as used dependency directories when Changes selects the base
    dependencies. `Runtime::expand_storybook_roots` adds them, in
    `crates/mokly-render/src/storybook_roots.rs:18` to line 24.
  - Storybook 10.6.2 runs the same getter when it loads `main.*` as a
    preset. Its `loadPreset` copies the fields of the module with an object
    rest pattern, which reads every getter.
  - Storybook's dev server and Mokly's Vite setup load both load presets
    with `isCritical: true`, so a throwing getter stops both. Mokly's call
    is at `packages/mokly/src/sidecar/storybook-vite-presets.ts:54` and
    line 81.
  - So the author must make the getter safe for the project's own Storybook
    anyway, which is the workaround. The harm is a `config-invalid` failure
    that the section "Failures" does not name.
  - The test at `tests/storybook_links.test.ts:199` counts the evaluations
    of `main.ts` and the reads of its `stories` getter. Its `framework` is a
    plain value, so the test cannot see a read of `framework`.
- **Problem:** Each read before discovery reads `config.framework`, which it
  never uses. A throwing getter fails a required read with
  `config-invalid`, or drops the title prefixes of a link-only read. A
  getter that succeeds can add framework-only files and dependency
  directories to the discovery evidence.
- **Impact if no action:** A required read can stop Build or Serve for a
  reason that the failure rules do not name. A link-only read can lose its
  published title prefix. An edit of a framework-only file can run
  discovery again.
- **Root question:** Which fields of `main.*` can decide the result and the
  watched inputs of each read?
- **Options:**
  - **A.** Use the current `stories` flag. Read `framework` only when the
    flag is false. Extend the test at line 199 to count the calls of both
    getters. Cost: one flag still serves two purposes, so a later caller
    can ask for both fields again. Effort: Small.
  - **B.** Give the worker request and result explicit `stories` and
    `framework` variants. Share the file load and the input capture, and
    then read only the field that the variant names. Cost: the request and
    result types of the worker change, with both callers. Effort: Small.
  - **C.** Give discovery and the framework lookup separate worker entry
    points that share the loader. Cost: one more entry point to build and
    keep. Effort: Medium.
  - **D.** Do B, with the getter count test of A. Discovery then reads only
    `stories`, and the framework lookup of the default compiler reads only
    `framework`. Keep the rule in
    `plans/follow-ups/storybook-stories-function-not-read.md` for its
    planned preset load. That load must not run the `framework` getter in a
    read before discovery, or the work must ask the user. Cost: as B, and
    the rule binds that later work. Effort: Small.
  - **E.** Keep the read of `framework`. State in the section "Failures"
    that a failed read of `framework` is a load failure. Cost: it changes a
    requirement, so it needs a user decision, and the read still adds
    framework-only inputs. Effort: Small.
- **Left out:** Keep the read of both fields and drop the unused result.
  The failures and the side effects of the getter still happen, so it fails
  the goal.
- **Wider fix:** D. Each request names the one field that it reads, and the
  rule in `plans/follow-ups/storybook-stories-function-not-read.md` stops a
  later load from reading the field again.
- **Previous examples:**
  - Commit `8d3aa7b1f` of 2026-11-29 stopped the framework lookup from
    reusing the `framework` value of the read before discovery. The read
    before discovery kept its read of `framework`, which nothing has used
    since.
  - `plans/follow-ups/unused-main-candidate-fails-reads.md` records the same
    class: a `main.*` candidate that Storybook never loads can fail a read.
  - `plans/follow-ups/mokly-parameter-getters-run-early.md` records the same
    class in story parameters: an early read runs an authored getter, and a
    throwing getter stops the build.
- **Related:**
  - `plans/follow-ups/storybook-stories-function-not-read.md`: options that
    conflict. Its option B loads Storybook's presets before discovery, and
    Storybook's `loadPreset` reads every getter of `main.*`. That item holds
    the rule of D. Its preset load must not run the `framework` getter in a
    read before discovery, or the work must ask the user.
  - `plans/follow-ups/storybook-main-exit-loses-inputs.md`: the same worker
    function, `read`. Its option C adds a message from the worker to its
    parent, and this item changes the request and the result of the worker.
    The two changes do not conflict. Do both in one branch when both are
    open.
  - `plans/follow-ups/storybook-main-selected-path.md`: the same worker
    load at line 98 and line 111. Its options change the file that the
    worker loads, and this item changes the fields that the worker reads.
    The two changes do not conflict.
  - `plans/follow-ups/unused-main-candidate-fails-reads.md`: the same class
    of cause and the same sections "Failures" and "Inputs". There an unused
    candidate decides the outcome of a read, and here an unused field does.
    Neither waits for the other.
  - `plans/follow-ups/storybook-main-read-coverage.md`: the same read
    records of the worker. That item decides which reads Mokly promises to
    track, and this item removes the reads of the `framework` getter from
    the reads before discovery. Neither waits for the other.
  - `plans/follow-ups/serve-keeps-stale-dependency-usage.md`: the same
    dependency directories of discovery. A framework-only directory that
    the read of `framework` adds stays in the usage set of Serve until a
    restart, under that item. Neither waits for the other.
- **Recommendation:** D. It keeps one loader, makes each read purpose
  explicit at the worker boundary, and keeps the planned preset load from
  bringing the read back.
- **Action:** fix after merge, apply D, because the bug is Rare, it has a
  workaround, and the review fix rounds of its branch had ended.
