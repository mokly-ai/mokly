# Forwarded refs lose story uses or slots

- **Severity:** High. **Likelihood:** Common. **Effort:** Small. **Confidence:** High. **Harder later:** No.
- **Kind:** Needs decision.
- **Added:** 2026-11-30, from the branch `calummoore/storybook-track-i-story-component-usage-mpng`, track I of the Storybook support plan, review finding 7. Updated on 2026-11-30 from the re-check of finding 7 in review round 2.
- **Location:** `packages/mokly/src/sidecar/story-use-refs.ts:31-53`, the `record` method, and `:55-98`, the `match` and `find` methods, `packages/mokly/src/sidecar/story-use.ts:62-82`, `createSupplied`, `:171-219`, the `element` method, and `:260-280`, the `forBody` method, and `docs/protocol/mokly-story-component-uses.md`, section "Explicit Refs".
- **Reason:** On 2026-11-30 the user chose to decide every open follow-up item after the Storybook branch `calummoore/mokly-storybook-integration` merges into `main`. The recommended option adds a rule at the boundary, that an empty ref counts as no ref, and no requirement covers it.

- **Source:** Review.
- **Category:** Product bug.
- **Terms:**
  - **Story component use:** a JSX element whose type is the `component` of
    a stories file's meta. Mokly records it as an instance of that stories
    entry.
  - **Hidden invocation prop:** the Symbol-keyed prop that Mokly's JSX shim
    adds to a story component element. It carries the key, the invocation
    source, and the slots of the use to the instrumented body.
  - **Implicit slot:** each element that a screen supplies to a story
    component use, in `children` or in another prop. Its slot region keeps
    the element in the screen's comparison.
  - **Ref lookup:** Mokly's record of the story component elements that have
    a `ref` key, in a weak map keyed by the ref value. Its class is
    `StoryUseRefs`.
- **Background:**
  - React 19 copies the props without `ref` before it calls a `forwardRef`
    render function. The copy uses `for...in`, which skips Symbol keys, so
    the hidden invocation prop is lost.
  - So the JSX shim also records each story component element with a `ref`
    key in the ref lookup. The instrumented render function takes the one
    record whose props equal its own props, key by key. This is design call
    I17 of track I, of 2026-11-28.
  - A weak map key must be an object or a function. So `record` keeps nothing
    for `ref={null}` or `ref={undefined}`, at `story-use-refs.ts:37-39`, and
    `match` gives no use for them, at `:66`. `forBody` skips the lookup for a
    null ref, at `story-use.ts:267`.
  - The body accepts a use when the use carries a slot or when its type has a
    story, in `forBody` at `story-use.ts:274-279`. This is the `forBody`
    rule. The ref lookup keeps only a candidate whose type has a story, at
    `story-use-refs.ts:91`.
  - The section "Explicit Refs" of the story uses page gives the rule. A use
    with an explicit `ref` records its instance and its slots as any other
    use does. Two cases record nothing:
    - Another use has the same `ref` value and equal props.
    - Other code changes the props before the render, such as with
      `cloneElement`.
  - The section "Explicit Refs" also says that an element of a class
    component with an explicit `ref` records no use.
  - Fix round 1 of 2026-11-30 made the ref lookup keep its first result for
    each props object of a render. A retried render then gets the same
    answer.
- **Problem:**
  - `<Box><Icon ref={createRef()} /></Box>` loses the slot placement of `Icon`
    when `Box` has a story and the compiled `forwardRef` component `Icon` has
    none. The ref lookup drops `Icon`, although its invocation carries a
    slot. An esbuild probe of 2026-11-30 measured 0 slot regions with the ref
    and 1 without.
  - `<Forward ref={undefined} />` and `<Forward ref={null} />` record no
    instance. `<Box><Forward ref={null} /></Box>` loses both the instance and
    the slot placement of `Box`. The same probe confirmed each case.
  - A class story component element with an empty ref records no use either.
    The shim treats every `ref` key as an explicit ref, at
    `story-use.ts:185-188`.
  - The re-check of 2026-11-30, after the first fix round, reproduced every
    case on esbuild and on Vite. The HTML equaled the plain render in each
    case.
- **Impact if no action:** Changes can treat a rendered slot as unplaced. The
  use of `Box` then becomes transparent, so the edits of its own render show
  as changes of each consumer. Optional refs also remove uses from the
  catalogue.
- **Root question:** How do forwarded elements keep both their instance and
  their slot evidence through React's props copy?
- **Options:**
  - **A.** Let candidates that carry a slot through the matcher, and normalize
    an empty ref in the JSX path. The normalization can change what a parent
    reads from the element's props. Effort: Small.
  - **B.** Share the eligibility rule between the normal path and the
    ref-copy path. Carry the invocation across the copy for empty refs, keep
    the authored ref, and strip the internal data before the product body
    runs. Cover both cases in the existing ref test. Effort: Medium.
  - **C.** Use one copy-safe invocation carrier for all forwarded refs, and
    apply the approved ambiguity and changed-prop rules separately. This
    reaches every forwarded-ref path. Effort: Large.
  - **D.** Record an empty ref under one private key for each render, and
    pass the `forBody` rule into the matcher. Effort: Small.
  - **E.** Use the carrier of C without the first case of the section
    "Explicit Refs", another use with the same ref and equal props. This
    removes the ref lookup. Effort: Large.
  - **F.** Pass the `forBody` rule into the matcher. Leave out a `ref` key
    whose value is `null` or `undefined` when Mokly creates an element of a
    compiled `forwardRef` component. Do this on the JSX path and in
    `createSupplied`. State that an empty ref counts as no ref. F removes an
    empty ref only for `forwardRef` components, so a class element with an
    empty ref still records no use, at `story-use.ts:188`. Effort: Small.
- **Left out:**
  - Treat the missing records as unrendered content. React renders the
    elements in both cases.
  - Put a unique Mokly ref object in place of an empty ref. The product then
    receives another ref value.
- **Wider fix:** C. One copy-safe carrier serves every forwarded ref.
- **Previous examples:** The spike of track I found that Radix passes
  `ref: null` when it clones an element. The ref test at
  `tests/sidecar_story_component_refs.test.ts:104-119` registers every
  projected `Forward` as a story, so it misses a compiled child without a
  story.
- **Related:**
  - [story-uses-in-module-scope-jsx.md](./story-uses-in-module-scope-jsx.md)
    shares code: `forBody` and `createSupplied` read the pending weak map of
    early elements, at `story-use.ts:266` and `:79`. The content step does not
    read it. The fix here must also work before registration.
  - [story-ref-ambiguity-rule.md](./story-ref-ambiguity-rule.md) has the same
    cause and a shared wider fix. Its option D is the matcher half of D and F
    here, and its option C is C or E here. Option E here removes the sentence
    of the section "Explicit Refs" that its options A, B, and D change.
    Decide both items together.
  - [story-ref-candidates-from-unrendered-elements.md](./story-ref-candidates-from-unrendered-elements.md)
    waits for the carrier of C or E here, its wider fix. D here would meet
    its ambiguity after a discarded render pass.
  - [story-slot-placements-with-different-inputs.md](./story-slot-placements-with-different-inputs.md)
    has options that conflict with this item at the rule level. The section
    "Explicit Refs" says that a changed clone records nothing. Options A, B,
    and C there number such a clone, and option D there uses one rule for
    both paths. A and F here make an empty-ref element an ordinary use, so
    two changed clones then meet the conflict of that item. Decide that item
    first, or both together.
  - [story-lookup-across-folder-graphs.md](./story-lookup-across-folder-graphs.md)
    shares code: the ref lookup asks whether a type has a story, so it must
    call the same ranked lookup.
  - [story-uses-with-replaced-jsx-types.md](./story-uses-with-replaced-jsx-types.md)
    has the same cause: a `for...in` props copy drops the hidden invocation
    prop.
  - [story-class-uses-with-refs.md](./story-class-uses-with-refs.md) records
    that a class story component use with a `ref` records nothing. An empty
    ref on a class element falls under that limit today. F here does not
    cover the class case, so that item keeps it.
  - [story-ref-number-equality.md](./story-ref-number-equality.md) shares a
    wider fix. Its option B is the carrier of C here, and that carrier still
    needs its `Object.is` comparison. Neither item waits for the other.
- **Recommendation:** F. B needs a carrier that survives the `for...in` props
  copy of React. Such a carrier is either visible to parents or depends on an
  internal detail of React.
- **Action:** ask the user, because F adds a rule at the boundary that no
  requirement covers: an empty ref counts as no ref. F also changes what a
  parent reads from the props of the element.
