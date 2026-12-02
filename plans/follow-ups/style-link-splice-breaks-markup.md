# A link on a style element breaks the markup

- **Severity:** Low. **Likelihood:** Rare. **Effort:** Small. **Confidence:** High. **Harder later:** No.
- **Kind:** Needs decision.
- **Added:** 2026-12-02, from option F of decision 1 of the plan of branch
  `calummoore/conductive-cheaper-sidecar-renders-63nf`. That branch found the
  defect while it proved that its one-pass splice keeps the bytes of `main`.
- **Location:**
  - `packages/mokly/src/sidecar/markup.ts`, `finishMarkup`: the visit adds
    a replacement for a rewritten `href` or `data-nav-href` attribute and a
    replacement for a whole extracted `<style>` element.
  - `packages/mokly/src/sidecar/splice.ts`, `splice`: the sequential
    fallback for overlapping ranges, which keeps the broken bytes.
  - `tests/sidecar_splice.test.ts`, the test of `finishMarkup` that pins
    the current bytes of this case. A fix changes its expected value.
- **Reason:** A fix changes the rendered bytes of this case, and the branch
  that found it had to keep the bytes of `main`.

- **Source:** Implementation.
- **Category:** Product bug.
- **Terms:**
  - **Splice:** the last step of `finishMarkup`. It applies each replacement
    to the rendered HTML: an authenticated boundary `<template>` becomes its
    marker comment, an extracted `<style>` element becomes empty, and a link
    attribute gets its logical destination.
  - **Deferred link:** a `mock:mokly-reference-…` token that `mockLink` or
    `MockLink` returns outside a render. `logicalLink` in
    `packages/mokly/src/sidecar/render-session.ts` turns it into the path of
    its definition during a render.
- **Background:**
  - `finishMarkup` visits the parsed fragment of a screen, component, or
    story render. For each `href` or `data-nav-href` attribute whose value
    `logicalLink` changes, it adds a replacement of the attribute's source
    range. For each `<style>` element, it adds a replacement of the whole
    element with an empty text, and it does not visit the element's
    children.
  - A `<style>` element with such an attribute gets both replacements. The
    attribute range lies inside the element range.
  - The splice of `main` applies the replacements from the last start to
    the first, on source offsets. After the attribute replacement changes
    the length of the HTML, the end offset of the element no longer points
    to the end of the element. The one-pass splice keeps these bytes.
  - Example: a session whose `logicalLink` maps `mock:mokly-reference-x` to
    `mock:screens/a-much-longer-target-path`. The fragment
    `<div><style href="mock:mokly-reference-x">a{color:red}</style><p>after</p></div>`
    gives `<div>lor:red}</style><p>after</p></div>`. The style text
    `a{color:red}` still reaches the styles of the result.
- **Problem:** A deferred link on a `<style>` element gives broken HTML: a
  part of the style text and a stray end tag stay in the fragment, and no
  error names the cause.
- **Impact if no action:** A catalogue that puts a definition link on a
  `<style>` element gets a broken document. No known catalogue does this.
- **Root question:** What does a render give for a link attribute on an
  element that the sidecar removes from the fragment?
- **Options:**
  - **A.** Add no link replacement for an element that the splice removes
    whole. The fragment then loses the `<style>` element, as it does without
    the attribute. Effort: Small.
  - **B.** Reject the render with a `render-failed` error that names the
    `<style>` element. This adds a new rejection, which needs the user's
    approval. Effort: Small.
  - **C.** Keep the current output. Effort: Small.
- **Left out:** A link rewrite inside the removed element: the element
  leaves the fragment, so its attributes never reach the output.
- **Wider fix:** A, because a removed element then never takes part in an
  overlap, whatever attributes it carries.
- **Previous examples:** None found.
- **Recommendation:** A. The render then gives the output that it gives
  without the attribute, and no new rejection is needed.
- **Action:** ask the user, because the fix changes the rendered bytes of
  this case, and no requirement settles them.
