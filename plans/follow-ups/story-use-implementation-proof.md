# Caller-only edits falsely implicate story components

- **Severity:** High. **Likelihood:** Common. **Effort:** Medium. **Confidence:** High. **Harder later:** No.
- **Kind:** Needs decision.
- **Added:** 2026-11-30, from the branch `calummoore/storybook-track-i-story-component-usage-mpng`, track I of the Storybook support plan, review finding 42, with the new problems of its check and of the check of finding 8.
- **Location:** `crates/mokly-compare/src/instance_impact.rs:15-50`, the `collect` function, `crates/mokly-compare/src/instance_proof.rs:34-36`, `crates/mokly-compare/src/implementation.rs:17-46`, `crates/mokly-compare/src/view_material.rs:45`, `crates/mokly-compare/src/instance_policy.rs:67-105`, `docs/protocol/mokly-component-changes.md:18` and `:23`, and `docs/protocol/mokly-story-component-changes.md:36-71`, section "Transparent Regions".
- **Reason:** On 2026-11-30 the user chose to decide every open follow-up item after the Storybook branch `calummoore/mokly-storybook-integration` merges into `main`. The recommended option changes two protocol rules, and options A and C have real trade-offs that no recorded decision settles.

- **Source:** Review.
- **Category:** Product bug.
- **Terms:**
  - **Story component use:** a JSX element whose type is the `component` of
    a stories file's meta. Mokly records it as an instance of that stories
    entry.
  - **Props digest:** a hash of the recorded props of a use. Changes compares
    a use by its id, its component path, and its props digest.
  - **Implementation proof:** the evidence that the output of a component
    changed while its caller inputs stayed equal. Changes then lists the
    component as changed and its consumers as affected.
  - **Transparent region:** an instance region whose output compares as the
    consumer's own output.
  - **Implicit slot:** each element that a screen supplies to a story
    component use. Its slot region keeps the element in the screen's
    comparison.
- **Background:**
  - On 2026-11-19 the user chose that function props stay out of the props
    digest of a story component use. Mokly never fingerprints the source or
    the identity of a callback.
  - Changes pairs an instance of the base side with the instance of the same
    key on the branch side. The pair is an implementation proof in one case.
    The path, the props digest, the recorded inputs, and the slot material
    are equal, and the rendered material differs. See
    `instance_impact.rs:30-47` and `instance_proof.rs:34-36`.
  - `implementation.rs:17-46` adds the component to Changes with the
    `implementation` reason. Its other consumers then show as affected.
  - The table of `docs/protocol/mokly-component-changes.md` has two rows for
    this case:
    - Line 18: when a screen changes a function prop of a story component
      use, no entry changes, unless the region of the use is transparent.
    - Line 23: when a child render changes with the inputs of the parent
      unchanged, the child component changes.
  - `docs/protocol/mokly-component-review-validation.md:31-33` requires
    actual-instance render proof in a paired instance with unchanged caller
    inputs for an `implementation` reason.
  - The region of a use is transparent when its stories entry sets
    `contentSlots: false`, or when one of its implicit slots has no
    placement region. The second case is the answer D to track I decision
    10, of 2026-11-30. `instance_policy.rs:67-105` computes both cases for
    the projection.
  - Options A and C need to know whether the code of the component changed
    between the two sides. The module that declares the component can give
    that answer.
- **Problem:**
  - A screen changes only the text that a `renderLabel` callback returns. The
    story renders a fixed example, and the component source stays the same.
    Changes sees equal props digests and no slot difference. It treats the
    changed callback output as proof of a component edit.
  - An edit of a React context or of a renderer provider above a story use
    gives the same false proof. The output of the use changes with equal
    inputs.
  - The pairing at `instance_impact.rs:30-37` does not read transparency. So
    a use with `contentSlots: false` gets a false proof when a screen
    component without a story inside its content changes. A use whose
    implicit slot has no placement gets the same false proof.
  - A use whose content sits in a container that Mokly does not copy, such as
    a class instance, gets the same false proof.
- **Impact if no action:** A callback, context, or content edit in a screen
  can add the wrong component to Changes, and list its other consumers as
  affected.
- **Root question:** How does Changes tell a component edit apart from output
  that changed through a caller input that Mokly does not record?
- **Options:**
  - **A.** Suppress the implementation proof of a consumer when the
    executable inputs of the component are the same on both sides. This
    catches the isolated callback edit, and it leaves mixed edits ambiguous.
    Effort: Medium.
  - **B.** Carry a private sign of incomplete inputs from the record through
    cached renders. Require complete inputs before a pair can give an
    implementation proof. Add a callback-only regression test that checks
    Changes membership and affected consumers. Effort: Medium.
  - **C.** Do A. Also compare the region of each use whose component code is
    the same on both sides as the consumer's own output. Callback, render
    prop, and context edits then show on the screen that made them. This
    changes line 18 of `docs/protocol/mokly-component-changes.md`, the
    section "Transparent Regions", and the Storybook guide. Effort: Medium.
  - **D.** Record each top-level function prop as a fixed text, and give no
    proof to such a use. Effort: Medium.
- **Left out:**
  - Fingerprint callbacks. It reverses the choice of 2026-11-19 that
    function props stay out of the digest.
  - Drop all consumer proof for stories. It also drops the proof of the uses
    whose inputs Mokly records completely.
  - Wrap each function prop to watch its calls. The component then receives
    other function values than the caller passed.
  - Document the limit only. Changes still lists the wrong component.
- **Wider fix:** C. Each caller input that Mokly does not record then shows
  on the screen that changed it.
- **Previous examples:** Track I decision 10, which the user answered with D
  on 2026-11-30, found a related case. There, missing caller evidence made
  changed output look unchanged.
- **Related:**
  - [story-content-container-copies.md](./story-content-container-copies.md)
    waits for this answer, only for its options D and E. They leave the
    elements of an uncopied container without a slot region. A code edit of
    a component inside then gives the receiver an `implementation` reason.
- **Recommendation:** C. B misses React context and code inside content
  without slots, and it removes the proof of every use with an `onClick`. If
  the user keeps line 18 of the Changes table, apply A, which needs no
  further decision.
- **Action:** ask the user, because C changes two protocol rules that no
  recorded user decision covers. They are the Changes row for function prop
  edits and the transparent region rule. A and C also have real trade-offs.
