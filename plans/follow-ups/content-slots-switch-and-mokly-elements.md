# The `contentSlots` switch leaves some Mokly elements

- **Severity:** Medium. **Likelihood:** Rare. **Effort:** Medium. **Confidence:** High. **Harder later:** No.
- **Kind:** Needs decision.
- **Added:** 2026-11-30, from the branch `calummoore/storybook-track-i-story-component-usage-mpng`, track I of the Storybook support plan, review finding 87, its wider fix: option D of its check, with options E and F. Updated on 2026-11-30 from the re-check of finding 4 in review round 2.
- **Location:** `packages/mokly/src/sidecar/story-use.ts:208-218`, the Mokly element path of the `element` method, `packages/mokly/src/sidecar/story-use-content.ts:79-93`, `packages/mokly/src/sidecar/story-use-instance.ts:73-84`, in `prepareStoryUse`, `packages/mokly/src/authoring/components.ts:117-144`, the `wrapSlot` function, `docs/protocol/mokly-story-component-uses.md`, sections "Rendering" and "Content Without Slots", `docs/protocol/mokly-storybook-setup.md`, section "Globals For Views", and `docs/guides/authoring/storybook.md`, section "Keep React element types".
- **Reason:** On 2026-11-30 the user chose to decide every open follow-up item after the Storybook branch `calummoore/mokly-storybook-integration` merges into `main`. The recommended option changes the Rendering rule of the story uses page, and no recorded user decision covers that change.

- **Source:** Review.
- **Category:** Product bug.
- **Terms:**
  - **Story component use:** a JSX element whose type is the `component` of
    a stories file's meta. Mokly records it as an instance of that stories
    entry.
  - **`contentSlots`:** the boolean field of the `mokly` parameter of a
    stories entry. With `false`, the uses of the entry get no implicit slots,
    and Mokly puts no element around their content.
  - **Mokly element:** a React element of a Mokly type that renders the
    original content inside Mokly's markers. A parent that checks
    `child.type` sees the Mokly element.
  - **Compiled component:** a component that Mokly compiles, under the rule of
    the section "Rendering" of the story uses page. Mokly instruments its
    body, so it keeps its own type.
  - **Declared slot:** a prop that a `defineComponent` wrapper names in its
    `slots` list. A wrapper takes React content only through such props.
- **Background:**
  - By default, each element that a screen supplies to a story component use
    is its own implicit slot. A supplied HTML element, or a supplied element
    of a component that Mokly does not compile, then renders through a slot
    Mokly element.
  - A component that keeps only children of one type, such as a `Tabs` that
    keeps only its `Tab` children, drops a Mokly element.
  - Design call I16 of track I, of 2026-11-28, added `contentSlots` for such a
    component. The region of each use of an entry with `contentSlots: false`
    is transparent in the caller's comparison.
  - The switch only skips the slots that the use of the entry itself would
    add, at `story-use-instance.ts:73-84`.
  - Four kinds of Mokly element can still reach a component whose entry sets
    `contentSlots: false`:
    - A use of a story component that Mokly does not compile renders through
      its own Mokly element, at `story-use.ts:208-218`. Design call I14 of
      2026-11-28 keeps that element.
    - A use whose entry keeps content slots puts a slot Mokly element around
      a supplied HTML element. It does the same for a supplied element of an
      uncompiled component, at `story-use-content.ts:79-93`. Its component
      can pass that Mokly element on in the content of another use.
    - A `defineComponent` wrapper puts one `Slot` element in place of the
      whole content of a declared slot, at
      `packages/mokly/src/authoring/components.ts:117-144`. When the wrapper
      passes that slot on to a use of the entry, the receiving component
      sees the `Slot` element.
    - Before registration, the shim puts a Mokly element around each
      module-level element of an uncompiled component. It does so also when
      no story names its type. When a screen passes such a saved
      element to a use of the entry, the receiving component sees the Mokly
      element. The re-check of 2026-11-30 found this kind.
  - A check of 2026-11-30 reproduced the second kind. A type-checking
    receiver with `contentSlots: false` matched 0 children with stories and 1
    without.
  - On 2026-11-30 the track I branch applied option C below. The section "Content
    Without Slots" of `docs/protocol/mokly-story-component-uses.md`, the
    setup page, and the guide limit the promise of the switch. They name the
    first two kinds, each with its author action:
    - Make the story component of the child one that Mokly compiles.
    - Set `contentSlots: false` also on the stories entry of each component
      that passes the content on.
  - The docs do not name the third kind. It has no clean author action,
    because a wrapper takes React content only through declared slots.
  - The docs do not name the fourth kind either. Its author action is to
    create the element during the render, not at module level.
  - Design call I13 of 2026-11-28, changed on 2026-11-30, limits the compiled
    components. Mokly compiles only a component that a repository-owned module
    defines at its top level, under a name or as its default export. A
    top-level `let` or `var` binding, a value inside a TypeScript-only
    assertion such as `as` or `satisfies`, and a top-level assignment to such
    a binding count as top-level definitions too. The section "Rendering" of
    `docs/protocol/mokly-story-component-uses.md` states this rule.
  - The guard part of I13 is in the section "Class Renders" of the same page.
    A class instance that already has its own `render` accessor, or its own
    `render` that is neither configurable nor writable, stays unchanged. It
    renders as in the product, and its use records nothing.
- **Problem:** A component that checks the types of its children can still
  render differently from the product when its stories entry sets
  `contentSlots: false`. The author must find which kind of Mokly element
  reaches it. The second action also turns off the slots of another entry,
  and the third kind has no action.
- **Impact if no action:** An author can set the switch and still get a
  different render, such as a `Tabs` that drops a child. The second action
  makes the uses of another component transparent too.
- **Root question:** How does a component that checks the types of its
  children render as in the product when its stories entry turns content
  slots off?
- **Options:**
  - **A.** Limit the promise in the guide and the protocol to the Mokly
    elements that content slots add. State that an uncompiled story
    component use keeps its own Mokly element. C replaced A, because A misses
    the passed-on slot element and gives no action. Effort: Small.
  - **B.** Make the switch keep the original type also for children that
    already have a Mokly element of a story use. This needs another way to
    record those children. No known mechanism builds B, and D is its working
    form. Effort: Large.
  - **C.** Limit the promise to the Mokly elements that the content slots of
    the entry's own uses add. Name the remaining kinds, and give the author
    actions, in the guide, the story uses page, and the setup page. The
    branch applied C on 2026-11-30 for the first two kinds. Effort: Small.
  - **D.** One helper records the original of each Mokly element, and a
    receiver with `contentSlots: false` restores the originals. A restored
    element writes no markers, so it records no use and no slot placement in
    that receiver. D covers all four kinds. This changes the Rendering rule,
    which holds design call I14. Effort: Medium.
  - **E.** Instrument top-level object members as components too. This changes
    the rule of the section "Rendering", which holds design call I13. It
    covers only part of the first kind. Effort: Large.
  - **F.** Give a render warning when a receiver with `contentSlots: false`
    gets a Mokly element. This adds a warning. Effort: Medium.
- **Left out:**
  - Turn off the use tracking of these children, such as with a switch on
    the stories entry of the child. The section "Content Without Slots"
    rejects such a switch, because the page of the component then loses its
    usage list.
- **Wider fix:** D. One helper covers every kind of Mokly element, so the
  switch keeps its promise without an author action.
- **Previous examples:** Design calls I14 and I16 of 2026-11-28 record the
  Mokly element of an uncompiled use and the content slot switch separately.
- **Related:**
  - [story-uses-in-module-scope-jsx.md](./story-uses-in-module-scope-jsx.md)
    is work that this item waits for. It changes the same code and the same
    guide section. Build D on the one element path of its answer. Its answer
    also decides whether the fourth kind stays: its option E gives a saved
    element whose type no story names no Mokly element.
  - [story-content-container-copies.md](./story-content-container-copies.md)
    shares code with D, which also reads the content copies.
  - [story-uses-with-replaced-jsx-types.md](./story-uses-with-replaced-jsx-types.md)
    changes the same docs: its option E adds another kind of Mokly element.
  - [story-compile-rule-for-lowercase-bindings.md](./story-compile-rule-for-lowercase-bindings.md)
    has the same effect. A component with a lowercase binding is not
    compiled, so its elements reach such a receiver as Mokly elements.
  - [story-content-identity-keys.md](./story-content-identity-keys.md): the same
    `elementSlot` function. Option C of that item removes the Mokly element that
    the switch handles here.
  - [factory-binding-original-identity.md](./factory-binding-original-identity.md):
    a weak link. Its option A gives a `require` call result no wrapper, so
    the uses of such a component render through their own Mokly element, the
    first kind here, at `story-use.ts:208-218`. D here restores the original
    of such an element too. Neither item waits for the other.
  - [storybook-guide-passes-300-lines.md](./storybook-guide-passes-300-lines.md):
    the same file, `docs/guides/authoring/storybook.md`. That item splits the
    guide into pages by concept. Its options A and B move the section "Keep
    React element types", which the **Location** here names, to a new page, such
    as `authoring/story-uses.md`. Options A and C here change the text of that
    section, and that text then goes to the page that takes the section. The
    branch that lands second updates the path. Neither item waits for the other.
- **Recommendation:** D. It makes the switch keep its promise for all four
  kinds, with no author action. If the user keeps C, add the third and the
  fourth kind to the three pages. Say that the third kind has no author
  action, and give the action of the fourth kind.
- **Action:** ask the user, because D changes the Rendering rule of the story
  uses page, and no recorded user decision covers that change. E changes the
  rule of the section "Rendering", which holds design call I13, and F adds a
  warning.
