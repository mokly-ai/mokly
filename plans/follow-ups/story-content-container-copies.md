# Content copies break array subclasses with private state

- **Severity:** High. **Likelihood:** Rare. **Effort:** Medium. **Confidence:** High. **Harder later:** No.
- **Kind:** Needs decision.
- **Added:** 2026-11-30, from the branch `calummoore/storybook-track-i-story-component-usage-mpng`, track I of the Storybook support plan, review finding 8, its wider fix: options D and E of its check.
- **Location:** `packages/mokly/src/sidecar/story-content-values.ts:32-54`, the `shape` function, and `:92-103`, the `copy` function, `packages/mokly/src/sidecar/story-use-props.ts:136-160`, the `copyContainer` function, and `docs/protocol/mokly-story-component-uses.md`, section "Content".
- **Reason:** On 2026-11-30 the user chose to decide every open follow-up item after the Storybook branch `calummoore/mokly-storybook-integration` merges into `main`. Options D and E narrow the content rule of the answer E to track I decision 2, which the user chose on 2026-11-26.

- **Source:** Review.
- **Category:** Product bug.
- **Terms:**
  - **Story component use:** a JSX element whose type is the `component` of
    a stories file's meta. Mokly records it as an instance of that stories
    entry.
  - **Implicit slot:** each element that a screen supplies to a story
    component use, in a prop value. Its slot region keeps the element in the
    screen's comparison.
  - **Content copy:** the copy that Mokly makes of each container in a prop
    that holds a supplied element. The copy holds the slot element in place
    of the supplied element, and the receiving component gets the copy.
  - **Transparent region:** an instance region whose output compares as the
    consumer's own output.
- **Background:**
  - The copy rule is in the `shape` function, at
    `story-content-values.ts:32-54`. Mokly copies an array, every subclass
    included, an object whose prototype is `Object.prototype` or `null`, a
    `Map`, and a `Set`. Every other value stays unchanged, and its elements
    get no slot.
  - On 2026-11-30 the track I branch applied option A below. The copy of an array
    now keeps the prototype of the source array, at
    `story-content-values.ts:97`, in the `copy` function. So an
    `IconList extends Array` keeps its `first()` method and its `instanceof`
    checks.
  - The recorded props keep an array subclass as an array. Each element in it
    records its canonical form: its type name, its key, and its data props.
    See `story-use-props.ts:136-160`, the `copyContainer` function.
  - On 2026-11-26 the user chose answer E to track I decision 2. Every prop
    value records without a failure, and an element inside a value gets its
    own implicit slot. The section "Content" of the story uses page lists the
    containers: an array, a plain object, a `Map`, or a `Set`.
  - On 2026-11-30 the user chose answer D to track I decision 10. A use whose
    supplied slot never renders becomes a transparent region in the screen's
    comparison.
- **Problem:** The copy is a new array with the prototype of the source. A
  subclass whose methods read private fields, such as `#items`, throws a
  `TypeError` on the copy. A subclass that keeps state in a weak map keyed by
  the instance finds no state for the copy. Before option A, the check of
  2026-11-30 showed that the copy of an `IconList` lost `first()` and threw.
- **Impact if no action:** A component can throw while it renders a valid
  prop that worked before Mokly tracked story component uses.
- **Root question:** Which prop containers can Mokly replace with a copy that
  the receiver cannot tell apart, and what does Mokly record for elements in
  other containers?
- **Options:**
  - **A.** Keep the prototype of the source array when Mokly allocates the
    copied array. Add a render case that calls an inherited method and
    records the slot. The branch applied A on 2026-11-30. Effort: Small.
  - **B.** Store the original prototype in the shape of each supported
    container, and keep it in each copy. This brings the rule of A to every
    container. It does not fix private fields or weak-map state either.
    Effort: Medium.
  - **C.** Lay the slot elements over the original array through a proxy.
    This needs care for property descriptors and frozen arrays. A private
    field read through a proxy also throws. Effort: Medium.
  - **D.** Copy only an array whose prototype is `Array.prototype`, as the
    copy rule already does for objects, `Map`, and `Set`. A subclass stays
    unchanged, and its elements get no slot. This narrows the content rule of
    the answer E to track I decision 2. Effort: Small.
  - **E.** Do D. Also record a slot without a placement for each element
    inside an uncopied container, so that the use becomes transparent.
    Effort: Medium.
- **Left out:**
  - Run the array constructor of the user again. A constructor can have side
    effects or need arguments that the copy does not have.
  - Carry the slot in a weak map keyed by the original element. Only the body
    of a compiled component can read it. A supplied HTML element has no body
    that places the slot markers.
  - Call the body again with the original container after a throw. The body
    then runs twice, so a render with side effects gives other output.
  - Tell the author to set `contentSlots: false`. It turns off the slots of
    every use of the entry to fix one prop.
  - Change the original container in place. React freezes static children
    arrays.
- **Wider fix:** D. Mokly then copies only the containers that it can
  rebuild exactly. E keeps that rule and adds the transparent region.
- **Previous examples:** None found. The `array` and `map` cases of
  `tests/fixtures/sidecar/story-component-content.ts` cover plain arrays and
  a `Map`. `packages/mokly/src/sidecar/story-reader.ts:218`, in the
  `wrapStoryHooks` function, already keeps the prototype when it copies a
  value.
- **Related:**
  - [story-use-implementation-proof.md](./story-use-implementation-proof.md):
    D and E wait for its answer. They leave the elements of an uncopied
    container without a slot region. A code edit of a component inside then
    gives the receiver an `implementation` reason.
  - [content-slots-switch-and-mokly-elements.md](./content-slots-switch-and-mokly-elements.md)
    shares code with its option D, which also reads the content copies.
  - [story-content-identity-keys.md](./story-content-identity-keys.md): the same
    `shape` and `copy` functions. That item keeps `Map` keys and `Set` members
    as supplied, with the rule of a slot without a placement of E here.
  - [story-recorded-props-value-kinds.md](./story-recorded-props-value-kinds.md):
    a weak link, the same `copyContainer` function, for the record of inputs
    that the record cannot tell apart.
  - [recorded-props-accessor-objects.md](./recorded-props-accessor-objects.md):
    a weak link, the same `copyContainer` function, which records an array
    subclass as an array. Its option B records an array or a plain object
    with an accessor field or a non-enumerable own field as a digest text,
    an array subclass included. Neither item waits for the other.
- **Recommendation:** E. It removes the throw for every array subclass. The
  transparent region keeps each edit of such content in the consumer's
  comparison, as for a slot that never renders.
- **Action:** ask the user, because D and E narrow a content rule that the
  user chose on 2026-11-26, in answer E to track I decision 2. Their result
  also depends on the open item `story-use-implementation-proof.md`.
