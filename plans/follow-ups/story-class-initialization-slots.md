# Class initialization bypasses supplied slots

- **Severity:** Medium. **Likelihood:** Rare. **Effort:** Large. **Confidence:** High. **Harder later:** No.
- **Kind:** Needs decision.
- **Added:** 2026-12-01, from the branch `calummoore/mokly-storybook-integration`, Milestone 38 review round 1 of `plans/storybook-support.md`, finding 255, with the new problem of its check and the subclass case from the check of finding 251. Review round 2 of the same milestone removed the subclass case, which the branch fixed under finding 558, and moved the step for factory-created classes to `factory-binding-original-identity.md`.
- **Location:** `packages/mokly/src/sidecar/story-class-renders.ts:16-61`, the `attach` method, which swaps the props only while `render` runs, at lines 44-50. `packages/mokly/src/sidecar/story-body-functions.ts:52-61`, the `instrumentClass` function. `packages/mokly/src/authoring/supplied-slots.ts:30-51`, the `suppliedSlot` function, and `:74-102`, the `slotRegion` function. `crates/mokly-compare/src/instance_policy.rs:88-106`, in the `uses_with_unplaced_slots` method. `docs/protocol/mokly-story-component-uses.md`, sections "Class Renders", "Rendering", and "Content". `docs/guides/authoring/storybook.md`, section "Compare supplied content".
- **Reason:** On 2026-11-30 the user chose to decide every open follow-up item after the Storybook branch `calummoore/mokly-storybook-integration` merges into `main`. The choice of the fix depends on the answer to the open item `story-content-identity-keys.md`, so no option is clearly best before that answer.

- **Source:** Review.
- **Category:** Product bug.
- **Terms:**
  - **Story component use:** a JSX element whose type is the `component` of
    a stories file's meta. Mokly records it as an instance of that stories
    entry.
  - **Implicit slot:** each element that a screen supplies to a story
    component use in a prop value. Its slot region keeps the element in the
    screen's comparison.
  - **Prepared props:** the props of a use in which Mokly replaced each
    supplied element with a slot element, which places the slot when it
    renders.
  - **Class hook:** the code that Mokly adds to each class component that it
    compiles, on both compile paths, esbuild and the Vite adapter, so that
    its `render` runs with the prepared props.
  - **Transparent region:** an instance region whose output compares as the
    consumer's own output in Changes.
- **Background:**
  - Mokly compiles each class component that a repository-owned module
    defines at its top level. `instrumentClass` adds a private field to the
    class that calls the class hook for each new instance, at
    `story-body-functions.ts:52-61`.
  - The hook wraps the instance's `render`, at `story-class-renders.ts:16-61`.
    While `render` runs, `this.props` holds the prepared props. When `render`
    returns, the hook restores the original props, at lines 44-50.
  - The constructor, `getDerivedStateFromProps`, and
    `UNSAFE_componentWillMount` run before `render`, with the original props.
    React renders the children that `render` returns after the hook restored
    `this.props`.
  - `suppliedSlot` records each slot when Mokly prepares the use, at
    `supplied-slots.ts:30-51`. The slot gets a placement only when its slot
    element renders, through `slotRegion`.
  - On 2026-11-30 the user chose that a use whose implicit slot has no
    placement becomes a transparent region, at `instance_policy.rs:88-106`.
  - The section "Rendering" says that a component that Mokly compiles keeps
    its own type, its static fields, and its identity.
  - A React class that a top-level call returns gets no class hook. Mokly
    gives its binding a function stand-in, at
    `packages/mokly/src/sidecar/story-use.ts:155-165`. The stand-in renders
    the original class with the prepared props, so such a class gets its
    slots also in its constructor. Option C of
    `factory-binding-original-identity.md` moves such a class onto the class
    hook, which gives it the gap below.
- **Problem:**
  - A class that saves `props.children` in its constructor and renders the
    saved child renders the original element. In a probe of 2026-12-01, the
    child rendered, but its implicit slot had zero placements. So Mokly gave
    the child to the receiving class, not to the caller.
  - A callback that reads `this.props.children` after `render` gets the
    original element too, such as the child function of a
    `Context.Consumer` or a render prop. The use then becomes transparent.
  - No test covers a class that reads its content before `render`.
- **Screenshot:** None, because the problem needs its own reproduction
  project with a base commit in a running Serve. A picture would show
  Changes after an edit of only the markup of the receiving class, with a
  box around the direct change of the consuming screen, whose supplied
  child stayed the same.
- **Impact if no action:** Changes treats the class region as transparent,
  and it can report a direct edit on a screen whose only change came from
  the class.
- **Root question:** How does each supplied element that a class renders get
  its slot, whichever class phase or later callback reads it?
- **Options:**
  - **A.** Match the original elements that the class's returned tree keeps
    to the slots of its props. This covers the shown case, and it can miss an
    element that a callback renders later. Effort: Medium.
  - **B.** Give class initialization, state derivation, and rendering one
    prepared view of the supplied content, and keep the class type. Cost: a
    new transform of each class constructor, and it still misses a callback
    after `render`. Effort: Large.
  - **C.** State the limit in the section "Content" of the uses page and in
    the Storybook guide. Content that a class reads outside `render` renders
    outside its slot, and Changes compares the whole use on the screen. Tell
    authors to read content from `this.props` in `render`. It changes the
    decision text. Effort: Small.
  - **D.** Apply option C of
    [story-content-identity-keys.md](./story-content-identity-keys.md): keep
    each supplied element as the caller passed it, and place its slot when
    that element renders. A supplied HTML element or an element of a
    component that Mokly does not compile keeps its Mokly element until the
    placement path of that item exists. Effort: Large.
  - **E.** Build B as one class hook, which two other items also ask for.
    Option C of `story-class-uses-with-refs.md` instruments the class
    constructor, and option C of `story-class-render-assignments.md` hooks
    each instance at its private field:
    - A constructor transform prepares the use once, runs the original body
      with the prepared props, and restores `this.props` at the end of
      construction.
    - `getDerivedStateFromProps` and `UNSAFE_componentWillMount` get the
      prepared props.
    - A callback after `render` still gets the original element. State that
      limit in the section "Content" of the uses page: such content renders
      outside its slot, and Changes compares the whole use on the screen.
    - It needs a transform on both compile paths.
    - Effort: Large.
- **Left out:**
  - A wrapper at each JSX use. It changes the type that parents inspect,
    which breaks the section "Rendering".
  - A function wrapper in place of the class binding. It breaks `extends`,
    `instanceof`, and identity. The function stand-in of a factory result
    showed this, until the commits
    `fix(sidecar): keep factory construction semantics`,
    `fix(sidecar): preserve factory call identity`, and
    `fix(sidecar): use original factory class bases` of 2026-12-01.
  - An own `props` accessor alone. It misses the parameter of the
    constructor. React 19.2.3 in development also logs an error when
    `this.props` is not React's object after construction and after
    `render`.
  - A warning for an element that renders without a placement. It fails
    `--strict` for a screen that renders in the product, and it is a new
    check, which needs the user.
- **Wider fix:** D. It removes the replacement of supplied elements, so no
  class phase or callback can read an element without its slot.
- **Previous examples:**
  [story-class-render-assignments.md](./story-class-render-assignments.md):
  class render functions that a class assigns after its field
  initialization already bypass the hook.
- **Related:**
  - [story-content-identity-keys.md](./story-content-identity-keys.md): the
    same cause, a shared wider fix, options that conflict, and work that
    waits for its answer. Its option C is D here. B and E here extend the
    replacement of supplied elements, which its option C removes. Under its
    other answers, A here stays an alternative to E, with no new transform.
  - [factory-binding-original-identity.md](./factory-binding-original-identity.md):
    the same code, and work that waits for this answer. Its option C moves a
    React class that a top-level call returns from the function stand-in onto
    the class hook, so such a class then gets the gap of this item. Its
    option B keeps the stand-in of a React class until this item has an
    answer.
  - [story-ref-number-equality.md](./story-ref-number-equality.md): the same
    code under E only. E reuses the ref matcher, the `find` method at
    `packages/mokly/src/sidecar/story-use-refs.ts:71-98`, so apply the
    `Object.is` fix of that item first.
  - [story-class-uses-with-refs.md](./story-class-uses-with-refs.md) and
    [story-class-render-assignments.md](./story-class-render-assignments.md):
    E builds the one class hook that option C of each asks for. They record
    other problems of the same hook.
  - [story-uses-in-module-scope-jsx.md](./story-uses-in-module-scope-jsx.md):
    the same class hook at `story-class-renders.ts:39-40`, for another
    problem. A change of the hook must keep both fixes.
  - [story-use-implementation-proof.md](./story-use-implementation-proof.md):
    a weak link. It covers the same `uses_with_unplaced_slots` method and the
    rule of a transparent region, on which the impact of this item depends.
    Neither item waits for the other.
  - [slot-marker-free-text.md](./slot-marker-free-text.md): the same code,
    `slotRegion` at `packages/mokly/src/authoring/supplied-slots.ts:74-102`.
    The fix here changes how a class phase places the slots that
    `slotRegion` marks, and option E there changes the marker that
    `slotRegion` writes. The status line of
    `docs/protocol/mokly-story-component-uses.md` names both items. Neither
    item waits for the other.
  - [storybook-guide-passes-300-lines.md](./storybook-guide-passes-300-lines.md):
    the same file, `docs/guides/authoring/storybook.md`. That item splits the
    guide into pages by concept. Its options A and B move the section "Compare
    supplied content", which the **Location** here names, to a new page, such as
    `authoring/story-uses.md`. Option C here changes the text of that section,
    and that text then goes to the page that takes the section. The branch that
    lands second updates the path. Neither item waits for the other.
- **Recommendation:** E. It covers the constructor,
  `getDerivedStateFromProps`, and `UNSAFE_componentWillMount` with one class
  hook that two other items also need. If the user chooses option C of
  `story-content-identity-keys.md`, apply D, which that option builds. D best
  protects the codebase.
- **Action:** ask the user, because the fix depends on the answer to the
  open item `story-content-identity-keys.md`, so no option is clearly best
  before that answer.
- **Done when:** The uses page states how a class phase and a later callback
  get the slots, and the code and tests agree with it. The status line of
  `docs/protocol/mokly-story-component-uses.md` then no longer names this
  case.
