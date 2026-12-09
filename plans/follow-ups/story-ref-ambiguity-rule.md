# Explicit-ref ambiguity drops uses and slot regions

- **Severity:** High. **Likelihood:** Common. **Effort:** Small. **Confidence:** High. **Harder later:** No.
- **Kind:** Needs decision.
- **Added:** 2026-11-30, from the branch `calummoore/storybook-track-i-story-component-usage-mpng`, track I of the Storybook support plan, review round 2, finding 92, with a new problem of its check and of the check of finding 91.
- **Location:** `packages/mokly/src/sidecar/story-use-refs.ts:55-98`, the `match` and `find` methods, `packages/mokly/src/sidecar/story-use.ts:260-280`, the `forBody` method, `docs/protocol/mokly-story-component-uses.md`, section "Explicit Refs", which states design call I17 of track I, `packages/mokly/src/sidecar/README.md:1493-1500`, the entry of `story-use-refs.ts`, `docs/guides/authoring/storybook.md`, section "JSX that records no use", and `tests/sidecar_story_component_refs.test.ts:171-183`, the `ambiguousProjected` and `retry` cases.
- **Reason:** On 2026-11-30 the user chose to decide every open follow-up item after the Storybook branch `calummoore/mokly-storybook-integration` merges into `main`. The recommended option changes the explicit-ref rule of the story uses page, the Storybook guide, and design call I17, and no recorded user decision covers that change.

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
  - **Implicit slot:** each element that a screen supplies to a story
    component use. Its slot region keeps the element in the screen's
    comparison.
  - **Transparent region:** an instance region whose output compares as the
    consumer's own output.
- **Background:**
  - React 19 copies the props without `ref`, and without Symbol keys, before
    it calls a `forwardRef` render function. So the hidden prop that carries
    the invocation of a use does not reach the body.
  - So the JSX shim also records each story component element with an
    explicit `ref` in the ref lookup. The instrumented body takes the one
    record whose props equal its own props, key by key. This is design call
    I17 of track I, of 2026-11-28. Since 2026-11-30, the first answer for
    each props object holds for the whole render. The section "Explicit
    Refs" of the story uses page states both rules.
  - `find` counts each candidate with equal props whose type has a story. It
    does not check whether the type of the candidate matches the body that
    runs. A second match gives no use, at `story-use-refs.ts:94`.
  - The normal path, `forBody`, accepts a use only when two checks pass. Its
    type matches the body, through `BodyBindings.matches`. The use carries a
    slot, or its type has a story. This is the `forBody` rule. The ref path
    applies the body check only after `find` has counted.
  - Two texts state the explicit-ref rule, and the sidecar README describes
    it. None of them limits the count to one component:
    - The section "Explicit Refs" of the story uses page: a use records
      nothing when "Another use has the same `ref` value and equal props."
    - The Storybook guide: a compiled `forwardRef` use "has no record if it
      shares that ref and equal props with another use."
    - The entry of `story-use-refs.ts` in
      `packages/mokly/src/sidecar/README.md:1493-1500`: "No match, or more
      than one, gives no use."
  - The decision of the section "Explicit Refs" says that a wrong instance
    is worse than a missing one. It also says that a missing instance keeps
    its output in the comparison that contains it.
  - Since the answer D to track I decision 10, of 2026-11-30, a use is
    transparent when an implicit slot has no placement region. A compiled
    supplied element places its slot region only through its own body, when
    the body finds its invocation.
- **Problem:**
  - The pass-through case. A `forwardRef` story wrapper `Pass` that renders
    `<Child ref={ref} {...props} />` leaves its own invocation beside the
    invocation of `Child`, with the same ref and equal props. `find` counts
    both, so `Child` records no use. Probes of 2026-11-30 recorded `Pass` and
    no `Child` on both compilers, with no retry and no second use.
  - When the lost `Child` is content of a story container `Box`, the slot of
    `Box` has no region. In a probe, the `forwardRef` story wrapper
    `FieldPass` rendered `<Box><Child {...props} ref={ref} /></Box>`. An edit
    of `Box` alone then listed the unchanged `FieldPass` as changed, on both
    compilers.
  - A patched copy of the build with the body check before the count recorded
    `Child` in five pass-through cases. It kept two equal `Child` uses
    unrecorded, and it removed the false `changed` status of `FieldPass`.
  - The order case. The count holds only the candidates that exist when the
    body runs. Two parents each rendered
    `<Child label="Same" ref={ObjectRef} />`. The first child recorded and the
    second did not, on both compilers. The section "Explicit Refs" says that
    both record nothing.
  - The container case. Two equal ref uses of one component inside a story
    container leave the slots of the container without regions. A probe
    screen rendered
    `<Box><Child key="a" {...shared} /><Child key="b" {...shared} /></Box>`,
    with `shared = { ref: SharedRef, label: "Same" }`.
    - After an edit of `Box` alone, Changes marked `Box` changed and the
      screen changed, on both compilers. A control screen with two different
      refs stayed `unmodified`.
    - This goes against the decision that a missing instance keeps its output
      in the comparison that contains it.
    - The `ambiguousProjected` case of the ref test expects the two slots of
      `Box` with 0 regions, at lines 171-181.
- **Impact if no action:** Ordinary ref-forwarding composition loses the uses
  of inner components. A lost use inside a story container makes the
  container transparent. An edit of the container alone then shows as a
  change of the screen, or of an unchanged component that renders it.
- **Root question:** Which other uses make a forwarded-ref use ambiguous, and
  how does each `forwardRef` body then find its own invocation?
- **Options:**
  - **A.** Filter the candidates with the existing body check before the
    count. Add the pass-through reproduction. A changes the two rule texts
    and the README entry too, but its first text did not say so. Effort:
    Small.
  - **B.** Require the expected body in the matcher API. Apply the type check
    and the ambiguity check together, and scope the cached answers to the
    body. Add the pass-through reproduction. B changes the two rule texts
    and the README entry too. Effort: Small.
  - **C.** Use the copy-safe carrier of
    [story-uses-with-empty-refs.md](./story-uses-with-empty-refs.md), its
    option C or E. No body then matches by ref and props. C fixes the
    pass-through case, the order case, and the container case. The carrier
    is visible to parents or depends on an internal detail of React. C waits
    for the empty-refs item. Effort: Large.
  - **D.** B with the whole `forBody` rule:
    - The matcher takes the body. It applies the body check and "carries a
      slot or has a story" before it counts.
    - Key the first answer by the props object and the body.
    - Change the section "Explicit Refs", the Storybook guide, and the README
      entry to "another use of the same component".
    - Test the pass-through case, the same case inside a story container,
      and the first case of the empty-refs item on both compilers. The
      existing `ambiguous` case keeps two equal uses of one component
      unrecorded.
    - D is also the matcher half of options D and F of the empty-refs item.
    - D does not fix the order case or the container case.
    - Effort: Small.
  - **E.** D, and state that the count holds only the uses that exist when
    the body renders. The first of two equal uses then records, as the code
    does today, and the rule says so. E leaves the container case. Effort:
    Small.
  - **F.** D, and drop the implicit slot of each use that records nothing
    under the explicit-ref rule, so that its container keeps its projection.
    A code edit of the child then shows as a change of the container. This
    also changes the transparent region rule of the answer D to track I
    decision 10. Effort: Medium.
- **Left out:**
  - Keep the stated rule and drop both uses after the render. This fails the
    goal: it removes both uses, and the slot of the child still has no
    region.
  - Remove each candidate that a body consumed. A body can run again with a
    new props copy, as in a Suspense replay or for one element placed twice.
    The removed candidate then loses that use.
  - Choose the first candidate. After the body check, the first candidate can
    still be the wrong instance among equal uses of one component.
- **Wider fix:** D. One rule for both paths stops the ref path from drifting
  from the body rule. C is wider still, because it removes the ref lookup,
  but it waits for the empty-refs item.
- **Previous examples:** Design call I17 requires one matching invocation and
  rejects a wrong attribution. `BodyBindings.matches` already gives the type
  check, but `forBody` applies it after the match. Round 1 of the same review
  proposed this rule change for a forwarded ref that broke render retries.
  Its check found that the change needs the user.
- **Related:**
  - [story-uses-with-empty-refs.md](./story-uses-with-empty-refs.md) has the
    same cause and a shared wider fix. The ref path applies only part of the
    `forBody` rule before it counts. Here the body check is missing. In the
    first case there, the story filter drops a compiled child that carries a
    slot. Its options D and F pass the whole rule into the matcher, which is
    D here. Its options C and E are C here. Its option E removes the sentence
    of the section "Explicit Refs" that A, B, and D here change. Decide both
    items together.
  - [story-ref-candidates-from-unrendered-elements.md](./story-ref-candidates-from-unrendered-elements.md)
    changes the same code, `find`, and the same test. The `Inner` use of the
    `retry` case needs both fixes. With the body check alone, a patched copy
    still recorded only `Outer`. That item changes no rule, so it can land
    first. Change the `retry` expectation at line 183 when both have landed.
  - [story-lookup-across-folder-graphs.md](./story-lookup-across-folder-graphs.md)
    shares code. The filter of `find` asks whether a type has a story through
    the lookup that item changes.
  - [story-uses-in-module-scope-jsx.md](./story-uses-in-module-scope-jsx.md)
    shares code. The matcher also reads the candidates of module-level
    elements.
  - [story-ref-number-equality.md](./story-ref-number-equality.md) shares
    code. It makes the matcher compare each prop with `Object.is`, which
    works with each option here.
  - [sidecar-readme-split.md](./sidecar-readme-split.md): a weak link, the same file. Its options B and C move or rewrite the text of `packages/mokly/src/sidecar/README.md` that the **Location** here names, so a line pointer here can move. Neither item waits for the other.
  - [storybook-guide-passes-300-lines.md](./storybook-guide-passes-300-lines.md):
    the same file, `docs/guides/authoring/storybook.md`. That item splits the
    guide into pages by concept. Its options A and B move the section "JSX that
    records no use", which the **Location** here names, to a new page, such as
    `authoring/story-uses.md`. Each option here except C changes the text of
    that section, and that text then goes to the page that takes the section.
    The branch that lands second updates the path. Neither item waits for the
    other.
- **Recommendation:** D. One rule in both paths removes the shared cause of
  the pass-through case and of the first case of the empty-refs item. C
  protects the codebase best, because it also fixes the order case and the
  container case, but it waits for the empty-refs item.
- **Action:** ask the user, because D changes the explicit-ref rule from
  "another use" to "another use of the same component". The section "Explicit
  Refs" of the story uses page and the Storybook guide state that rule, and no
  recorded user decision covers the change.
