# Late class render assignments record no use

- **Severity:** Medium. **Likelihood:** Rare. **Effort:** Small. **Confidence:** High. **Harder later:** No.
- **Kind:** Fix after merge.
- **Added:** 2026-11-30, from the branch `calummoore/storybook-track-i-story-component-usage-mpng`, track I of the Storybook support plan, review round 2, finding 94, with the new problems of its check.
- **Location:** `packages/mokly/src/sidecar/story-class-renders.ts:16-61`, the `attach` method, `packages/mokly/src/sidecar/story-body-functions.ts:52-61`, the `instrumentClass` function, `packages/mokly/src/sidecar/story-use.ts:240-245`, the `classRender` method, the entry of `story-class-renders.ts` in `packages/mokly/src/sidecar/README.md`, section "Story Component Uses", `docs/protocol/mokly-story-component-uses.md`, section "Class Renders", which states the guard of design call I13 of track I, and `docs/guides/authoring/storybook.md`, section "JSX that records no use".
- **Reason:** Only a class that assigns its `render` after its fields initialize, or whose base class or mixin defines an own accessor `render`, meets the bug. The fix costs the same after the merge.

- **Source:** Review.
- **Category:** Product bug.
- **Terms:**
  - **Story component use:** a JSX element whose type is the `component` of
    a stories file's meta. Mokly records it as an instance of that stories
    entry.
  - **Compiled component:** a component that a repository-owned module
    defines at its top level, under a name or as its default export. Mokly
    instruments it, so it keeps its own type.
  - **Class attachment:** the runtime step that puts the usage-tracking
    function in place of the `render` function of a class instance. Its code
    is `StoryClassRenders.attach`.
- **Background:**
  - For each compiled class, `instrumentClass` adds a private instance field
    at the end of the class body: `#{helper}Render={helper}.classRender(this);`.
    The class keeps its own type and binding.
  - Instance fields initialize after `super()` returns, and before the other
    statements of an explicit constructor. A check of 2026-11-30 confirmed
    the order on both compilers. esbuild 0.28.2 and the Oxc transform of Vite
    8.3.8 put the added field after a public `render` field. They put it
    before the statements of an explicit constructor.
  - At that moment, `classRender` calls `attach`. `attach` first reads the
    own `render` property of the instance, at `story-class-renders.ts:20-26`.
    When that property is an accessor, or is neither configurable nor
    writable, `attach` does nothing.
  - Otherwise `attach` reads `instance.render` once, at `:32-33`. When it is
    a function, `attach` wraps it, and it defines the wrapper as an own
    property of the instance, at `:55-60`.
  - Design call I13 of track I, as changed on 2026-11-30, states the guard.
    An instance with an own accessor `render`, or with an own `render` that
    is neither configurable nor writable, gets no hook. It renders as in the
    product and records no use. Reason: a hook must never stop a render.
  - The section "Class Renders" of
    `docs/protocol/mokly-story-component-uses.md` states the guard as a
    decision. Such a use records nothing, because Mokly cannot replace that
    `render` without an error. The section promises a use for a `render`
    method, a class field, and a `render` of a base class. It does not name
    a `render` that the constructor or a later method assigns.
  - The section "Rendering" of `docs/protocol/mokly-story-component-uses.md`
    requires that a compiled component keeps its type, its static fields,
    and its identity. Each fix must keep marking each class where its module
    defines it, and match the use against the class of the instance.
  - The test classes `FieldTab`, `MethodTab`, `ShadowTab`, and
    `InheritedTab`, in
    `tests/fixtures/sidecar/story-component-content.ts:68-77`, cover four
    forms of `render`. They are a field, a method, a field that shadows an
    inherited method, and a `render` of an installed base class.
  - At commit `00527b327`, such a class got a Mokly element in its place. That
    element recorded the use, but it changed the type of the element.
- **Problem:**
  - A `render` that code assigns after the fields initialize records no use.
    Probes of 2026-11-30 rendered `<Tab />` in a screen, where `Tab` is a
    compiled class story component. They gave these results on esbuild and
    on Vite, with the correct HTML in every case:
    - `constructor(props) { super(props); this.render = () => <b>Replaced</b>; }`
      beside a `render` method recorded no instance. The probe expected
      `Tab`.
    - `UNSAFE_componentWillMount() { this.render = () => <b>Will mount</b>; }`
      recorded no instance.
    - A prototype `render` that the constructor binds with
      `this.render = this.render.bind(this)` recorded `Tab`. So did a
      `render` field with `useDefineForClassFields` set to false.
  - An instance can already have an own accessor `render` when the field
    runs, such as from a base class or a mixin. Since fix round 2 of
    2026-11-30, the guard gives it no hook, so its use records nothing.
    Before the guard, the descriptor spread threw a `TypeError` there and
    stopped construction.
- **Impact if no action:** A class of either kind renders correctly but
  records no use. Its page misses those screens, and its supplied content
  gets no tracking through that class body.
- **Root question:** How does a compiled class keep its type and record its
  use through whatever function React calls as `render`, whenever the class
  sets it?
- **Options:**
  - **A.** Attach after each normal end of an explicit constructor. Keep the
    existing route for a class with an implicit constructor. Add the
    constructor case. A misses the `UNSAFE_componentWillMount` case and the
    own accessor case. Effort: Small.
  - **B.** Use one transform at the end of construction for explicit and
    implicit constructors. Install the tracking after initialization, and
    remove the early class attachment. Keep early returns and product
    exceptions. Add the constructor case. B misses the
    `UNSAFE_componentWillMount` case. Effort: Medium.
  - **C.** Keep the transform. At the private field, give each React class
    instance an own `render` accessor in place of the wrapped value:
    - The getter returns one tracked wrapper for each stored function.
    - The setter stores the new function.
    - A guard for each instance makes a nested wrapper call through. So
      `this.render = this.render.bind(this)` prepares the use once.
    - When the instance already has an own accessor `render`, read through
      its getter and write through its setter. This part changes the decision
      of the section "Class Renders". It also changes the same limit in the
      Storybook guide and the guard of design call I13. Ask the user before
      this part, or keep the guard for such an instance.
    - An own `render` that is neither configurable nor writable stays
      without a hook, because no accessor can replace it.
    - C covers assignments in the constructor and later, such as in
      `UNSAFE_componentWillMount`. It misses a later `Object.defineProperty`
      write of `render`, and a read of the descriptor sees an accessor.
    - Test the constructor case, the will-mount case, and a base class with
      an own accessor `render` on both compilers. Update the README entry of
      `story-class-renders.ts`.
    - A prototype of C under React 19.2.3 tracked the constructor, bound,
      will-mount, field, and method cases once each. It missed only a
      constructor that writes `render` with `Object.defineProperty`.
    - Effort: Small.
  - **D.** State the limit in the protocol and the guide. This changes the
    section "Rendering". Effort: Small.
  - **E.** B and C together. E also covers a `defineProperty` write during
    construction. Effort: Medium.
- **Left out:**
  - Use a proxy for each property write. C covers the same writes.
  - Rewrite each `this.render = ...` statement. It misses aliased, computed,
    and `Object.assign` writes.
  - Treat such a class as one that Mokly does not compile. Its type then
    changes.
  - Replace the class type. It breaks the identity of the class.
- **Wider fix:** E. It tracks every function that React can call as
  `render`, a `defineProperty` write during construction included.
- **Previous examples:** The type failures of track I decision 3 led to its
  outcome J of 2026-11-28: instrumentation where the module defines each
  component. A probe of fix round 1, on 2026-11-30, showed this
  construction-order case.
- **Related:**
  - [story-uses-in-module-scope-jsx.md](./story-uses-in-module-scope-jsx.md)
    shares code. A module-level element of a class story component with
    `static defaultProps` records no use in the same wrapped render. React
    gives the class a copy of the props.
  - [story-class-uses-with-refs.md](./story-class-uses-with-refs.md) shares
    code. A class story component use with an explicit `ref` records nothing,
    and its option C also instruments the class constructor.
  - [story-class-initialization-slots.md](./story-class-initialization-slots.md):
    its option E builds the one class hook that option C here asks for.
  - [sidecar-readme-split.md](./sidecar-readme-split.md): a weak link, the same
    file. Its options B and C move or rewrite the text of
    `packages/mokly/src/sidecar/README.md` that the **Location** here names, so
    a line pointer here can move. Neither item waits for the other.
  - [storybook-guide-passes-300-lines.md](./storybook-guide-passes-300-lines.md):
    the same file, `docs/guides/authoring/storybook.md`. That item splits the
    guide into pages by concept. Its options A and B move the section "JSX that
    records no use", which the **Location** here names, to a new page, such as
    `authoring/story-uses.md`. Options C and D here change the text of that
    section, and that text then goes to the page that takes the section. The
    branch that lands second updates the path. Neither item waits for the other.
- **Recommendation:** C. It covers the reported write, later assignments, and
  an own accessor `render` with one Small runtime change. E protects the
  codebase best, but its one extra case is a `defineProperty` write during
  construction.
- **Action:** fix after merge, apply C, because the likelihood is Rare, the
  severity is Medium, and the fix does not get harder after the merge.
