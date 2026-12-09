# Lowercase component bindings lose their type

- **Severity:** Medium. **Likelihood:** Rare. **Effort:** Small. **Confidence:** High. **Harder later:** No.
- **Kind:** Needs decision.
- **Added:** 2026-11-30, from the branch `calummoore/storybook-track-i-story-component-usage-mpng`, track I of the Storybook support plan, found by the docs agent of fix round 2.
- **Location:** `packages/mokly/src/sidecar/story-body-transform.ts:37`, the `componentName` check, `:39-75`, the `exportedComponents` function, and `:103`, the `include` check in `transformStoryBodies`, with its uses at `:196`, `:206`, and `:219`, `packages/mokly/src/sidecar/story-body-values.ts:54-73`, the `componentValue` function, `packages/mokly/src/sidecar/story-use-bindings.ts:66-87`, the `binding` method of `BodyBindings`, `docs/protocol/mokly-story-component-uses.md`, section "Rendering", which states design call I13 of track I, `docs/guides/authoring/storybook.md`, section "Keep React element types", and the entry of `story-body-transform.ts` in `packages/mokly/src/sidecar/README.md`, section "Story Component Uses".
- **Reason:** On 2026-11-30 the user chose to decide every open follow-up item after the Storybook branch `calummoore/mokly-storybook-integration` merges into `main`. The recommended option changes the section "Rendering" and design call I13, and no recorded user decision covers the uppercase condition.

- **Source:** Review.
- **Category:** Product bug.
- **Terms:**
  - **Story component use:** a JSX element whose type is the `component` of
    a stories file's meta. Mokly records it as an instance of that stories
    entry.
  - **Story body transform:** `transformStoryBodies` in
    `story-body-transform.ts`. It adds the usage hook to each component that
    a repository module defines at its top level, on both compile paths.
  - **Compiled component:** a component that the story body transform
    instruments where its module defines it. It keeps its own type.
  - **Mokly element:** a React element of a Mokly type that renders the
    original element inside Mokly's markers. A parent that checks
    `child.type` sees the Mokly element.
- **Background:**
  - The section "Rendering" of `docs/protocol/mokly-story-component-uses.md`
    gives the compile rule. Mokly compiles a component that a
    repository-owned module defines at its top level, under a name or as its
    default export. A compiled component keeps its type, so
    `child.type === Tab` holds.
  - Design call I13 of track I, of 2026-11-28, gives the same rule. The guide
    section "Keep React element types" asks authors to define each component
    at the top level, under a name or as a default export.
  - The same section "Rendering" names two kinds of element that render
    through a Mokly element. One is a supplied element of a component that
    Mokly does not compile. The other is each use of a story component that
    Mokly does not compile.
  - The story body transform reads only some top-level bindings. Its
    `include` check, at `story-body-transform.ts:103`, accepts a name that
    starts with an uppercase letter, through `componentName` at `:37`.
  - It also accepts a binding that `exportedComponents` finds: one that the
    module exports under such a name, or as its default export. Each
    declaration branch skips every other binding.
  - So `export function card() {}` and `export const card = forwardRef(...)`
    are not compiled. `function badge() {}` with `export { badge as Badge }`
    is compiled, and so is `export default card`.
  - The sidecar README states this condition in its entry of
    `story-body-transform.ts`. The section "Rendering", which holds I13, and
    the guide do not.
  - JSX treats a lowercase identifier as an HTML tag: esbuild compiles
    `<card />` to `jsx("card", {})`. So a screen uses such a component under
    an uppercase alias, such as `import { card as Card }`. A member
    expression, such as `<ui.card />`, also works.
  - The check came with commit `091a955ca` of 2026-11-28. That commit built
    the outcome J of track I decision 3, of 2026-11-28, which keeps component
    types. So the gap is older than the review rounds.
  - On 2026-11-30, I13 gained `let` and `var` bindings and top-level
    assignments. Its reason: the declaration keyword must not change the
    rendered result. Today the case of a name changes it.
- **Problem:** A component with a lowercase top-level binding is not compiled,
  although the section "Rendering" says it is. A probe of 2026-11-30 gave
  these results on esbuild and on Vite:
  - A story component `card`, rendered as `<Card />` after
    `import { card as Card }`: `child.type === Card` was false with stories
    and true without. The use recorded `Card` through a Mokly element.
  - An uppercase control `Upper` and the export alias `badge as Badge` kept
    their types in both builds.
  - A supplied `<Item />` of the lowercase component `item`, which has no
    story, inside a story container `Box` that keeps only children of type
    `item`. `Box` rendered `<section></section>` with stories, and
    `<section><u>supplied</u></section>` without.
- **Impact if no action:** A screen that uses such a component can render
  differently from the product. A type check fails, and a parent that filters
  its children by type drops a supplied child. The page promises that the
  type stays.
- **Root question:** Which top-level bindings does Mokly compile, so that the
  rule predicts which components keep their type?
- **Options:**
  - **A.** Add the uppercase condition to the section "Rendering", which holds
    design call I13, and to the guide section "Keep React element types".
    Mokly then compiles a top-level binding with an uppercase first letter. It
    also compiles one that the module exports under such a name or as its
    default export. The guide tells authors to give each component such a
    name. This narrows a requirement. Effort: Small.
  - **B.** Make the transform compile every top-level binding, whatever its
    case. B also instruments hooks and helpers that are not components:
    - Each call of such a function runs through the usage hook.
    - A function that a top-level call returns gets a component wrapper in
      place of the original value, through `BodyBindings.binding`. Only a
      class, or a function with prototype members, that is not a React class
      keeps its value.
    - Test a lowercase function, a lowercase `forwardRef` value, a hook, and
      a call result that returns a helper, on both compilers.
    - Effort: Medium.
  - **C.** Compile a lowercase binding only when its value has the shape of a
    component:
    - A function literal whose body holds JSX.
    - A `memo` or `forwardRef` call.
    - A class that extends a React component class.
    - A call result that is a `memo` or `forwardRef` object at runtime.
    - State the shape test in the section "Rendering", which holds I13. A
      lowercase component that renders without JSX, or a class with another
      base class, stays uncompiled.
    - Effort: Medium.
- **Left out:**
  - Change nothing. The rule then promises a type that the code does not
    keep.
  - Read each stories meta statically, and compile each binding that a meta
    names, whatever its case. It needs a static read of each stories file
    before compilation. It also misses a supplied element of a lowercase
    component without a story, as the `Box` case shows.
- **Wider fix:** B. The code then follows the stated rule for every binding,
  so no condition is left for the rule to state.
- **Previous examples:** Fix round 2 of 2026-11-30 widened the transform to
  `let` and `var` bindings, TypeScript-only assertions, and top-level
  assignments. The declaration keyword had changed the rendered result.
  Fix round 1 found that render fields of classes changed child element types
  in the same way. In both cases the syntax that the transform read was
  narrower than the compiled set of the protocol.
- **Related:**
  - [content-slots-switch-and-mokly-elements.md](./content-slots-switch-and-mokly-elements.md)
    has the same effect: a Mokly element reaches a component that checks the
    types of its children. Its option D restores the originals only for a
    receiver with `contentSlots: false`.
  - [story-uses-in-module-scope-jsx.md](./story-uses-in-module-scope-jsx.md)
    shares the code path. A module-level element of a component that Mokly
    does not compile gets a Mokly element, so a lowercase component meets
    that item too.
  - [factory-binding-original-identity.md](./factory-binding-original-identity.md):
    options that interact. B here also sends each lowercase call result
    through `BodyBindings.binding`, so more values get the wrapper and the
    identity gaps of that item. Its option B keeps the original object of
    each function that a repository-owned module creates, so it also closes
    those gaps for such a value.
  - [sidecar-readme-split.md](./sidecar-readme-split.md): a weak link, the same
    file. Its options B and C move or rewrite the text of
    `packages/mokly/src/sidecar/README.md` that the **Location** here names, so
    a line pointer here can move. Neither item waits for the other.
  - [storybook-guide-passes-300-lines.md](./storybook-guide-passes-300-lines.md):
    the same file, `docs/guides/authoring/storybook.md`. That item splits the
    guide into pages by concept. Its options A and B move the section "Keep
    React element types", which the **Location** here names, to a new page, such
    as `authoring/story-uses.md`. Option A here changes the text of that
    section, and that text then goes to the page that takes the section. The
    branch that lands second updates the path. Neither item waits for the other.
- **Recommendation:** A. The narrower rule loses only rare aliases, and the
  rule then predicts compilation. B protects the codebase best, because the
  code then follows the rule, but it instruments functions that are not
  components.
- **Action:** ask the user, because A changes the section "Rendering", which
  holds design call I13. B and C change which functions Mokly instruments, and
  no recorded decision covers the uppercase condition.
