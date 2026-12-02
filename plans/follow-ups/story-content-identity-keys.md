# Content copies break identity lookups of supplied values

- **Severity:** High. **Likelihood:** Rare. **Effort:** Medium. **Confidence:** High. **Harder later:** No.
- **Kind:** Needs decision.
- **Added:** 2026-12-01, from the branch `calummoore/mokly-storybook-integration`, Milestone 38 review round 1 of `plans/storybook-support.md`, finding 252, with the new problem of its check. Review round 2 of the same milestone added option G, the open cases of each option, and the closing rule, from finding 557 and its check.
- **Location:** `packages/mokly/src/sidecar/story-content-values.ts:32-54`, the `shape` function, and `:116-131`, the `writeCopy` function. `packages/mokly/src/sidecar/story-use-content.ts:44-94`, the `elementSlot` function, and `:96-109`, in the `storyUseContent` function. `docs/protocol/mokly-story-component-uses.md`, section "Content". `tests/fixtures/sidecar/story-component-content.ts:129`, the `map` case, which `tests/sidecar_story_component_content.test.ts` renders.
- **Reason:** On 2026-11-30 the user chose to decide every open follow-up item after the Storybook branch `calummoore/mokly-storybook-integration` merges into `main`. The recommended option G changes the placement rule and the slot name rule of the section "Content" of `docs/protocol/mokly-story-component-uses.md`, and no recorded user decision covers that change.

- **Source:** Review.
- **Category:** Product bug.
- **Terms:**
  - **Story component use:** a JSX element whose type is the `component` of
    a stories file's meta. Mokly records it as an instance of that stories
    entry.
  - **Implicit slot:** each element that a screen supplies to a story
    component use in a prop value. Its slot region keeps the element in the
    screen's comparison. The slot has a placement when its region renders.
  - **Slot element:** the element that Mokly makes for a supplied element. It
    renders the supplied element inside the slot region.
  - **Content copy:** the copy that Mokly makes of each container in a prop
    that holds a supplied element. The copy holds a slot element in place of
    each supplied element, and the receiving component gets the copy.
  - **Transparent region:** an instance region whose output compares as the
    consumer's own output in Changes.
- **Background:**
  - The section "Content" of `docs/protocol/mokly-story-component-uses.md`
    makes each element in a prop value an implicit slot. The element is the
    whole value, or it is inside an array, a plain object, a `Map`, or a
    `Set`.
  - On 2026-11-26 the user chose that every prop value records without a
    failure, and that each element inside a value gets its own implicit
    slot.
  - The section "Rendering" of the same page rejects a render through React's
    reconciler, because Mokly ships no private React runtime. So Mokly places
    a slot only when the slot element that it made renders.
  - On 2026-11-30 the user chose that a use whose implicit slot has no
    placement becomes a transparent region. The section "Content" states it.
  - `shape`, at `story-content-values.ts:32-54`, makes each key and value of a
    `Map` and each member of a `Set` a member of the copy. `writeCopy`, at
    lines 116-131, writes the slot element of each member that is an element.
    It writes it as a `Map` key at line 121 and as a `Set` member at line 124.
  - `elementSlot`, at `story-use-content.ts:44-94`, makes the slot element
    and names the slot. `storyUseContent` projects each prop on its own,
    with its own copies, at lines 96-109.
  - A stories entry with `contentSlots: false` gets no copies, under the
    section "Content Without Slots".
- **Problem:**
  - A component that looks up a supplied value by identity misses after
    Mokly replaces the value. A probe of 2026-12-01 passed
    `items = new Map([[icon, "Selected"]])` and `selected = icon`, with a
    `pick` function that returns `icon`. `items.get(selected)` and
    `items.get(pick())` returned `undefined`, and `new Set([icon]).has(icon)`
    returned `false`. React alone rendered `Selected`.
  - A value that two props hold becomes two different copies, because each
    prop gets its own copies. For an object that holds an element and is in
    both `items` and `selected`, `items.indexOf(selected)` returned `-1`. A
    select or tabs component that compares `option === value` then shows no
    selection.
  - The render fixture has a `Map` with string keys only, at
    `tests/fixtures/sidecar/story-component-content.ts:129`. So no test
    catches either case.
- **Screenshot:** None, because the problem needs its own reproduction
  project in a running Serve. A picture would show a consumer screen that
  selects content from an element-keyed `Map`, with a box around the place
  where the selected content does not appear.
- **Impact if no action:** A component can omit or replace visible content
  only because its story has slot tracking on. A select or tabs component
  can show no selection.
- **Root question:** How does a receiving component find a supplied value by
  identity, as it does without Mokly, while Mokly records the elements in
  that value as slots?
- **Options:**
  - **A.** Keep `Map` keys as supplied, and project the values. Record each
    element inside a key as a slot without a placement, and write that rule
    in the section "Content". A key that a function returns then finds its
    value, because the `Map` keeps the original key. Open cases: a key that
    reaches the component through another prop still misses, because that
    prop gets its own slot element. `Set` members and a value that two props
    hold stay copies. Effort: Small.
  - **B.** Translate the original keys in the lookup methods of the copied
    `Map`, and keep the slot elements as keys for iteration. A direct call of
    a native `Map` method on the copy still sees the slot elements. Open
    cases: a key that another prop holds is that prop's own slot element, so
    it still misses. `Set` members and a value that two props hold stay
    copies. Effort: Medium.
  - **C.** Keep the original identity of each supplied value in all props.
    Move slot placement to render-time tracking. Cover a value that two props
    hold as well as `Map` keys. This needs two open parts:
    - A placement path for a supplied HTML element, through the compiled
      body that returns it.
    - A slot for an element that `cloneElement` copies. Mokly's JSX shim,
      the `element` method of `packages/mokly/src/sidecar/story-use.ts`,
      gives a story component element a hidden `storyInvocation` prop that
      carries its use. It gives an HTML element no such prop, because it
      returns that element unchanged at line 178.
    - Open cases: none of the three.
    - Effort: Large.
  - **D.** Do A for each `Map` key and each `Set` member that is an element
    or holds one:
    - Keep that same value as supplied wherever else it occurs in the props
      of the use. Record each element in it as a slot without a placement.
    - Project the other elements as now.
    - Write the rule in the section "Content".
    - Add fixture cases, which `tests/sidecar_story_component_content.test.ts`
      renders: an element-keyed `Map` read through a function, the same
      `Map` read through a second prop, and a `Set`.
    - Cost: a `Set` of elements that renders loses its placements, so the use
      becomes a transparent region.
    - Open case: a value that two props hold, outside a `Map` key and a `Set`
      member, still becomes two copies.
    - Effort: Small.
  - **E.** Project all props of one use together. Make one copy for each
    original container and one slot element for each original element, with
    one slot named at its first place. It changes the slot name rule for a
    repeated element. Open cases: a `Map` key or a `Set` member that reaches
    the component from outside its props, such as through a function, still
    misses. Effort: Small.
  - **F.** When the props of a use hold an element in a `Map` key or a `Set`
    member, pass all props unchanged. Record each element as a slot without
    a placement, so the use becomes a transparent region. Cost: every content
    edit of such a use then shows on the screen. Open case: in a use without
    such a key or member, a value that two props hold still becomes two
    copies. Effort: Small.
  - **G.** Do D and E together:
    - Keep each `Map` key and each `Set` member that is an element or holds
      one as supplied, wherever it occurs in the props of the use. Record
      each element in it as a slot without a placement, as in D.
    - Project the other values of all props of the use together, with one
      copy for each original container and one slot element for each original
      element, named at its first place, as in E.
    - Write both rules in the section "Content".
    - Add the fixture cases of D, and a value that two props hold, such as
      one object in `items` and in `selected`, read with `indexOf`.
    - Costs: those of D and E. A `Set` of elements that renders loses its
      placements, and the slot name rule for a repeated element changes.
    - Open case: an original value that reaches the component from outside
      its props still misses in a copied array or plain object. The item
      records no such case.
    - Effort: Medium.
- **Left out:**
  - Change the original `Map` in place. It changes the data of the
    application.
  - Change the element in place. React 19.2.3 freezes the elements of a
    development build.
  - A `Proxy` in place of the copied `Map` of B. A native
    `Map.prototype.get.call` throws on a proxy.
  - Tell the author to set `contentSlots: false`. It turns off the slots of
    every use of the entry to fix one prop.
  - Keep the whole element-keyed `Map` unchanged. A is better, because it
    keeps the slots of the `Map` values.
- **Wider fix:** C. It removes the identity change at its cause. Its open
  parts are the placement of a supplied HTML element and the slot of a
  cloned element.
- **Previous examples:**
  [story-content-container-copies.md](./story-content-container-copies.md):
  the copy of an array subclass broke private state keyed by the original
  instance.
- **Related:**
  - [story-class-initialization-slots.md](./story-class-initialization-slots.md):
    the same cause, a shared wider fix, options that conflict, and work that
    waits for this answer. Option C here is option D there. Decide this item
    first.
  - [story-content-container-copies.md](./story-content-container-copies.md):
    the same `shape` and `copy` functions. Its option E uses the same rule
    of a slot without a placement as A, D, F, and G here.
  - [story-use-implementation-proof.md](./story-use-implementation-proof.md):
    A, D, F, and G leave the elements of a key without a slot region. A code
    edit of a component inside such a key can then give a false
    `implementation` reason until that item has an answer.
  - [content-slots-switch-and-mokly-elements.md](./content-slots-switch-and-mokly-elements.md):
    the same `elementSlot` function. C here removes the Mokly element that
    `elementSlot` makes at `story-use-content.ts:79-93`, which that item's
    switch handles.
  - [slot-marker-free-text.md](./slot-marker-free-text.md): a weak link. E
    and G here change the slot name rule of `elementSlot`, and that item
    decides how the marker carries the slot name.
  - [story-slot-placements-with-different-inputs.md](./story-slot-placements-with-different-inputs.md):
    the same code, for E and G. They give one slot element to an element
    that two props hold. A component that renders both props then places
    one slot twice. That item decides the rule for repeated placements of
    one slot, which stop the build when their inputs differ.
  - [story-ref-number-equality.md](./story-ref-number-equality.md) and
    [story-uses-in-module-scope-jsx.md](./story-uses-in-module-scope-jsx.md):
    weak links. They cite lines 51 and 70-75 of `story-use-content.ts`, in
    the `elementSlot` function that C here rewrites. Neither item waits for
    this one.
- **Recommendation:** G, changed from "D, and E when the user wants the
  two-prop case fixed" by the second review, which asks for one letter. G
  closes all three cases that the item records, with the Small rules of D
  and E.
  D alone leaves a value that two props hold as two copies, and A fixes
  only a key that a function returns. C best protects the codebase, once
  render-time placement covers every supported element.
- **Action:** ask the user, because G changes the placement rule and the
  slot name rule of the section "Content" of
  `docs/protocol/mokly-story-component-uses.md`, and no recorded user
  decision covers that change.
- **Done when:** The section "Content" states the chosen rule, and the code
  and a test agree with it. The closing branch removes from the status line
  of `docs/protocol/mokly-story-component-uses.md` each case that the
  applied option fixes: `Map` keys, `Set` members, and a value that two
  props hold. For each case that stays open, the branch narrows the status
  line to that case and adds a follow-up item that the line links.
