# Folder graphs can pick the wrong story

- **Severity:** High. **Likelihood:** Rare. **Effort:** Medium. **Confidence:** High. **Harder later:** No.
- **Kind:** Needs decision.
- **Added:** 2026-11-30, from the branch `calummoore/storybook-track-i-story-component-usage-mpng`, track I of the Storybook support plan, review finding 5, with its repeat, finding 84. Updated on 2026-11-30 from the re-check of finding 5 in review round 2.
- **Location:** `packages/mokly/src/sidecar/story-components.ts:132-172`, the `matches` and `entry` methods, and `:96-121`, the `registrationInputs` method, `packages/mokly/src/sidecar/story-registration-inputs.ts:50-79`, the keys and the per-graph `modules` lists in `storyRegistrationInputs`, `packages/mokly/src/sidecar/registry-bridge.ts:137-144`, the `componentMatcher` method, and `:193-226`, the `get` method, `packages/mokly/src/sidecar/registry-paths.ts:81-91`, the `matchesComponentChain` function, `docs/protocol/mokly-vite-adapter-folder-graphs.md`, section "One Entry For Each Value", `docs/protocol/mokly-story-component-uses.md`, section "Story Components", and `docs/protocol/mokly-sidecar-definitions.md`, section "Story Registrations".
- **Reason:** On 2026-11-30 the user chose to decide every open follow-up item after the Storybook branch `calummoore/mokly-storybook-integration` merges into `main`. The recommended option drops the first-match fallback of the folder graph rule, and no recorded user decision covers that change.

- **Source:** Review.
- **Category:** Product bug.
- **Terms:**
  - **Story component use:** a JSX element whose type is the `component` of
    a stories file's meta. Mokly records it as an instance of that stories
    entry.
  - **Folder graph:** the modules and their evaluated values of one
    Storybook folder. A module that two folders load has a copy in each
    graph.
  - **Declaring key:** a declaring module, an export name, and a member path.
    It identifies the copies of one value across folder graphs.
  - **Registration:** a value that Mokly ties to a catalogue entry: a
    definition, or the `component` of a stories meta.
- **Background:**
  - On 2026-11-27 the user chose one folder graph for each Storybook folder,
    in decision 18e of the Storybook work. The section "Folder Graphs" of
    `docs/protocol/mokly-vite-adapter-folder-graphs.md` states it.
  - The section "One Entry For Each Value" of
    `docs/protocol/mokly-vite-adapter-folder-graphs.md` gives the match rule.
    A copy of a registered value matches its entry when any of its keys is
    also a key of the registered copy.
  - The keys of a copy can match several registered values. The copy then
    takes the only one whose keys lead to no other value in its graph. When
    no value or more than one value passes this test, the copy takes the
    first match. The first match puts the value itself before its inner
    `memo` or `forwardRef` type, and then takes the first key in sorted
    order.
  - The same section says that the lookup of the `component` of a stories
    meta uses these keys too.
  - The definition lookup applies this rule, in `get` at
    `registry-bridge.ts:193-226`. Commit `bc8205768` of track H fixed the rule
    there, with the test at `tests/sidecar_registry_bridge.test.ts:209`.
  - When the metas of several stories entries name one component, its uses
    are instances of the entry whose path sorts first. The section "Story
    Components" of `docs/protocol/mokly-story-component-uses.md` states this
    rule.
  - `registrationInputs` computes the keys of each story registration once,
    at describe time. Each story record then holds its handle, its path, its
    `contentSlots` value, and its keys.
  - The same keys build the per-graph `modules` list of each story record,
    at `story-registration-inputs.ts:59-79`. The core reads those lists for
    the render input keys. A key that leads to a value in a graph adds the
    modules of that graph that define or export the value.
  - Since fix round 2 of 2026-11-30, both lookups use one containment
    relation, `matchesComponentChain`. Two chains of `memo` and `forwardRef`
    wrappers match when one chain holds the first member of the other. A
    sibling wrapper, such as `forwardRef(X)` for a story of `memo(X)`, is no
    longer a use across folder graphs.
  - The story lookup, `matches` in `story-components.ts`, collects each local
    registration whose chain matches the type. Then it adds each registration
    from another graph with any key that resolves into that relation, through
    `componentMatcher`. `entry` takes the lowest path of all.
  - A missing definition match fails the render with "unexported component",
    at `packages/mokly/src/authoring/components.ts:35-38`. A missing story
    match only drops an instance.
- **Problem:**
  - The story lookup accepts any matching key. It drops the evidence that
    another key of the same registration leads to another component.
  - For example, a shared module exports `CardA`, `CardB`, and an alias. The
    alias leads to `CardA` in one graph and to `CardB` in another. When the
    path of the story of `CardA` sorts first, Mokly can record a copy of
    `CardB` as a use of that story.
  - The checks of 2026-11-30 reproduced three cases, before and after fix
    round 1. A read-only probe of the sidecar classes after fix round 2 gave
    the same entries in all three cases:
    - A copy of `CardB` records a use of the story of `CardA` when `CardB`
      has no story. The first-match fallback applies to story components
      too.
    - A `memo(Card)` story beside a `Card` story gives the wrong entry. A
      copy of `Card` takes the `memo(Card)` story in both lookups, because
      the path of that story sorts first. The ranking of `RegistryBridge.get`
      picks the `Card` story for the same copy, because a key of the
      `memo(Card)` story leads to another value.
    - A local `CardB` story loses to the conflicting `CardA` story, because
      local identity matches stay outside the ranking.
  - Several registrations can pass the folder graph test. Neither protocol
    page says which rule a story lookup then applies: the first match by key,
    or the first path. See the section "One Entry For Each Value" of
    `docs/protocol/mokly-vite-adapter-folder-graphs.md`.
- **Impact if no action:** Usage lists and Changes can attribute a screen to
  the wrong story. The use can also take the `contentSlots` setting of that
  story. The per-graph `modules` lists use the same any-key rule, so they can
  attach a registration to extra modules.
- **Root question:** Which stories entry, if any, matches a copy of a
  component when the keys of a story component lead to other components in
  other graphs?
- **Options:**
  - **A.** Apply the protocol's candidate ranking inside the story lookup,
    before it sorts the aliases of the selected component. This duplicates
    the existing ranking. Effort: Small.
  - **B.** Share the candidate ranking through `RegistryBridge`, and select
    the first story path among the entries of the matched component. Extend
    the conflicting-export regression test to cover story uses. Each record
    already carries its path and `contentSlots`, so B is a little simpler
    than its first text said. Effort: Medium.
  - **C.** Put all registrations into one typed index with explicit rules for
    ordinary definitions and story aliases. This reaches the wrapper and link
    lookups too, and `storyRegistrationInputs` becomes one more consumer. C
    can start from `DeclaringPathIndex`, at `registry-paths.ts:25-43`.
    Effort: Large.
  - **D.** Share a test for each candidate through `RegistryBridge` that
    compares whole chains:
    - In `matches`, keep each local identity match. Also keep each story from
      another graph whose present keys all lead to the component of the copy.
    - Apply the same test to the per-graph `modules` lists of
      `story-registration-inputs.ts:59-79`. Or state that a list can hold
      extra modules, which only causes extra renders.
    - Drop the first-match fallback for story components, and state the
      rule. The statement also covers the `modules` field in the section
      "Story Registrations" of `docs/protocol/mokly-sidecar-definitions.md`.
    - Test four cases.
    - This changes a protocol rule. Effort: Medium.
  - **E.** Use one shared ranking with a reverse test for both lookups. This
    changes the definition lookup that track H built. Effort: Large.
  - **F.** Resolve the copy of each story record in each graph once at
    describe time, with the test of D. This drops a rule of the section "One
    Entry For Each Value". That rule says that a lookup reads the exports that
    its graph has at that time. F is not recommended. Effort: Medium.
- **Left out:**
  - Consider only the first export, or only local identity. Both lose valid
    matches when folders load different declaring exports.
  - Evaluate each stories file in every graph. A story would then compile
    with the setup of another folder. On 2026-11-06 the user chose that
    stories compile as in their own Storybook.
  - Key the match by the import binding of the meta. Only the graph that
    evaluates the stories file has that binding.
- **Wider fix:** E. One shared ranking with a reverse test serves both
  lookups.
- **Previous examples:** Commit `bc8205768` fixed the same conflict for
  registered definitions, with the test at
  `tests/sidecar_registry_bridge.test.ts:209`.
- **Related:**
  - [story-uses-in-module-scope-jsx.md](./story-uses-in-module-scope-jsx.md)
    shares code. The rule must live in the one lookup that both the choice of
    a Mokly element and the choice of the entry read.
  - [story-uses-with-empty-refs.md](./story-uses-with-empty-refs.md) shares
    code. The ref lookup asks whether a type has a story, so its fix must
    call the same ranked lookup.
  - [story-ref-ambiguity-rule.md](./story-ref-ambiguity-rule.md) shares code
    for the same reason: the filter of `find` asks whether a type has a
    story.
  - [story-registration-keys-for-late-loaded-modules.md](./story-registration-keys-for-late-loaded-modules.md)
    shares code. Its option B also changes the per-graph `modules` lists,
    and its option D is F here. Land D here and B there together.
  - [installed-story-components-across-folder-graphs.md](./installed-story-components-across-folder-graphs.md)
    shares code. Its option B adds keys for installed values, so the rule of
    this item then also ranks installed keys.
  - [vite-split-clause-declaring-files.md](./vite-split-clause-declaring-files.md)
    shares a file. It changes the `split` method of `registry-bridge.ts`,
    not `get`. Neither item waits for the other.
  - [folder-graph-key-projection.md](./folder-graph-key-projection.md) reads
    the lists that this item decides. It does not wait for this answer.
- **Recommendation:** D. B keeps the first-match fallback, so a copy of
  `CardB` still records a use of the story of `CardA` when `CardB` has no
  story. If the user keeps the fallback, apply B with whole-chain comparison.
  Also count local identity as a passing candidate, and state in the protocol
  which rule a story lookup applies.
- **Action:** ask the user, because D drops the first-match fallback of the
  folder graph rule in the protocol, and no recorded user decision covers
  that change.
