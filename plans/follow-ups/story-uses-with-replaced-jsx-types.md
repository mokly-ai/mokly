# Story uses with replaced JSX types record nothing

- **Severity:** Medium. **Likelihood:** Common. **Effort:** Medium. **Confidence:** High. **Harder later:** No.
- **Kind:** Needs decision.
- **Added:** 2026-11-30, from the branch `calummoore/storybook-track-i-story-component-usage-mpng`, track I of the Storybook support plan, review finding 6, its option E.
- **Location:** `packages/mokly/src/sidecar/story-use.ts:192-209`, in the `element` method, `packages/mokly/src/sidecar/jsx-module-source.ts`, `packages/mokly/src/sidecar/jsx-sources-plugin.ts`, `packages/mokly/src/sidecar/vite-jsx-sources.ts`, and `docs/protocol/mokly-story-component-uses.md`, sections "Compiled JSX Only" and "Rendering".
- **Reason:** On 2026-11-30 the user chose to decide every open follow-up item after the Storybook branch `calummoore/mokly-storybook-integration` merges into `main`. The recommended option adds a third kind of Mokly element, behaviour at the boundary that no requirement covers.

- **Source:** Review.
- **Category:** Product bug.
- **Terms:**
  - **Story component use:** a JSX element whose type is the `component` of
    a stories file's meta. Mokly records it as an instance of that stories
    entry.
  - **JSX import source:** the package whose `jsx-runtime` creates the
    elements of a module. A `@jsxImportSource` pragma or the Vite setup
    selects it. Emotion uses it for its `css` prop.
  - **Mokly JSX module:** the module that Mokly puts between a repository
    module and an installed JSX runtime other than React's. It records story
    component uses, and then it calls the selected factory.
  - **Hidden invocation prop:** the Symbol-keyed prop that Mokly adds to a
    story component element. It carries the key, the invocation source, and
    the slots of the use to the instrumented body.
  - **Mokly element:** a React element of a Mokly type that renders the
    original element inside Mokly's markers. A parent that checks
    `child.type` sees the Mokly element.
- **Background:**
  - On 2026-11-30 the track I branch applied option D below. When the generation
    has stories, Mokly sends each `{source}/jsx-runtime` and
    `{source}/jsx-dev-runtime` import of a repository module to a Mokly JSX
    module, on both compile paths. This holds for every import source other
    than React that resolves outside the repository. See
    `jsx-module-source.ts`, `jsx-sources-plugin.ts`, and
    `vite-jsx-sources.ts`.
  - The Mokly JSX module runs the same attachment step as Mokly's React
    shim. It maps the compiled column, and it calls the selected factory
    through Mokly's Emotion style adapter.
  - The attachment step carries the use of a compiled story component in the
    hidden invocation prop. A props copy with `for...in` skips Symbol keys,
    so it drops that prop.
  - A JSX factory can replace the type of an element. For an element with a
    `css` prop, Emotion's factory returns an element of its own internal
    type. It copies the props with `for...in`, and it renders the original
    type later with another copy of the props.
  - When the returned element has another type than the requested one,
    Mokly returns that element unchanged. The use records nothing, and an
    uncompiled story component gets no Mokly element. See
    `story-use.ts:192-209`, in the `element` method.
  - The section "Rendering" of the story uses page names two kinds of Mokly
    element:
    - one around a supplied HTML element, or around a supplied element of an
      uncompiled component.
    - one around each use of an uncompiled story component.
- **Problem:** A story component use whose type the JSX factory replaces,
  such as `<Button css={style} />` under Emotion, records no use. Its output
  stays in the screen's own comparison.
- **Impact if no action:** The page of the component does not list the
  screens that style it with Emotion's `css` prop. An edit of the own render
  of the component shows as a change of each such screen, not once on its
  page.
- **Root question:** How does a story component use record its instance when
  the JSX factory of its module replaces its type and copies its props?
- **Options:**
  - **A.** Extend the existing Emotion adapters on both compile paths to
    capture the original JSX call. This adds handling for one runtime. D
    covers the same calls for every import source. Effort: Medium.
  - **B.** Share the usage attachment step at the repository JSX boundary for
    React and Emotion. Keep the selected factory responsible for element
    creation and styling. D is the general form of B. Effort: Medium.
  - **C.** Record repository JSX at compile time, whatever the selected
    factory. This changes how both compilers handle authored calls and source
    locations. It still needs a way to place the markers of a replaced type.
    Effort: Large.
  - **D.** Send each import of a JSX runtime other than React's to a Mokly JSX
    module. The module runs the shared attachment step, maps the column, and
    imports through the Emotion style adapter. An element whose type the
    factory replaces records no use. The branch applied D on 2026-11-30. Effort:
    Medium.
  - **E.** Do D. Also put a Mokly element around a use whose type the factory
    replaced, so that the use records its instance and its slots. This adds
    a third kind of Mokly element. Effort: Medium.
- **Left out:**
  - Carry the use in a string-keyed prop that a `for...in` copy keeps. A
    parent then sees an extra prop on the element. The section "Rendering"
    requires that each supplied element keeps its props.
  - Record the use with no instance region. Every instance has a region under
    the instance contract.
  - Read the original type from the internal props of Emotion's element. It
    depends on an internal detail of one package, and E covers every factory.
  - Track every call inside an installed package. It also records the JSX
    that the package compiled itself.
- **Wider fix:** E. It covers every factory that replaces a type.
- **Previous examples:** The style adapter already handles the JSX subpath of
  Emotion apart from the ordinary React runtime. The test "jsxImportSource
  captures the Emotion registry beside its JSX runtime", at
  `tests/sidecar_style_wrappers.test.ts:47`, shows it. Design call I17 of
  track I, of 2026-11-28, handles the same props copy for `forwardRef`
  components. The section "Explicit Refs" of
  `docs/protocol/mokly-story-component-uses.md` states its rule.
- **Related:**
  - [story-uses-with-empty-refs.md](./story-uses-with-empty-refs.md) has the
    same cause: a `for...in` props copy drops the hidden invocation prop.
  - [story-uses-in-module-scope-jsx.md](./story-uses-in-module-scope-jsx.md)
    shares the attachment step. Its early rule goes into the same step.
  - [content-slots-switch-and-mokly-elements.md](./content-slots-switch-and-mokly-elements.md)
    changes the same docs. E adds a kind of Mokly element that the switch
    does not remove either.
  - [story-uses-from-props-copying-jsx-runtimes.md](./story-uses-from-props-copying-jsx-runtimes.md)
    shares code: the Mokly JSX module and the `element` method. A runtime
    that keeps the type but copies the props loses the use of a
    `cloneElement` copy there.
- **Recommendation:** E. The element of the factory already hides the type of
  the component from a parent, so a Mokly element in its place costs little.
  The use then keeps its usage link, and an edit of the component shows once
  on its page.
- **Action:** ask the user, because E adds a third kind of Mokly element, which
  is behaviour at the boundary that no requirement covers.
