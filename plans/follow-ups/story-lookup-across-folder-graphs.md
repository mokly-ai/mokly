# Folder graphs can pick the wrong story

- **Severity:** High. **Likelihood:** Rare. **Effort:** Medium. **Confidence:** High. **Harder later:** No.
- **Kind:** Needs decision.
- **Added:** 2026-11-30, from the branch `calummoore/storybook-track-i-story-component-usage-mpng`, track I of the Storybook support plan, review finding 5, with its repeat, finding 84.
- **Location:** `packages/mokly/src/sidecar/story-components.ts:88-129`, the `handles` and `entry` methods, `packages/mokly/src/sidecar/registry-bridge.ts:142-148`, the `componentMatcher` method, and `:196-230`, the `get` method, `docs/protocol/mokly-vite-adapter-folder-graphs.md:140-144`, and `docs/protocol/mokly-story-component-uses.md:19-26`.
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
    in decision 18e of the Storybook support plan.
  - The section "One Entry For Each Value" of
    `docs/protocol/mokly-vite-adapter-folder-graphs.md` gives the match rule.
    A copy of a registered value matches its entry when any of its keys is
    also a key of the registered copy.
  - The keys of a copy can match several registered values. The copy then
    takes the only one whose keys lead to no other value in its graph. When
    no value or more than one value passes this test, the copy takes the
    first match. The first match puts the value itself before its inner `memo` or
    `forwardRef` type, and then takes the first key in sorted order.
  - The same section says that the lookup of the `component` of a stories
    meta uses these keys too.
  - The definition lookup applies this rule, at `registry-bridge.ts:196-230`.
    Commit `bc8205768` of track H fixed the rule there, with the test at
    `tests/sidecar_registry_bridge.test.ts:198`.
  - When the metas of several stories entries name one component, its uses
    are instances of the entry whose path sorts first. The section "Story
    Components" of `docs/protocol/mokly-story-component-uses.md` states this
    rule.
  - The story lookup, at `story-components.ts:88-129`, collects each local
    registration of the type. Then it adds each registration from another
    graph that has any key that leads to the component of the copy. It takes
    the lowest path of all.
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
  - The check of 2026-11-30 reproduced three cases:
    - A copy of `CardB` records a use of the story of `CardA` when `CardB`
      has no story. The first-match fallback applies to story components
      too.
    - A `memo(Card)` story beside a `Card` story gives the wrong entry. The
      test compares the target of a key only with the chain of the requested
      value.
    - A local `CardB` story loses to the conflicting `CardA` story, because
      local identity matches stay outside the ranking.
  - Several registrations can pass the folder graph test. Neither protocol
    page says which rule a story lookup then applies: the first match by key,
    or the first path. See `docs/protocol/mokly-vite-adapter-folder-graphs.md:140`.
- **Impact if no action:** Usage lists and Changes can attribute a screen to
  the wrong story. The use can also take the `contentSlots` setting of that
  story.
- **Root question:** Which stories entry, if any, matches a copy of a
  component when the keys of a story component lead to other components in
  other graphs?
- **Options:**
  - **A.** Apply the protocol's candidate ranking inside the story lookup,
    before it sorts the aliases of the selected component. This duplicates
    the existing ranking. Effort: Small.
  - **B.** Share the candidate ranking through `RegistryBridge`, and select
    the first story path among the entries of the matched component. Extend
    the conflicting-export regression test to cover story uses. Effort:
    Medium.
  - **C.** Put all registrations into one typed index with explicit rules for
    ordinary definitions and story aliases. This reaches the wrapper and link
    lookups too. Effort: Large.
  - **D.** Share a test for each candidate through `RegistryBridge` that
    compares whole chains. In the story lookup, keep each local identity
    match. Also keep each story from another graph whose present keys all
    lead to the component of the copy. Drop the first-match fallback for story
    components, state the rule, and test four cases. This changes a protocol
    rule. Effort: Medium.
  - **E.** Use one shared ranking with a reverse test for both lookups. This
    changes the definition lookup that track H built. Effort: Large.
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
  `tests/sidecar_registry_bridge.test.ts:198`.
- **Related:**
  - [story-uses-in-module-scope-jsx.md](./story-uses-in-module-scope-jsx.md)
    shares code. The rule must live in the one lookup that both the choice of
    a Mokly element and the choice of the entry read.
  - [story-uses-with-empty-refs.md](./story-uses-with-empty-refs.md) shares
    code. The ref lookup asks whether a type has a story, so its fix must
    call the same ranked lookup.
- **Recommendation:** D. B keeps the first-match fallback, so a copy of
  `CardB` still records a use of the story of `CardA` when `CardB` has no
  story. If the user keeps the fallback, apply B with whole-chain comparison.
  Also count local identity as a passing candidate, and state in the protocol
  which rule a story lookup applies.
- **Action:** ask the user, because D drops the first-match fallback of the
  folder graph rule in the protocol, and no recorded user decision covers
  that change.
