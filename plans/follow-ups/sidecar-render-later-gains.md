# Style Scope elements remain without style adapters

- **Severity:** Low. **Effort:** Medium. **Confidence:** High. **Harder later:** No.
- **Kind:** Needs decision.
- **Added:** 2026-12-02, from options C and D of decision 1 of the plan of branch `calummoore/conductive-cheaper-sidecar-renders-63nf`. Rewritten on 2026-12-02 by branch `calummoore/conductive-sidecar-render-later-gains-2xfa`, which applied the other parts of this item.
- **Location:** `packages/mokly/src/sidecar/styles.ts:134-135`, where
  `collectStyles` adds the `Scope` element.
  `packages/mokly/src/authoring/usage.ts:95` and
  `packages/mokly/src/authoring/supplied-slots.ts:98` call this wrapper for
  instance and slot output.
- **Reason:** Without the element, a server-action form inside a Mokly component of some catalogue can get another `$ACTION_KEY`, and a speed change keeps every output byte unless Cal decides otherwise.

- **Source:** Design.
- **Category:** Performance.
- **Terms:**
  - **Sidecar:** the Node process under `packages/mokly/src/sidecar` that bundles, evaluates, and renders the JavaScript entries.
  - **Style `Scope` element:** the function component that `collectStyles` puts around each component instance and slot. It gives styled-components and Emotion a view that attributes rules to their owner, and without them it returns its children.
  - **Key path:** the list of the element types and keys from the root to an element, which React's server renderer keeps for each element.
  - **Paired replay:** a run of the recorded render requests of one Conductive sidecar against two dists in one process, in alternating order, which compares their response frames and their times.
- **Background:**
  - Conductive and other catalogues without styled-components or Emotion get one `Scope` element for each instance and slot. It writes no markup.
  - Measured on 2026-12-02 on Conductive PR #709 (`fa86dd8b1`) with `main` at `3205652bf`: a paired replay of 2,000 render requests of one sidecar, with and without the element, gave −2.0% on the sum of the render times and −1.2% on the median per render, with equal response frames. Two identical dists differ by up to 2.4% on the sum and at most 0.6% on the median.
  - React 19.2.3 and 19.3.1 add each element to the key path. The server renderer hashes the key path into the `$ACTION_KEY` hidden input of a form whose action comes from `useActionState` or `useFormState` with a server action and no permalink. Nothing else in their server output reads it. React 19.0 and 19.1, which the peer range `>=19.0.0` allows, were not checked.
  - So without the element, such a form inside a Mokly component or slot gets another `$ACTION_KEY` value. The key path already holds the names of Mokly's other wrappers.
  - Without the element, a slot must give its content to the owner provider as a prop. A child argument of `createElement` marks the consumer's element as a validated child, which can hide a later key warning.
  - The request decoder of the earlier option B was measured on the same date: it saves about 30 ms on the 16 MB frame that starts each sidecar, and nothing measurable on a render request: −0.7% on the sum and +0.3% on the median. On 2026-12-02 Cal decided to leave it out, together with the other parts that showed no gain.
- **Problem:** Each instance and slot of a catalogue without style capture still gets an element that changes nothing in the output except the key path, which a rare form reads.
- **Impact if no action:** About 1% to 2% of each sidecar render of such a catalogue stays on the element.
- **Root question:** How can a render without style capture skip the `Scope` element and still give every catalogue the bytes of `main`?
- **Options:**
  - **A.** Change nothing. Effort: Small.
  - **B.** Skip the element whenever no styled-components or Emotion capture runs. A server-action form inside a Mokly component can then get another `$ACTION_KEY`, so this needs Cal's acceptance of that byte change. Effort: Medium.
  - **C.** Skip the element, and render again with it when the HTML holds `$ACTION_KEY`. The second render gives the bytes of `main`. A catalogue text that holds `$ACTION_KEY` costs only a second render. It needs a proof for each supported React version that the key path reaches the output only through that input, and a later React release can add another use. Effort: Medium.
  - **D.** Skip the element only when the bundle text of the generation names neither `useActionState` nor `useFormState`. It is not reliable: `react` stays outside the bundle, and a computed property access or a package that the bundle leaves external reaches the hooks without the names. Effort: Medium.
- **Left out:** Another element type in place of `Scope`: the key path holds the type's name, so only an element named `Scope` keeps it, and a function component is already the cheapest such element.
- **Wider fix:** None. This is a cost, not a defect class.
- **Previous examples:** #665 kept the broken bytes of `main` for a deferred link on an extracted `<style>` element, because a speed change keeps every output byte.
- **Related:** `plans/follow-ups/sidecar-render-memos.md` and `plans/follow-ups/render-checks-in-core.md` hold the other later gains of the same sidecar work. A React production build waits for the same kind of decision of Cal.
- **Recommendation:** C. It keeps the bytes of `main` for every catalogue while its proof holds, and it costs a second render only for a rare form. A best protects the bytes against a later React release.
- **Action:** ask the user, because Cal decided on 2026-12-02 that a speed change that can change the bytes of any catalogue needs his decision.
