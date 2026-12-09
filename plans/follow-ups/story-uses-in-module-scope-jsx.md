# Module-level JSX changes types or loses uses

- **Severity:** High. **Likelihood:** Common. **Effort:** Medium. **Confidence:** High. **Harder later:** No.
- **Kind:** Needs decision.
- **Added:** 2026-11-30, from the branch `calummoore/storybook-track-i-story-component-usage-mpng`, track I of the Storybook support plan, review finding 4, with its repeat, finding 83. Updated on 2026-11-30 from the re-check of finding 4 in review round 2.
- **Location:** `packages/mokly/src/sidecar/story-use.ts:171-219`, the `element` method, `:260-280`, the `forBody` method, and `:84-85`, the `readInvocation` field, `packages/mokly/src/sidecar/story-use-content.ts:51`, in `storyUseContent`, `packages/mokly/src/sidecar/story-class-renders.ts:39-40`, in `renderWithUsage` of the `attach` method, `packages/mokly/src/sidecar/describe.ts:219`, the `registrationInputs` call in `describe`, `docs/protocol/mokly-story-component-uses.md`, section "Rendering", `docs/guides/authoring/storybook.md`, sections "Keep React element types" and "JSX that records no use", and `tests/fixtures/sidecar/story-component-content.ts:111`, the `installed` case.
- **Reason:** On 2026-11-30 the user chose to decide every open follow-up item after the Storybook branch `calummoore/mokly-storybook-integration` merges into `main`. No option is clearly best, because each option drops covered uses or depends on a mechanism that nobody built.

- **Source:** Review.
- **Category:** Product bug.
- **Terms:**
  - **Story component use:** a JSX element whose type is the `component` of
    a stories file's meta. Mokly records it as an instance of that stories
    entry.
  - **Registration:** the step at the end of `describe` that tells Mokly
    which components the stories metas name. Mokly evaluates every module
    of the generation before this step.
  - **Compiled component:** a component that a repository-owned module
    defines at its top level, under a name or as its default export. Mokly
    instruments its body, so it keeps its own type.
  - **Mokly element:** a React element of a Mokly type that renders the
    original element inside Mokly's markers. A parent that checks
    `child.type` sees the Mokly element.
  - **Hidden invocation prop:** the Symbol-keyed prop that Mokly's JSX shim
    adds to a story component element. It carries the key, the invocation
    source, and the slots of the use.
- **Background:**
  - Mokly records story component uses only when the generation has
    stories.
  - Mokly evaluates the modules of a generation first. It registers the
    story components while it describes each stories file, and it finishes
    the registration in `registrationInputs`, at the end of `describe`.
  - A screen can create JSX in a module-level constant, such as
    `const saved = <Tab />`, and render it later. That JSX runs before
    registration.
  - Since fix round 1 of 2026-11-30, the JSX of every import source goes
    through `StoryUses.element`. This includes a module whose JSX import
    source is an installed runtime, such as `@emotion/react`. Before that
    round, such modules bypassed the shim.
  - After registration, an element whose type no story names stays a plain
    element, at `story-use.ts:182-184`.
  - Before registration, the shim cannot know whether a story names the
    type:
    - An element of a compiled component keeps its type. Its pending use
      goes into a weak map keyed by the props object of the element, at
      `story-use.ts:202`. `forBody` reads that map, at `:266`.
    - An element of a component that Mokly does not compile gets a Mokly
      element around it, at `story-use.ts:208-218`.
    - Both rules hold unless the selected JSX runtime replaces the type. Then
      the element gets no Mokly element and no pending use, at
      `story-use.ts:198-201` and `:209`.
  - The section "Rendering" of `docs/protocol/mokly-story-component-uses.md`
    requires that a compiled component keeps its type, also as a use and as
    content. Only a supplied HTML element, a supplied element of an
    uncompiled component, and a use of an uncompiled story component render
    through a Mokly element.
  - `cloneElement` copies the props into a new object. React freezes each
    element, so Mokly cannot change an element after it exists.
  - The `installed` case of `tests/fixtures/sidecar/story-component-content.ts`
    covers a module-level use of an installed story component, the
    `const saved = <Installed>` line at line 111. Its use and its slot record
    today.
- **Problem:**
  - Before registration, the shim puts a Mokly element around each early
    element of an uncompiled component, also when no story names its type.
    A parent that keeps only children of one type can then drop a saved
    child, such as a saved `<LibraryTab />` of an installed package.
  - The pending use of an early compiled story element lives under its props
    object. So `cloneElement(saved, { label: "Edited" })` records no use. The
    same clone made after registration records its use.
  - A module-level compiled story element loses its invocation source when
    another use receives it as content. The content step, at
    `story-use-content.ts:51`, reads the use through `readInvocation` of the
    runtime, at `story-use.ts:84-85`. That reader checks the hidden
    invocation prop and the props copies of an installed JSX factory, but not
    the map of early elements.
  - The re-check of 2026-11-30 reproduced all three symptoms on esbuild, on
    Vite, and with an `@emotion/react` import source:
    - A saved `<Slottable>` that no story names, under a parent that filters
      by type, rendered `<nav>Late lib</nav>` with use records. The plain
      render was `<nav>Saved libLate lib</nav>`.
    - A `cloneElement` copy of a saved compiled `Tab` recorded no instance.
      The same copy made during the render recorded `Tab-s`.
    - A saved `Tab` that a screen passes as content to `Tabs` recorded
      `Tab-s` with no `source`.
  - A module-level element of a compiled class story component with
    `static defaultProps` records no use. React gives the class a copy of the
    props made with `Object.assign`, so the early map does not find it, at
    `story-class-renders.ts:39-40`. This has the cause of the second symptom.
    Commit `00527b327`, before fix round 1, had it too.
  - The sections "Keep React element types" and "JSX that records no use" of
    `docs/guides/authoring/storybook.md` do not state these limits of
    module-level JSX.
- **Impact if no action:** Moving JSX into a module-level constant can change
  the rendered screen or remove a story use from the catalogue. A new stories
  file that names an unrelated component can change a screen's rendered
  output. This holds also in modules whose JSX import source is an installed
  runtime. There, a parent that filters by type now also drops a saved
  unrelated child. An early element whose type the runtime replaces gets no
  Mokly element.
- **Root question:** How does an element that exists before Mokly knows the
  story components keep the product's type, and keep its use evidence when
  React copies it?
- **Options:**
  - **A.** Attach copyable pending metadata to instrumented elements. Delay
    the fallback for other early elements until registration confirms that
    they are story components. Effort: Medium.
  - **B.** Use one element creation path that supports pending registration.
    Keep compiled and unrelated types intact, and resolve a fallback only for
    a confirmed story type that needs it. Cover both a cloned saved element
    and a filtered unrelated child. The check of 2026-11-30 found that A and
    B are one approach. Every JSX import source now goes through
    `StoryUses.element`, so the single path of B exists. Effort: Medium.
  - **C.** Resolve the story component registrations before Mokly evaluates
    the consumer elements. Keep undecided elements in their original type
    while Mokly resolves shared dependencies and cycles. This changes module
    loading, and it must keep the evaluation order across cycles. Effort:
    Large.
  - **D.** Create a Mokly element only after a positive registration lookup.
    Keep the deferred record for instrumented bodies, and carry the pending
    data in the copyable hidden invocation prop. Document the limit: an early
    use of a story component that Mokly does not compile records nothing.
    Also document that a runtime that copies the props loses the pending data.
    Put that limit next to the rule for replaced types in the section
    "Compiled JSX Only" of `docs/protocol/mokly-story-component-uses.md`. This
    removes coverage that the `installed` fixture case tests. Effort: Medium.
  - **E.** Return a Mokly-owned unfrozen copy for each element made before
    registration. After registration, give each copy the result that the
    same JSX gets after registration. That late result includes the two
    factory cases: a runtime that replaces the type, and a runtime that
    copies the props. React 19.2.3 renders such a copy without a warning.
    Effort: Medium.
  - **F.** Read the `component` import of each stories file statically before
    compilation. Effort: Large.
  - **G.** Make `readInvocation` also read the map of early elements. G fixes
    only the third symptom, and it fits every other option. Effort: Small.
- **Left out:**
  - Drop all module-level uses. The feature already supports saved elements,
    a saved installed story component included.
  - Render through React's reconciler. The section "Rendering" rejects it,
    because Mokly ships no private React runtime.
  - Keep the early Mokly element for every uncompiled type. It fails the
    goal.
  - Record an early use later, with no Mokly element. An uncompiled story
    component places its markers only through its own Mokly element.
  - Change an element after registration. React freezes each element.
- **Wider fix:** E. Each early element gets the late result once Mokly knows
  the story components.
- **Previous examples:** The design work of track I found that a parent that
  keeps only children of one type drops a child behind a Mokly element. The
  spike of 2026-11-28 showed why use data must survive `cloneElement`. The
  saved-element fixture renders the original object directly, at
  `tests/fixtures/sidecar/story-usage/screen.mockup.tsx:7` and `:27`.
- **Related:**
  - [content-slots-switch-and-mokly-elements.md](./content-slots-switch-and-mokly-elements.md)
    waits for this answer. It changes the same code and the same guide
    section. Build its option D on the one element path of this answer.
  - [story-uses-with-empty-refs.md](./story-uses-with-empty-refs.md) shares
    code. `createSupplied` reads the map of early elements when it records a
    ref use, and the ref lookup keeps its own candidates of module-level
    elements. Its fix must also work before registration.
  - [story-slot-placements-with-different-inputs.md](./story-slot-placements-with-different-inputs.md)
    shares code: its rule must not depend on how a `cloneElement` copy got
    its invocation.
  - [story-uses-with-replaced-jsx-types.md](./story-uses-with-replaced-jsx-types.md)
    shares the attachment step of the shim. Put the early rule into that one
    step.
  - [story-lookup-across-folder-graphs.md](./story-lookup-across-folder-graphs.md)
    shares code: the story lookup decides whether an early element gets a
    Mokly element.
  - [story-uses-from-props-copying-jsx-runtimes.md](./story-uses-from-props-copying-jsx-runtimes.md)
    has the same class of key. Its table of factory copies is also keyed by
    the props object, so a `cloneElement` copy loses its use. A fix that
    carries each use in the element itself serves both items.
  - [story-class-render-assignments.md](./story-class-render-assignments.md)
    shares code: the `static defaultProps` case reads the early map in the
    same wrapped class render.
  - [story-compile-rule-for-lowercase-bindings.md](./story-compile-rule-for-lowercase-bindings.md)
    shares the code path. A component with a lowercase binding is not
    compiled, so its module-level elements get Mokly elements here.
  - [story-ref-candidates-from-unrendered-elements.md](./story-ref-candidates-from-unrendered-elements.md)
    and [story-ref-ambiguity-rule.md](./story-ref-ambiguity-rule.md) share
    code: the ref lookup also matches the candidates of module-level
    elements.
  - [story-class-initialization-slots.md](./story-class-initialization-slots.md):
    the same class hook at `story-class-renders.ts:39-40`, for the slots that a
    class reads outside `render`. A change of the hook must keep both fixes.
  - [story-content-identity-keys.md](./story-content-identity-keys.md): a
    weak link. Its option C rewrites the `elementSlot` function of
    `story-use-content.ts`. That function holds the content step at line 51,
    where the third symptom here starts. Neither item waits for the other.
  - [storybook-guide-passes-300-lines.md](./storybook-guide-passes-300-lines.md):
    the same file, `docs/guides/authoring/storybook.md`. That item splits the
    guide into pages by concept. Its options A and B move the sections "Keep
    React element types" and "JSX that records no use" to a new page, such as
    `authoring/story-uses.md`. The **Location** here names both sections. No
    option here changes the text of those sections. The branch that lands second
    updates the path. Neither item waits for the other.
- **Recommendation:** E. It gives each early element the late result when
  Mokly knows the story components, fixes all three symptoms, and keeps the
  fallback for installed story components.
- **Action:** ask the user, because no option is clearly best. B and D drop
  the module-level uses of installed story components that the `installed`
  fixture case covers. E depends on an unfrozen element copy, and F needs a
  static read of each stories file.
