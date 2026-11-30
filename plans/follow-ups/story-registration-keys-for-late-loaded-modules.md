# Late-loaded story modules miss render key inputs

- **Severity:** High. **Likelihood:** Rare. **Effort:** Medium. **Confidence:** Medium. **Harder later:** No.
- **Kind:** Needs decision.
- **Added:** 2026-11-30, from the branch `calummoore/storybook-track-i-story-component-usage-mpng`, track I of the Storybook support plan, review round 2, the re-check of finding 5.
- **Location:** `packages/mokly/src/sidecar/story-registration-inputs.ts:59-79`, the per-graph `modules` lists in `storyRegistrationInputs`, `packages/mokly/src/sidecar/story-components.ts:96-121`, the `registrationInputs` method, `crates/mokly-graph/src/render_preparation.rs:171-223`, the `story_bindings` function, `docs/protocol/mokly-vite-adapter-folder-graphs.md`, section "One Entry For Each Value", `docs/protocol/mokly-sidecar-definitions.md`, section "Story Registrations", `docs/protocol/mokly-watch.md`, section "Invalidation Through The Render Graph", and design call I21 of track I in `plans/storybook-support.md`.
- **Reason:** On 2026-11-30 the user chose to decide every open follow-up item after the Storybook branch `calummoore/mokly-storybook-integration` merges into `main`. No option is clearly best, because the options trade Serve speed, an unchecked fact, effort, and a rule of the primary Storybook branch.

- **Source:** Review.
- **Category:** Product bug.
- **Terms:**
  - **Folder graph:** the modules and their evaluated values of one
    Storybook folder under the Vite adapter. A module that two folders load
    has a copy in each graph.
  - **Declaring key:** a declaring module, an export name, and a member path.
    It identifies the copies of one value across folder graphs.
  - **Story registration:** the record that ties a story component to its
    stories entry. It holds the handle, an identity, the `contentSlots`
    value, and the `modules` map.
  - **Render input key:** a digest that decides whether Mokly can reuse the
    render of an entry.
- **Background:**
  - At the end of `describe`, `registrationInputs` computes one story
    registration for each stories entry with `storyRegistrationInputs`.
  - Its `modules` map gives, for each graph that can reach the component at
    that moment, the modules of that graph that define or export it. For a
    graph other than the graph of the stories file, the list comes from the
    declaring keys of the component. A key that leads to a value in that
    graph adds the modules that define or export that value. A graph where
    no key leads to a value gets no entry.
  - The core reads each registration in `story_bindings`:
    - An empty `modules` map puts the record into the shared input of every
      key of the graph.
    - A list for the graph attaches the record to each listed module that
      the graph holds. When the graph holds none, the record goes into the
      shared input.
    - A graph without an entry gets no input from the record.
  - The section "One Entry For Each Value" of
    `docs/protocol/mokly-vite-adapter-folder-graphs.md` says that a lookup
    reads the exports that its graph has at that time. "So a key also counts
    when a story loader first imports its declaring module."
    This rule is on the primary Storybook branch.
  - The section "Story Registrations" of
    `docs/protocol/mokly-sidecar-definitions.md` says that one record serves
    the lookup and the render keys. So each change that the lookup can see
    also moves the keys of the renders that can read it.
  - The section "Invalidation Through The Render Graph" of
    `docs/protocol/mokly-watch.md` has a rule for other graphs. A registration
    counts in each other graph where a key of its component leads to a value.
    The modules that define or export that value decide which keys it moves.
  - Design call I21 of track I, of 2026-11-30, says that one record serves
    the story lookup and the render keys. The record attaches to the modules
    that define or export the component in each folder graph.
  - Fix round 2 of 2026-11-30 changed only the identity of a registration
    whose component has no known module. The core now takes that identity
    from the handle and the import closure of the stories module. A
    registration with a known module, as in this item, keeps its identity
    and its `modules` map.
  - A render can only fetch a module that the Vite recipe of its graph
    recorded. Otherwise the replay fails with "Vite recipe has no recorded
    module fetch", in `replayGraph` of `vite-evaluate.ts`.
- **Problem:** A folder graph can load the declaring module of a story
  component only after `describe`, such as through a story loader's import.
  It then matches the story at lookup time, but the registration gives that
  graph no render key input.
  - A probe of 2026-11-30 drove the sidecar classes with two graphs, `app`
    and `central`. At describe time, the record had the modules
    `{"app":["cards.ts"]}`.
  - The lookup in `central` gave no entry before `central` loaded
    `cards.ts`, and `{"path":"library/card","contentSlots":true}` after it.
    The record still had no `central` entry.
  - A probe after fix round 2 gave the same result, with a digest as the
    identity of the record.
  - A read of `story_bindings` shows that the core then adds no input from
    the record to the keys of `central`. Nobody ran this case end to end.
- **Impact if no action:** An edit of that registration does not move the
  keys of the `central` renders that use the component. Examples are a new
  `component`, a new title, and a new `contentSlots` value. Serve and Changes
  can then reuse a stale render with the old usage record.
- **Root question:** How do the render keys of a folder graph follow a story
  registration that the lookups of the graph can match after `describe`?
- **Options:**
  - **A.** Give each graph without an entry the shared input. In
    `story_bindings`, treat a missing entry as an empty map. Each
    registration edit in one folder then moves every key of each other folder
    graph. Examples are an added stories file and a new title. Effort: Small.
  - **B.** At describe time, list for each graph the declaring modules of the
    component that its Vite recipe holds. Do this also when the graph has not
    evaluated them yet:
    - `story_bindings` then attaches the record to those modules in that
      graph.
    - A graph whose recipe holds no declaring module gets no entry, because
      its renders cannot load one.
    - Check first that the module records of the folder graph hold a module
      that a story loader imports, with its import edge. If they do not, B
      leaves the stale render, and A is the safe choice.
    - Test two folders and a late import on Vite.
    - Effort: Medium.
  - **C.** Record, with each cached render, each story registration that its
    lookups matched outside the list of its graph. Check those registrations
    again before the core reuses the render. Effort: Large.
  - **D.** Resolve the copy of each story registration in each graph once at
    describe time, and let the lookup read only that answer. A module that a
    graph loads after describe then gives no match. This drops the rule of
    the folder graphs page that a key counts when a story loader first
    imports its declaring module. Effort: Medium.
- **Left out:** Evaluate at describe time each module that a story loader can
  import. A loader can import a computed path, and early evaluation changes
  the module order that each Storybook gives.
- **Wider fix:** B. The list then covers each module that a render of the
  graph can load, so no later lookup can match outside it.
- **Previous examples:** The review of 2026-11-30 found that an edit of a
  stories meta did not move the keys of the screens that render its
  component. The fix of that finding added the story registration record and
  its `modules` map.
- **Related:**
  - [story-lookup-across-folder-graphs.md](./story-lookup-across-folder-graphs.md)
    shares code. Its option D applies its test to the per-graph `modules`
    lists, which B also changes, and its option F is D here. Land B and that
    item together, or apply its test inside the lists of B.
  - [folder-graph-key-projection.md](./folder-graph-key-projection.md) shares
    code: `story_bindings` gets the folder name that `build_folders` passes.
  - [installed-story-components-across-folder-graphs.md](./installed-story-components-across-folder-graphs.md)
    shares data. Its option B adds installed modules to the same lists.
- **Recommendation:** B. It keeps the lookup rule and the rule of one record,
  and it moves only the keys of the renders that can load the component. If
  the check of B fails, apply A.
- **Action:** ask the user, because no option is clearly best. A moves every
  key of the other folder graphs on each registration edit. B depends on
  module records that nobody checked for a late import. C is Large, and D
  drops a rule of the primary Storybook branch.
