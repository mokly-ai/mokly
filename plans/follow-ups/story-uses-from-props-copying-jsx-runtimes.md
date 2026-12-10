# Props-copying JSX runtimes lose cloned story uses

- **Severity:** Low. **Likelihood:** Rare. **Effort:** Small. **Confidence:** High. **Harder later:** No.
- **Kind:** Fix after merge.
- **Added:** 2026-11-30, from the branch `calummoore/storybook-track-i-story-component-usage-mpng`, track I of the Storybook support plan, review round 2, the re-checks of findings 82 and 4.
- **Location:** `packages/mokly/src/sidecar/story-use.ts:203-204`, the `factoryCopies` entry in the `element` method, `:84-85`, the `readInvocation` field, and `:47`, the `factoryCopies` field, `packages/mokly/src/sidecar/jsx-module-source.ts:10-68`, the `jsxModuleSource` function, and `docs/protocol/mokly-story-component-uses.md`, section "Compiled JSX Only", which states design call I20 of track I.
- **Reason:** Only a module whose JSX runtime copies the props, with a clone by a parent that has no story, meets the bug. The fix costs the same after the merge.

- **Source:** Review.
- **Category:** Product bug.
- **Terms:**
  - **Story component use:** a JSX element whose type is the `component` of
    a stories file's meta. Mokly records it as an instance of that stories
    entry.
  - **JSX import source:** the package whose `jsx-runtime` creates the
    elements of a module. A `@jsxImportSource` pragma or the Vite setup
    selects it.
  - **Hidden invocation prop:** the Symbol-keyed prop that Mokly adds to a
    story component element. It carries the key, the invocation source, and
    the slots of the use to the instrumented body.
  - **Props-copying runtime:** a JSX runtime that copies the props into a new
    object without Symbol keys, such as with `Object.entries` or `for...in`,
    before it creates the element.
- **Background:**
  - Design call I20 of track I, of 2026-11-30, says that a repository module
    records its story component uses whatever its JSX import source is. This
    holds on both compile paths. The selected runtime still creates each
    element and applies its styling. Its reason: usage must not depend on the JSX
    runtime of a module. The section "Compiled JSX Only" of the story uses
    page states the same rule.
  - When the generation has stories, Mokly sends each JSX runtime import of a
    repository module to a Mokly JSX module, made by `jsxModuleSource`. That
    module calls `StoryUses.element` with the factory of the selected
    runtime.
  - `element` creates a story component element through that factory, with
    the hidden invocation prop in its props. React's own `jsx` keeps the
    props object, so the element keeps the prop. `cloneElement` copies the
    props with `Object.assign`, which keeps Symbol keys, so a clone keeps the
    use.
  - A props-copying runtime drops the hidden invocation prop. For such an
    element, `element` keeps the use in the `factoryCopies` weak map, keyed
    by the props object of the element. `readInvocation` reads that map when
    the hidden prop is missing.
  - `cloneElement` gives the copy a new props object, so the map does not
    find the use of the copy.
- **Problem:** A clone that a parent without a story makes of such an
  element records no use. A probe of 2026-11-30 used a fixture runtime whose
  `jsxDEV` calls React's `jsx` with
  `{ ...Object.fromEntries(Object.entries(props)) }`.
  - `<Wrap><Badge className="custom" /></Wrap>`, where `Wrap` returns
    `React.cloneElement(children, { title: "cloned" })`, recorded `["Badge"]`
    with React's runtime and `[]` with the props-copying runtime. This held
    on esbuild and on Vite.
  - Without the clone, both runtimes recorded `["Badge"]`.
  - The HTML was the same in every case.
  - So the record depends on the JSX runtime of the module, against design
    call I20.
- **Impact if no action:** The page of the component misses the screens that
  clone its elements in such modules. An edit of its own render shows as a
  change of each such screen, not once on its page. The output stays in the
  comparison of the screen.
- **Root question:** How does a `cloneElement` copy of a story component
  element record its use whatever JSX runtime created the element?
- **Options:**
  - **A.** Look at each element that the selected runtime returns with the
    requested type. When its props lack the hidden invocation prop, create
    one more element through React's own `jsx`. Give it the same type, key,
    and props, with the hidden prop added, and return it. Remove the `factoryCopies` table.
    The props that the runtime made, and so its styling, stay unchanged. A
    runtime that puts other fields on its element object loses them. Test
    the clone case with a props-copying fixture runtime on both compilers.
    Effort: Small.
  - **B.** State the limit in the story uses page and the Storybook guide. In
    a module whose JSX runtime copies the props, a `cloneElement` copy records
    no use. This changes the rule of the section "Compiled JSX Only", which
    holds design call I20. Effort: Small.
- **Left out:** Only A and B are real, because every other carrier is
  visible to parents or misses a changed clone.
  - Match the props of a clone key by key against the recorded copies, as
    the ref lookup does. The probe's clone changes `title`, so it still
    records nothing.
  - Carry the use in a string-keyed prop that a copy keeps. A parent then
    sees an extra prop, and the section "Rendering" requires that each
    supplied element keeps its props.
  - Add the hidden prop to the element after the runtime returns it. React
    freezes each element and its props.
  - Add a Mokly `cloneElement` to a facade for `react`. Installed components
    call the `cloneElement` of React directly.
- **Wider fix:** A. It removes the table keyed by the props object, so a
  copy from any runtime carries its use as a React element does. The early
  map of the module-scope item has the same class.
- **Previous examples:** Design call I17 of 2026-11-28 handles a props copy
  of React for `forwardRef` components with a lookup by ref. The early map
  of the module-scope item loses a `cloneElement` copy of a saved element in
  the same way.
- **Related:**
  - [story-uses-in-module-scope-jsx.md](./story-uses-in-module-scope-jsx.md)
    has the same class of key. Its early map is also keyed by the props
    object, so a `cloneElement` copy of a saved element records no use. A
    fix that carries each use in the element itself serves both items.
  - [story-uses-with-replaced-jsx-types.md](./story-uses-with-replaced-jsx-types.md)
    shares code: the Mokly JSX module and the `element` method. A runtime
    that replaces the type of an element records no use there.
  - [story-slot-placements-with-different-inputs.md](./story-slot-placements-with-different-inputs.md)
    shares the clone path. A makes such clones record as React clones do, so
    two clones with different inputs then also meet the build stop of that
    item.
  - [storybook-guide-passes-300-lines.md](./storybook-guide-passes-300-lines.md): a weak link, the same page, `docs/guides/authoring/storybook.md`. Option B here adds text to the Storybook guide, and that item splits the guide into pages by concept. The text then goes to the page that takes its section. Neither item waits for the other.
- **Recommendation:** A. It removes the cause with one Small change, and a
  clone then records as it does under React's runtime, as design call I20
  requires.
- **Action:** fix after merge, apply A, because the severity is Low, the
  likelihood is Rare, and the fix does not get harder after the merge.
