# Supplied component types collide by name

- **Severity:** High. **Likelihood:** Rare. **Effort:** Large. **Confidence:** High. **Harder later:** Yes.
- **Kind:** Needs decision.
- **Added:** 2026-11-30, from the branch `calummoore/storybook-track-i-story-component-usage-mpng`, track I of the Storybook support plan, review round 2, finding 89, its wider fix: option E, with option C as the fallback.
- **Location:** `packages/mokly/src/sidecar/story-element-props.ts:52-80`, the `typeName` function, `packages/mokly/src/sidecar/story-components.ts:62-66`, the `declaredName` method, `docs/protocol/mokly-story-component-recorded-props.md`, sections "Value Forms" and "Element Type Names", which state design call I18 of track I, and `docs/protocol/mokly-story-component-changes.md`, sections "Inputs Of A Use" and "Transparent Regions".
- **Reason:** On 2026-11-30 the user chose to decide every open follow-up item after the Storybook branch `calummoore/mokly-storybook-integration` merges into `main`. The recommended option changes the canonical form of a supplied element, the type name rule of the recorded props page, and design call I18, and no recorded user decision covers that change.

- **Source:** Review.
- **Category:** Product bug.
- **Terms:**
  - **Story component use:** a JSX element whose type is the `component` of
    a stories file's meta. Mokly records it as an instance of that stories
    entry.
  - **Canonical form:** the recorded form of an element that a screen
    supplies to a story component use: its type name, its key, and its data
    props. It joins the recorded props of the use.
  - **Props digest:** a hash of the recorded props of a use. Changes compares
    a use by its id, its component path, and its props digest.
  - **Implementation proof:** the evidence that the output of a component
    changed while its caller inputs stayed equal. Changes then lists the
    component as changed and its consumers as affected.
  - **Transparent region:** an instance region whose output compares as the
    consumer's own output.
- **Background:**
  - On 2026-11-30 the user answered track I decision 10 with D. The recorded
    props of a story component use hold each element that the screen
    supplies, in its canonical form.
  - Design call I18 of track I, of 2026-11-30, gives the type name. It is the
    tag of an HTML element, or else the `displayName`, then the `name`, of a
    component, through `memo` and `forwardRef`. The section "Element Type
    Names" of `docs/protocol/mokly-story-component-recorded-props.md` states
    the same rule. Its section "Value Forms" defines the canonical form.
  - Fix round 2 of 2026-11-30 changed I18. An empty name and the name
    `default` count as absent. The type name is then the name of the binding
    that declares the component in its module, or the module path for a
    default export.
  - The section "Inputs Of A Use" of
    `docs/protocol/mokly-story-component-changes.md` says that a new type of
    a supplied element changes the props digest of the use.
  - A component can read the type of a supplied element and render something
    outside its slot, such as a label. When the two types of a swap record
    one name, Changes sees equal props digests and a changed output. It
    treats the change as an implementation proof of the receiving component.
  - Review round 2 of 2026-11-30 found that anonymous `forwardRef` and `memo`
    types all recorded the name `anonymous`. Default exports that the
    transform named `default` all recorded `default`. With the built CLI, a
    screen swapped the anonymous `forwardRef` type `First` for `Second` in
    supplied content. Changes left the consumer screen `unmodified`. It
    marked the receiving component `changed` and the screen `affected`.
  - Fix round 2 of 2026-11-30 applied option D below. `typeName` treats an
    empty name and the name `default` as absent. It then uses the first
    declared name in the chain of the type.
  - `declaredName` gives the binding name, or the module path for a default
    export. The transform no longer defines a `name` of `default` on the
    result of a `memo` or `forwardRef` call.
  - Only a top-level declaration of a repository-owned module has a declared
    name. The transform records it through `mark` or `binding`. Design call
    I13 of track I, of 2026-11-28, limits these declarations. Since
    2026-11-30, they include a top-level `let` or `var` binding and a
    top-level assignment to such a binding. They do not include an
    assignment to an object member.
- **Problem:** After option D, two kinds of supplied type still record one
  name for two components. A swap of one for the other then gives equal props
  digests.
  - Two components with one name from two modules, such as `Button` from
    `a/Button.tsx` and from `b/Button.tsx`, both record `Button`. The probe of
    2026-11-30 showed one props digest for this pair.
  - A type without a runtime name and without a declaration records
    `anonymous`. Examples are an object member that a module assigns later,
    such as `Tabs.Panel = forwardRef(...)`, a type from a function, and an
    installed type without a name.
- **Impact if no action:** Changes can leave a screen `unmodified` after its
  author swaps one supplied component for another. It then lists the
  receiving component as changed and its other consumers as affected,
  although the code of that component did not change.
- **Root question:** How does Changes show a swap of supplied component types
  on the screen that made it, when the types share a name or have none?
- **Options:**
  - **A.** Keep private declaration names for anonymous `forwardRef` types.
    Use them when the runtime names are absent. Add the reproduced comparison
    case. D replaced A. Effort: Small.
  - **B.** Give recorded type names one shared resolver with private
    declaration data and the existing order of runtime names. Keep the
    properties of product components unchanged. D replaced B, because B keeps
    the added name `default`. Effort: Small.
  - **C.** Make a use transparent in Changes when a supplied element has a
    type without a name. Edits then stay visible, but such a use loses its
    own projection. This changes the section "Transparent Regions". The usage
    record needs a sign for such a use. C follows the format rules that
    [usage-record-format-versions.md](./usage-record-format-versions.md) records.
    Effort: Medium.
  - **D.** B with these changes:
    - The transform stops defining `name` on the result of a `memo` or
      `forwardRef` call. It keeps `name` only where it restores the standard
      JavaScript name of a function or a class that it renamed.
    - The resolver treats an empty name and `default` as absent. It uses the
      declared name, and the module path for a default export.
    - It reads the declared name of each object in the chain before it
      follows a Mokly element.
    - Update the type name rule of the section "Element Type Names", which
      holds design call I18, and the sidecar README. Add swaps of
      `forwardRef`, `memo`, and default export types to the content test on
      both compilers.
    - Fix round 2 of 2026-11-30 applied D. Effort: Small.
  - **E.** Record the declaring module of each repository component type in
    its canonical form, next to its name. For an installed type, record its
    package export from an index of installed exports. A moved component file
    then changes the props digests of its uses. This changes the canonical
    form of the sections "Value Forms" and "Element Type Names", which hold
    design call I18. E changes the props digest of each use with supplied
    elements once, so each catalogue that a release publishes before E adds to
    that cost. Under esbuild, no index of installed exports exists, so two
    installed types with one name still collide. Effort: Medium.
  - **F.** Extend D to members. The transform also records a declared name,
    such as `Tabs.Panel`, for a top-level assignment of a component to a
    member. F leaves the types with one name and the installed types without
    a name. Effort: Small.
- **Left out:**
  - Change nothing. The swap stays hidden.
  - Set `displayName` or `name` on product components. Product code then sees
    another value, as the added name `default` showed.
  - Hash the source of a render function. The section "Inputs Of A Use" says
    that Mokly never fingerprints a callback's source or a function's
    identity.
  - Number the unnamed types of each render. The numbers change between
    revisions.
  - Add the module to a name only when two types share the name in one build.
    Each side of a comparison often loads only one of the two modules.
  - Make a use transparent when other code reads the type of a supplied
    element. Track I decision 10 rejected this as its option E, because Radix
    `asChild` reads every prop.
- **Wider fix:** E, with C as the fallback. E gives each type with a known
  origin its own form. C keeps a swap of a type without any origin visible on
  the screen.
- **Previous examples:** Track I decision 10 records earlier hidden content
  edits. Before fix round 2, `tests/story_use_element_props.test.ts`
  covered named render functions and explicit display names, but not
  anonymous wrappers.
- **Related:**
  - [story-use-implementation-proof.md](./story-use-implementation-proof.md)
    has the same effect and a shared wider fix. Its option C compares the
    region of a use as the consumer's own output when the component code is
    the same on both sides. A swap then shows on the screen for every type.
    Its option A alone removes the false proof, so a swap of two types with
    one name then drops out of Changes. Apply this item, or C there, before
    or with A there. C here and C there both change the section "Transparent
    Regions".
  - [installed-story-components-across-folder-graphs.md](./installed-story-components-across-folder-graphs.md)
    shares code with E. Its option B builds the index of installed exports
    that E needs for an installed type.
  - [usage-record-format-versions.md](./usage-record-format-versions.md)
    records the earlier format raise. Only C changes the published usage
    record here.
  - [story-recorded-props-value-kinds.md](./story-recorded-props-value-kinds.md):
    the same cause: two caller inputs that give one record. Options C and H
    of that item and E here change the recorded form of a supplied element.
    Make them one change. If the user takes E here, that item prefers its H
    to its E, so that the element form changes once.
  - [recorded-props-accessor-objects.md](./recorded-props-accessor-objects.md):
    a weak link, the same class: two caller inputs that give one record.
    That item covers an object with an accessor field or a non-enumerable
    field. Neither item waits for the other.
  - [factory-binding-original-identity.md](./factory-binding-original-identity.md):
    a weak link, the same `binding` method of `StoryUses`. It declares the
    binding name of a factory result, at
    `packages/mokly/src/sidecar/story-use.ts:167`, and `declaredName` gives
    that name to the type name rule here. Option B of that item must keep
    that declaration for the original object. Neither item waits for the
    other.
- **Recommendation:** E, with C as the fallback for each type that E cannot
  identify. E changes the props digest for a swap of two types with one name,
  which C alone does not cover. Option C of the implementation proof item
  protects the codebase best, because it covers every caller input that Mokly
  does not record.
- **Action:** ask the user, because E changes the canonical form of the
  sections "Value Forms" and "Element Type Names", which hold design call I18.
  No recorded user decision covers that change. C changes the section
  "Transparent Regions".
