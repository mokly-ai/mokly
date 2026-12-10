# Factory bindings change the identity of their values

- **Severity:** High. **Likelihood:** Rare. **Effort:** Large. **Confidence:** High. **Harder later:** No.
- **Kind:** Fix after merge.
- **Added:** 2026-12-01, from the branch `calummoore/mokly-storybook-integration`, Milestone 38 review round 2 of `plans/storybook-support.md`: the wider fix B of finding 501, which its final call split off, with the new problems of the checks of findings 501 and 505 and the limit of option D of finding 558.
- **Location:** `packages/mokly/src/sidecar/story-use.ts:131-169`, the `binding` method of `StoryUses`, with the function proxy at lines 139-153 and the stand-in of a React class, `memo`, or `forwardRef` result at lines 155-165. `packages/mokly/src/sidecar/story-use-bindings.ts:66-87`, the `binding` method of `BodyBindings`, which keeps some functions unchanged at lines 68-78, `:90-98`, the `readBindingStatic` function, `:101-141`, the `mirrorStatics` function, and `:24-26`, the `classBase` function. `packages/mokly/src/sidecar/story-body-values.ts:67-72`, where each call result becomes a `binding` value. `packages/mokly/src/sidecar/story-body-transform.ts:113-124`, the `extends` rule, and `:151`, where a call result goes to `binding`. `packages/mokly/src/sidecar/story-class-renders.ts:39-50`, where the class hook swaps the props while `render` runs. `tests/fixtures/sidecar/story-component-identity.ts` and `tests/sidecar_story_component_identity.test.ts`. `docs/protocol/mokly-story-component-uses.md:121-137`, section "Rendering". The entries of `story-body-transform.ts`, `story-use.ts`, and `story-use-bindings.ts` in `packages/mokly/src/sidecar/README.md`.
- **Reason:** The fix changes how both compile paths record a component that a top-level call returns, and it is Large, so the review fixes of the branch applied only the direct fixes.

- **Source:** Review.
- **Category:** Product bug.
- **Terms:**
  - **Factory binding:** a top-level name that holds the value of a call, such
    as `const Button = makeButton()` or `const Button = require("ui-button")`.
  - **Wrapper:** the object that Mokly gives a factory binding in place of its
    value. A function gets a proxy. A React class, `memo`, or `forwardRef`
    result gets a function stand-in.
  - **Repository-owned module:** a module of the repository that Mokly
    compiles, workspace package sources included. Mokly runs an installed
    package as it ships.
  - **Class hook:** the code that Mokly adds to each class component that it
    compiles, so that its `render` runs with the prepared props of the use.
- **Background:**
  - The section "Rendering" of `docs/protocol/mokly-story-component-uses.md`
    says that a component that Mokly compiles keeps its own type, its static
    fields, and its identity in every module, at lines 121-123. Mokly
    compiles a component that a repository-owned module defines at its top
    level, under a name or as its default export, at lines 128-137.
  - The story body transform gives each top-level call result under a
    component name to the `binding` method of the runtime, at
    `story-body-values.ts:67-72` and `story-body-transform.ts:151`. A
    `require(...)` call is such a call. An `import` is not.
  - `StoryUses.binding`, at `story-use.ts:131-169`, gives such a binding a
    wrapper, so that each render of the value records its use. A function
    gets a proxy whose `apply` trap records the use, at lines 139-153. A
    React class, `memo`, or `forwardRef` result gets a function stand-in
    from `mirrorStatics`, at lines 155-165. React then calls the stand-in,
    and the stand-in renders the original with the prepared props.
    Application code holds the wrapper, not the original object.
  - The commit `fix(sidecar): preserve factory call identity` of 2026-12-01
    keeps a non-React function with prototype members unchanged, such as an
    ES5-style class, at `story-use-bindings.ts:68-78`. Its proxy reads a
    direct static accessor and `instanceof` through the original, with
    `readBindingStatic` at lines 90-98.
  - The commit `fix(sidecar): use original factory class bases` of
    2026-12-01 sends the `extends` expression of each class in a module that
    Mokly compiles through `classBase`, which gives the original value of a
    wrapper, at `story-body-transform.ts:113-124` and
    `story-use-bindings.ts:24-26`. The stand-in forwards `instanceof` to the
    original class.
  - `mirrorStatics`, at `story-use-bindings.ts:101-141`, forwards a read of
    a static field to the original with its `get` and `has` traps. It has no
    `ownKeys` and no `getOwnPropertyDescriptor` trap.
- **Problem:** These gaps stay after those commits. In-memory probes of the
  built `StoryUses.binding` at the branch head showed the first four, and a
  probe of `transformStoryBodies` showed the last one.
  - A wrapped function that React can render keeps the proxy, such as a
    function component, a bound function, or a constructor without
    prototype members. A factory returned `Widget` with a static method
    `create` that returns `this === Widget`. Then
    `new Wrapped().constructor === Wrapped` gave `false`, and
    `Wrapped.create()` gave `false`. The authored value gave `true` for
    both. No proxy rule can fix these two: the instance keeps the prototype
    of the original, and a method call passes the proxy as `this`.
  - The stand-in of a React class also passes itself as `this` to a static
    method, and `new` on it gives a React element. A factory returned a class
    `Counter` with `static #count = 3` and a static method `read` that
    returns `this.#count`. `Wrapped.read()` threw a `TypeError` with the text
    `Cannot read private member #count from an object whose class did not declare it`,
    and `new Wrapped({})` returned a React element, not a `Counter`. A static
    getter still read `3`, because the stand-in reads it with the original
    as the receiver.
  - A stand-in loses its static fields in a copy. A wrapped `memo` result
    with a static `Item` read `Item` directly, but `Object.keys` gave `[]`,
    and an object spread had no `Item`. A copy with `hoist-non-react-statics`
    also had no `Item`.
  - A subclass that code outside Mokly's compile creates from a wrapped
    React class, such as a higher-order component of an installed package
    that returns `class extends Base`, inherits the stand-in's own
    `prototype`. Its prototype had no `isReactComponent`. So React calls it
    as a function, which throws
    `Class constructor Sub cannot be invoked without 'new'`, as a probe
    showed before the `extends` fix.
  - The transform wraps `const Button = require("ui-button")`, and it does
    not wrap `import Button from "ui-button"`. So an installed function
    component that both kinds of module load has two identities, and a
    `child.type === Button` check across the two modules fails.
- **Screenshot:** None, because each case needs its own reproduction project
  in a running Serve. A picture would show a catalogue screen that renders
  the result of such a static method, or a subclass that an installed
  package creates, with a box around the failed preview or the wrong
  value.
- **Impact if no action:** A render can fail or show other output only
  because Mokly wraps the binding: a static method or a `constructor` check
  gets another answer or throws, `new` on a class gives an element, a helper
  that copies static fields loses them, a parent that compares `child.type`
  drops a child, and an installed subclass does not render.
- **Root question:** How does Mokly record the uses of a component that a
  top-level call returns, while application code keeps the original object,
  with its identity, its static fields, and its prototype?
- **Options:**
  - **A.** Add the rules that a wrapper can carry:
    - Give `mirrorStatics` `ownKeys` and `getOwnPropertyDescriptor` traps
      that list and describe the static fields of the original. Keep the
      proxy rules for the own fields of the stand-in function, such as its
      `prototype`, which cannot be configured.
    - Give a `require` call result no wrapper, as an `import` gets none. Its
      uses then render through a Mokly element, as the uses of an imported
      installed component do.
    - Limits: the `constructor` identity and the static method receivers of
      a wrapper stay, and so do `new` on a stand-in and an installed subclass
      of a stand-in.
    - Effort: Medium.
  - **B.** Instrument each function component where it is created, so that
    application code keeps the original object:
    - The transform instruments each function that a repository-owned module
      creates, also inside the body of a factory, on both compile paths. A
      factory result whose function carries this instrumentation, also
      through `memo` or `forwardRef`, then needs no wrapper.
    - Keep the stand-in of a React class. The class hook gives a class its
      slots only while `render` runs, so a class on the class hook loses the
      slots that its constructor reads, the gap of
      `story-class-initialization-slots.md`. B needs no answer of that item.
    - Keep the wrapper and the rules of the two commits above for a
      component that an installed package creates, such as the result of
      `styled.button`.
    - Limits: a React class and a component that an installed package
      creates keep their gaps, also a `require` result of an installed
      package.
    - Update the README entries of the transform, `story-use.ts`, and
      `story-use-bindings.ts`.
    - Effort: Large.
  - **C.** Give a factory-created React class a proxy, as a function gets, in
    place of the function stand-in:
    - Its `construct` trap hands each new instance to the class hook, which
      records the use while `render` runs.
    - Its `get` trap reads static fields through `readBindingStatic`. A
      static getter that reads a private static field threw a `TypeError`
      through a proxy without this receiver rule.
    - A subclass that code outside Mokly's compile creates then keeps
      `isReactComponent` and a working `super()`, `new` gives an instance of
      the class, and a copy of the static fields sees those of the original.
      A static method still gets the proxy as `this`.
    - Cost: the class hook swaps the props only while `render` runs, at
      `story-class-renders.ts:39-50`. The stand-in gives the original class
      the prepared props in its constructor. So a class that saves
      `props.children` in its constructor keeps its slot today, and it loses
      the slot under C. C waits for the answer of
      `story-class-initialization-slots.md`.
    - Effort: Medium.
- **Left out:**
  - Restore the function stand-in for every call result. It breaks
    construction, which the commit
    `fix(sidecar): keep factory construction semantics` of 2026-12-01 fixed.
  - A Mokly element at each use, or a wrapper only for the bindings that a
    stories meta names. Both break the type rule of the section "Rendering".
  - No wrapper for a bound function. A bound function can render as a
    component, such as `Template.bind({})`.
  - A status line or a guide note only. It fails the goal.
  - A render through React's own dispatch. The section "Rendering" rejects a
    render through React's reconciler, because Mokly ships no private React
    runtime.
  - A together with B. It is a combination: the rules of A serve only the
    components that B leaves to the wrapper.
- **Wider fix:** B. It keeps the original object of each function component
  that a repository-owned module creates, so such a component needs no proxy
  rule for each operation. After the answer of the class item, the same
  instrumentation can reach React classes.
- **Previous examples:** The function stand-in that each call result got
  broke construction, until the commit
  `fix(sidecar): keep factory construction semantics` of 2026-12-01 gave a
  function a proxy. That proxy then broke `instanceof` and a static getter,
  until the commit `fix(sidecar): preserve factory call identity`. A
  subclass of a factory-created React class did not render, until the commit
  `fix(sidecar): use original factory class bases`.
- **Related:**
  - [story-class-initialization-slots.md](./story-class-initialization-slots.md):
    the same code, the stand-in of a factory-created React class, and work
    that waits for its answer. C here gives such a class the class hook, so
    it gets the placement gap of that item. B keeps the stand-in of a React
    class until that item has an answer.
  - [story-compile-rule-for-lowercase-bindings.md](./story-compile-rule-for-lowercase-bindings.md):
    options that interact. Its option B also wraps lowercase call results,
    so more values get the wrapper and its gaps. B here keeps the original
    object of each of them that a repository-owned module creates.
  - [story-element-type-identity.md](./story-element-type-identity.md): a
    weak link, the same `binding` method. It declares the binding name that
    the type name rule of that item reads, at `story-use.ts:167`. B must
    keep that declaration for the original object.
  - [content-slots-switch-and-mokly-elements.md](./content-slots-switch-and-mokly-elements.md):
    a weak link. A sends a `require` result to the Mokly element path of the
    `element` method, now at `story-use.ts:208-218`, which that item's
    switch handles.
  - [fixture-undeclared-package-imports.md](./fixture-undeclared-package-imports.md):
    a weak link. The identity fixture imported the undeclared
    `hoist-non-react-statics` until the commit
    `fix(sidecar): preserve factory call identity`. A test of the static
    fields in a copy must not bring that import back.
  - [sidecar-readme-split.md](./sidecar-readme-split.md): a weak link, the same
    file. Its options B and C move or rewrite the text of
    `packages/mokly/src/sidecar/README.md` that the **Location** here names, so
    a line pointer here can move. Neither item waits for the other.
- **Recommendation:** B. It removes the gaps at their cause for each
  function component that a repository-owned module creates, and it needs
  no open answer. A React class keeps its stand-in until the class item has
  an answer, and a component that an installed package creates still needs
  the wrapper and the rules of the two commits above, so their gaps stay
  under B.
- **Action:** fix after merge, apply B, because B changes how both compile
  paths record a component that a top-level call returns, and it is Large.
  B keeps the stand-in of a React class, so it waits for no open item.
- **Done when:** Each function component that a repository-owned module
  creates keeps its original object on both compile paths, also through
  `memo` and `forwardRef`. The identity fixture shows its `constructor`
  identity, a static method receiver, and its static fields in a copy. The
  closing branch removes from the status line of
  `docs/protocol/mokly-story-component-uses.md` each case that the applied
  option fixes. For each case that stays, such as a React class or a
  component that an installed package creates, the branch narrows the
  status line to that case and adds a follow-up item that the line links.
