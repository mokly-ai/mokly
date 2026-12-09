# Repeated slot placements with new inputs stop builds

- **Severity:** High. **Likelihood:** Common. **Effort:** Medium. **Confidence:** High. **Harder later:** No.
- **Kind:** Needs decision.
- **Added:** 2026-11-30, from the branch `calummoore/storybook-track-i-story-component-usage-mpng`, track I of the Storybook support plan, review finding 82. Updated on 2026-11-30 from the re-check of finding 82 in review round 2.
- **Location:** `packages/mokly/src/sidecar/story-use-content.ts:112-117`, the `originalSlot` function, `packages/mokly/src/authoring/supplied-slots.ts:84`, `packages/mokly/src/sidecar/story-use-instance.ts:65-71`, the `resolveInstanceId` call in `prepareStoryUse`, `crates/mokly-render/src/fragments.rs:104-110`, `crates/mokly-html/src/instance_names.rs:22-50`, the `numbered_warning` function, `docs/protocol/mokly-instances.md`, section "Stability Rule", and `docs/protocol/mokly-instance-ids.md`, section "Numbered Ids".
- **Reason:** On 2026-11-30 the user chose to decide every open follow-up item after the Storybook branch `calummoore/mokly-storybook-integration` merges into `main`. The recommended option changes the warning rule that the user chose on 2026-11-19 and the replay rule of two protocol pages.

- **Source:** Review.
- **Category:** Product bug.
- **Terms:**
  - **Story component use:** a JSX element whose type is the `component` of
    a stories file's meta. Mokly records it as an instance of that stories
    entry.
  - **Implicit slot:** each element that a screen supplies to a story
    component use. Its slot region keeps the element in the screen's
    comparison.
  - **Instance key:** the digest that identifies one logical use in a view.
    It holds the input owner, the slot key, and the local id of the use.
  - **Input scope:** the owner and the slot in which uses take their local
    ids in encounter order.
  - **Hidden invocation prop:** the Symbol-keyed prop that Mokly's JSX shim
    adds to a story component element. It carries the key, the invocation
    source, and the slots of the use. `cloneElement` copies it unchanged.
- **Background:**
  - A story component can render the content that a screen supplies more
    than once. For example, it renders `children` in two places, or it clones
    each child with `cloneElement`.
  - Each placement of a slot gets a slot region. Inside it, uses take their
    ids in a fresh scope. Each placement starts with an empty set of used
    ids. See `story-use-content.ts:112-117` for a compiled story child, and
    `supplied-slots.ts:84` for the element that Mokly puts around another
    supplied element.
  - So two placements of one child give the same id and the same instance
    key. When their props agree, the core treats the second placement as a
    replay of the same use.
  - When their props differ, the core stops the build with
    `[mokly/build-invalid] conflicting fragment input {key}`, at
    `crates/mokly-render/src/fragments.rs:104-110`.
  - Under the instance rules, a repeated placement comes only from slot
    content that a component renders more than once with the same logical
    inputs. Such a placement repeats no id. See the section "Stability Rule"
    of `docs/protocol/mokly-instances.md` and the section "Numbered Ids" of
    `docs/protocol/mokly-instance-ids.md`.
  - The id of a story component use comes from its `key`, then from the
    naming props, then from the path segment of its stories entry. Its `key`
    is the key that the JSX shim recorded, at `story-use-instance.ts:65-71`.
  - A repeated id in one input scope takes the next free number, such as
    `button-2`, with the `instance-numbered` warning. `--strict` counts it.
    Its message is in `crates/mokly-html/src/instance_names.rs:22-50`, and
    it ends with this text:

    ```text
    has a numbered id; give the use a key that is unique in its input scope
    ```

  - On 2026-11-19 the user chose that every numbered use gives this warning,
    in decision 19 of the Storybook work. The section "Numbered Ids" of
    `docs/protocol/mokly-instance-ids.md` states it.
- **Problem:**
  - A component can render the same supplied story child twice with
    `cloneElement` and different labels. Both clones carry the same slot and
    start with a fresh set of used ids. They get the same instance key with
    different props, and the build stops with `conflicting fragment input`.
  - The check of 2026-11-30 reproduced this through the built sidecar on
    esbuild. Labels A and B gave one key with two props digests. Identical
    clones replayed.
  - The re-check of 2026-11-30, after the first fix round, reproduced every
    case on esbuild and on Vite. A full `mokly build --strict` of the changed
    clones exited with 1 and this error. Identical clones exited with 0.

    ```text
    [mokly/build-invalid] conflicting fragment input 9aed32c4363f6e1ae5e0f1205d73db174947295d1ccd7a54f0e64f5774972963
    ```

  - A pure child can pass a `useId` value to a story component. When a story
    receiver places that child twice, the build stops in the same way with no
    clone, at `supplied-slots.ts:84`. `useId` gives each placement a new
    value.
  - A `cloneElement` key never names a clone, because the hidden invocation
    prop keeps the key that the shim recorded, at `story-use-instance.ts:68`.
    So the advice of the `instance-numbered` warning cannot clear a numbered
    clone.
- **Impact if no action:** A screen that React renders can stop a Mokly
  build. The existing tests cover one changed clone and two identical
  placements only separately, in the `clone` and `repeat` cases of
  `tests/fixtures/sidecar/story-component-content.ts`. Since commit
  `091e8263b`, a module whose JSX import source is not React, such as
  `@emotion/react`, records story uses too. So its screens also stop the
  build. A screen with an Emotion pragma and two changed clones gave the
  same error on both compilers.
- **Root question:** When one supplied slot places a story component use more
  than once with different inputs, which identity lets every build,
  `--strict` included, accept it?
- **Options:**
  - **A.** Tell modified clones apart in the story slot path. Number their id
    collisions, and add a build test for two copies with different labels.
    Effort: Medium.
  - **B.** Give story slot placements one allocator that tells a new
    invocation apart from a replay of the same input. Keep the conflict check
    of the core for records that claim to be the same use. Effort: Medium.
  - **C.** Use one input rule for each slot scope, at both sites. A placement
    with the same id and props digest replays, and any other placement takes
    the next free number. A number that only separates placements of one slot
    gives no warning. Update `docs/protocol/mokly-instances.md` and
    `docs/protocol/mokly-instance-ids.md`. Test changed clones, a `useId`
    child, identical clones, a screen with an Emotion pragma, and a
    `--strict` build. Effort: Medium.
  - **D.** Record nothing for a placement whose inputs differ from an earlier
    placement with the same key, as the ref path does. D can copy the rule of
    design call I17 of track I, as changed on 2026-11-30, that keeps the first
    answer for each props object. Effort: Medium.
- **Left out:**
  - Keep one record for different inputs. It loses evidence.
  - Remove the conflict check of the core. It also accepts inconsistent
    replay.
  - Put a placement number into every slot id. It breaks the rule of
    `docs/protocol/mokly-component-usage-records.md` that repeated
    placements add no logical instance keys.
  - Add a Mokly facade for `react` only. Installed components call the
    `cloneElement` of React directly, so it fails the goal.
  - Document the limit only. The build still stops.
- **Wider fix:** C. One input rule covers every repeated placement of a slot,
  whatever made the copy.
- **Previous examples:** A test already checks an identical replay and
  rejects the conflicting inputs of an impure child, at
  `tests/sidecar_callback_slots.test.ts:28`.
- **Related:**
  - [story-uses-in-module-scope-jsx.md](./story-uses-in-module-scope-jsx.md)
    shares code. The rule here must not depend on how a `cloneElement` copy
    got its invocation.
  - [story-uses-with-empty-refs.md](./story-uses-with-empty-refs.md) has
    options that conflict with this item at the rule level. The section
    "Explicit Refs" of `docs/protocol/mokly-story-component-uses.md` says
    that a changed clone with a `ref` records nothing. A, B, and C here
    number such a clone on the path of the hidden invocation prop, and D
    uses one rule for both paths.
  - [story-uses-from-props-copying-jsx-runtimes.md](./story-uses-from-props-copying-jsx-runtimes.md)
    shares the clone path. Its option A makes a clone from a props-copying
    runtime record as a React clone does. Two changed clones of that kind
    then also stop the build.
  - [story-ref-number-equality.md](./story-ref-number-equality.md): options
    that conflict at the rule level. Its option A compares the props of a
    forwarded-ref use with `Object.is`. D here must compare the inputs of
    slot placements with the same equality.
  - [story-content-identity-keys.md](./story-content-identity-keys.md): the
    same code, for its options E and G. They give one slot element to an
    element that two props of a use hold. A component that renders both
    props then places one slot twice, and the rule here decides that
    repeated placement. Until this item has an answer, two such placements
    with different inputs stop the build.
  - [slot-marker-free-text.md](./slot-marker-free-text.md): a weak link, the
    same function, `slotRegion` in
    `packages/mokly/src/authoring/supplied-slots.ts`. Its line 84 starts the
    fresh set of used ids of each placement, which the rule here changes.
    Option E there changes the slot marker that `slotRegion` writes, at
    line 87. Neither item waits for the other.
  - [warning-subject-type-picked-by-hand.md](./warning-subject-type-picked-by-hand.md)
    is a weak link, the same function. Its option D changes the code that picks
    the subject of `numbered_warning` at `crates/mokly-html/src/instance_names.rs:36-40`,
    whose message this item cites. No option of either item depends on the
    other.
- **Recommendation:** C. With A or B, every `--strict` build of such a screen
  still fails on a warning that the author cannot clear. A `cloneElement` key
  never reaches the id.
- **Action:** ask the user, because C changes a rule that the user chose on
  2026-11-19: every numbered use gives the `instance-numbered` warning. C
  also changes the replay rule of two protocol pages.
