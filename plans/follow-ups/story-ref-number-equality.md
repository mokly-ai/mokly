# Forwarded refs use the wrong number equality

- **Severity:** Medium. **Likelihood:** Rare. **Effort:** Small. **Confidence:** High. **Harder later:** No.
- **Kind:** Fix after merge.
- **Added:** 2026-12-01, from the branch `calummoore/mokly-storybook-integration`, Milestone 38 review round 1 of `plans/storybook-support.md`, finding 256 and its check. The check added the lost slot placement.
- **Location:** `packages/mokly/src/sidecar/story-use-refs.ts:71-98`, the `find` method, with the `===` comparison at line 89, `packages/mokly/src/sidecar/story-use.ts:260-280`, the `forBody` method, which calls the matcher, `packages/mokly/src/sidecar/story-use-content.ts:62-77`, where the content step marks a supplied element of a story component, `tests/sidecar_story_component_refs.test.ts:105`, the forwarded-ref test, and `docs/protocol/mokly-story-component-uses.md`, section "Explicit Refs".
- **Reason:** Only a forwarded-ref use with a `NaN` prop, or a clone that changes `0` to `-0`, meets the bug, and the fix costs the same after the merge.

- **Source:** Review.
- **Category:** Product bug.
- **Terms:**
  - **Forwarded ref:** a React ref that a `forwardRef` wrapper passes to the
    component that it renders.
  - **Story component use:** a JSX element whose type is the `component` of
    a stories meta. Mokly records it as an instance of that stories entry.
  - **Invocation:** the record of one JSX use, with its props, that Mokly
    matches to the body of the component that renders it.
  - **Slot placement:** the region in which a supplied element of a use
    renders. It keeps that element in the caller's comparison. A use with a
    slot that has no placement becomes transparent there, under
    `docs/protocol/mokly-story-component-uses.md`, section "Content".
- **Background:**
  - Mokly matches the compiled body of a `forwardRef` component to its JSX
    invocation. React 19.2.3 copies the props of a `forwardRef` render with
    `for...in`, which drops the hidden symbol prop that carries the
    invocation. So `forBody` asks the matcher, which compares the ref and
    each prop value of each candidate.
  - The section "Explicit Refs" of
    `docs/protocol/mokly-story-component-uses.md` gives two cases in which
    such a use records nothing. Another use has the same `ref` value and
    equal props. Other code changes its props before it renders, such as
    with `cloneElement`.
  - The decision of that section says that a use that Mokly cannot match to
    one invocation records nothing, because a wrong instance is worse than a
    missing one.
  - The content step marks a supplied element of a story component with its
    invocation and its slot, at `story-use-content.ts:70-75`. For a
    forwarded-ref element, the body finds that invocation through the same
    matcher.
  - React's own `shallowEqual` compares props with `Object.is`. So "equal
    props" in the rule already means the same value for each key.
- **Problem:**
  - The matcher compares each prop with `===`, at `story-use-refs.ts:89`.
    `NaN === NaN` is false, so an unchanged `NaN` prop never matches. In a
    probe, such a use recorded nothing.
  - The same miss loses the slot placement of a supplied forwarded-ref
    element with a `NaN` prop. The use that receives that element then
    becomes transparent in the caller's comparison.
  - `0 === -0` is true. So a clone that changes `0` to `-0` still matched the
    original invocation in a probe, although its input changed. This half
    has almost no visible effect, because most components render `0` and
    `-0` the same. The recorded props keep negative zero, at
    `crates/mokly-model/src/wire_props.rs:95-96`.
- **Screenshot:** None, because no catalogue in the repository renders a
  forwarded-ref use with a `NaN` prop, and the probe ran in memory. A picture
  would box the missing consumer row in the Used by list of the component.
- **Impact if no action:** Used by can omit a real use, and a use can lose a
  slot placement and become transparent in the caller's comparison. Mokly
  can also tie a changed clone to the original invocation.
- **Root question:** How should Mokly recognize the same invocation when its
  input holds any number value?
- **Options:**
  - **A.** Compare each field with `Object.is`. Extend the forwarded-ref
    test with an unchanged `NaN` prop and a clone that changes signed zero.
    The rule text needs no change, because "equal props" already means
    `Object.is`. Effort: Small.
  - **B.** Carry an invocation identifier through React's prop copy, and
    check the captured inputs against the render. Using that identifier to
    resolve equal candidates would change the ambiguity rule of the section
    "Explicit Refs". B still compares values, so it needs the equality of A.
    Effort: Medium.
- **Left out:**
  - Compare recorded prop digests. A clone with an equal new object would
    then match, and the test at
    `tests/sidecar_story_component_refs.test.ts:63-66` requires that such a
    clone records nothing.
  - Compare with SameValueZero. `Object.is` is better on every point.
  - Compile `forwardRef` into a function component. It breaks the rule of
    the section "Rendering" that a compiled component keeps its type.
  - Add `NaN` as a third case to the rule. A costs the same and keeps the
    rule.
  - Normalize special values at record time, or change React's prop copy.
    The first must know each value. Mokly ships no private React.
- **Wider fix:** A. `Object.is` is the same-value relation for every value,
  so no other value brings the defect back.
- **Previous examples:** None found for the equality. The related items
  below record other misses of the same matcher.
- **Related:**
  - [story-uses-with-empty-refs.md](./story-uses-with-empty-refs.md): a
    shared wider fix. B here is its option C, the copy-safe invocation
    carrier, which it grades Large. That carrier still needs the equality of
    A. That item waits for the user. A here does not wait for it.
  - [story-ref-ambiguity-rule.md](./story-ref-ambiguity-rule.md) and
    [story-ref-candidates-from-unrendered-elements.md](./story-ref-candidates-from-unrendered-elements.md):
    the same code. A works with each of their options.
  - [story-slot-placements-with-different-inputs.md](./story-slot-placements-with-different-inputs.md):
    options that conflict at the rule level. Its option D compares the
    inputs of slot placements. It must use the same equality as A.
  - [story-class-initialization-slots.md](./story-class-initialization-slots.md):
    the same code under its option E, which reuses this matcher for class
    uses. Apply A here before that option.
  - [story-content-identity-keys.md](./story-content-identity-keys.md): a
    weak link. Its option C rewrites the `elementSlot` function of
    `story-use-content.ts`. That function holds the content step at lines
    70-75, which marks a supplied forwarded-ref element here. Neither item
    waits for the other.
- **Recommendation:** A. It fixes both number cases and keeps the current
  matching rule.
- **Action:** fix after merge, apply A, because it is a Medium and Rare
  product bug, and the fix costs the same after the merge.
- **Done when:** A forwarded-ref use with an unchanged `NaN` prop records its
  instance and its slots, a clone that changes signed zero records nothing,
  and the status line of `docs/protocol/mokly-story-component-uses.md` no
  longer names this item.
