# Unrendered ref candidates suppress forwarded story uses

- **Severity:** Medium. **Likelihood:** Rare. **Effort:** Medium. **Confidence:** High. **Harder later:** No.
- **Kind:** Fix after merge.
- **Added:** 2026-11-30, from the branch `calummoore/storybook-track-i-story-component-usage-mpng`, track I of the Storybook support plan, review round 2, finding 91, with a new problem of its check.
- **Location:** `packages/mokly/src/sidecar/story-use-refs.ts:31-53`, the `record` method, and `:71-98`, the `find` method, `packages/mokly/src/sidecar/story-use.ts:187`, the call of `recordRefUse` in the `element` method, and `:203-220`, the `body` method, and `tests/sidecar_story_component_refs.test.ts:78` and `:183`, the `retry` case.
- **Reason:** Only a parent that sets its state during its first render, or an element that a render creates but never renders, meets the bug. The fix costs the same after the merge.

- **Source:** Review.
- **Category:** Product bug.
- **Terms:**
  - **Story component use:** a JSX element whose type is the `component` of
    a stories file's meta. Mokly records it as an instance of that stories
    entry.
  - **Invocation:** Mokly's record of one story component element: its type,
    its invocation source, its key, and the slots that it carries.
  - **Ref lookup:** Mokly's record of the story component elements that have
    an explicit `ref`, keyed by the ref value. Its class is `StoryUseRefs`, in
    `story-use-refs.ts`.
  - **Candidate:** one invocation that the ref lookup holds for a ref value,
    with the props of its element.
  - **Render pass:** one run of a component body. React runs a body again,
    with the same props, when the body updates its state during the render.
- **Background:**
  - React 19 copies the props without `ref`, and without Symbol keys, before
    it calls a `forwardRef` render function. So the hidden prop that carries
    the invocation of a use does not reach the body.
  - So the JSX shim also records each story component element with an
    explicit `ref` as a candidate in the ref lookup, for the current render.
    See `record` in `story-use-refs.ts`.
  - The instrumented body of a `forwardRef` component takes the one candidate
    with a story whose props equal its own props, key by key. No match, or
    more than one, records no use. See `find`. This is design call I17 of
    track I, of 2026-11-28, in `plans/storybook-support.md`.
  - The review of 2026-11-30 changed I17. The first answer for each props
    object holds for the whole render, a miss included, because a second
    answer would change the hook order. `match` keeps that answer, at
    `story-use-refs.ts:61-68`.
  - The candidates belong to the whole render session. Nothing removes the
    candidate of an element that never renders.
  - The section "Explicit Refs" of `docs/protocol/mokly-story-component-uses.md`
    says that a use records nothing when another use has the same `ref`
    value and equal props. Its reason is that a wrong instance is worse than
    a missing one.
- **Problem:**
  - When a parent updates its state during its first render, React discards
    that pass and runs the parent again. The discarded pass leaves the
    candidate of its child in the ref lookup. The next pass adds an equal
    candidate. The body of the child that renders then finds two matches and
    records no use.
  - Probes of 2026-11-30 gave these results on esbuild and on Vite. The HTML
    equaled the plain render in every case.
    - A parent that calls `setCount(1)` during its first render and renders
      `<Child label={label} ref={ObjectRef} />` recorded no `Child`. The ref
      came from a module-level `createRef()`, a `useRef`, or a `useCallback`.
    - The same parent recorded `Child` with an inline callback ref, an inline
      function prop, or JSX children, because the two passes give different
      values.
    - The derived-state pattern from the React docs recorded `Child`, because
      it updates its state only when a prop changes.
    - An element that `useMemo` keeps from the discarded pass recorded
      `Child`. An element in a `useRef(<Child ref={ObjectRef} />)`
      initializer recorded nothing.
  - An element that a render creates and never renders gives the same miss.
    `const spare = <Child label={label} ref={ObjectRef} />` beside a rendered
    `<Child label={label} ref={ObjectRef} />` recorded no instance on both
    compilers.
  - The `retry` case of the ref test expects only `Outer`, at line 183. So
    the test does not catch the missing `Inner` record.
- **Impact if no action:** A child that renders once can lose its usage
  record. Its page then misses the screen, and an edit of its own render
  shows as a change of each such screen. When the child is supplied content
  of another story component use, that use can lose the slot region of the
  child. Its region then becomes transparent.
- **Root question:** How does a `forwardRef` story body find the one element
  that React renders, when unrendered elements have the same ref and equal
  props?
- **Options:**
  - **A.** Retire the earlier child candidates of a parent when its
    instrumented body runs again. Keep the cached body answers. Add the
    reproduction with a parent that has no story. A drops the whole earlier
    batch, so an element that `useMemo` keeps loses its only candidate.
    Effort: Small.
  - **B.** Give each batch of candidates the render attempt of the component
    that owns it. Replace an abandoned batch as one unit, and keep the
    committed answers. B has the same `useMemo` problem as A. Effort: Medium.
  - **C.** Count candidates that agree in type, invocation source, key,
    slots, and props as one match, and state the rule. Two identical uses
    with one ref then both record. This changes the section "Explicit Refs".
    C does not fix an unrendered element at another JSX site. Effort: Small.
  - **D.** Use the copy-safe carrier of
    [story-uses-with-empty-refs.md](./story-uses-with-empty-refs.md), its
    option C or E. No body then matches by ref and props, so this removes
    `StoryUseRefs`. D also fixes
    [story-ref-ambiguity-rule.md](./story-ref-ambiguity-rule.md) and the
    empty-refs item. It waits for the empty-refs item. Effort: Large.
  - **E.** B with a rule for each candidate:
    - Each candidate has an owner: the compiled body that created it and its
      props object.
    - When the same owner runs again, it can drop an earlier candidate of its
      own. It drops the candidate only when no body matched it yet. The new
      run must also create it again at the same JSX site with equal props.
    - Test a parent without a story, a `useMemo` element, and a
      `useRef(<Child />)` initializer on both compilers.
    - E needs a stack of owners in the `body` method. `story-use.ts` is close
      to the 300-line cap of the repository gate for a changed TypeScript
      file. So E may need to move code into a new file.
    - E does not fix an element that a render creates and never renders.
    - Effort: Medium.
  - **F.** Count a candidate only while its element is in the output that its
    owner returned last. F also fixes an element that a render creates and
    never renders. Effort: Medium.
- **Left out:**
  - Keep the last candidate. It can give the wrong instance.
  - Cache the miss. It keeps the hook order, but it does not restore the
    missing use.
  - Add a Mokly hook to each body. Some bodies run outside a render.
  - Give the element a unique Mokly ref. Parents then see another ref value.
- **Wider fix:** D. The carrier removes the ref lookup, so no unrendered
  element can suppress another use. It waits for the empty-refs item.
- **Previous examples:** Design call I17, as changed on 2026-11-30, records
  the related retry and hook-order problem. No earlier case of a discarded
  candidate was found.
- **Related:**
  - [story-ref-ambiguity-rule.md](./story-ref-ambiguity-rule.md) changes the
    same code, `find`. The `Inner` use of the `retry` case needs both fixes.
    Apply E here and the matcher change there in one change of
    `StoryUseRefs`. Change the `retry` expectation when both have landed.
  - [story-uses-with-empty-refs.md](./story-uses-with-empty-refs.md) shares
    the wider fix: its carrier is D here. A, B, C, E, and F here add code that
    D removes.
  - [story-uses-in-module-scope-jsx.md](./story-uses-in-module-scope-jsx.md)
    shares code. A module-level element has no owner, so E keeps its
    candidate.
  - [story-ref-number-equality.md](./story-ref-number-equality.md) shares
    code. It makes the matcher compare each prop with `Object.is`, which
    works with each option here.
- **Recommendation:** E. A and B drop the whole earlier batch, so a child
  whose element `useMemo` kept from the discarded pass loses its only
  candidate. D protects the codebase best. After E, this item keeps the case
  of an element that a render creates and never renders, which only D or F
  fixes.
- **Action:** fix after merge, apply E, because the likelihood is Rare, the
  severity is Medium, and the fix does not get harder after the merge.
