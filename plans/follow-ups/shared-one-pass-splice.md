# The PostCSS module rewrite splices quadratically

- **Severity:** Low. **Effort:** Small. **Confidence:** High. **Harder later:** No.
- **Kind:** Fix after merge.
- **Added:** 2026-12-02, from option G of decision 1 of the plan of branch
  `calummoore/conductive-cheaper-sidecar-renders-63nf`, the wider fix of its
  one-pass splice.
- **Location:** `packages/mokly/src/sidecar/postcss-context.ts:107` to line
  111, the loop that applies the rewrites of a PostCSS module source.
  `packages/mokly/src/sidecar/splice.ts`, the one-pass `splice` helper.
- **Reason:** The rewrite is not on the render path and gave no measured
  gain, so the branch that added the one-pass splice did not change it.

- **Source:** Design.
- **Category:** Performance.
- **Terms:**
  - **Splice:** a step that replaces source ranges of a text with new
    texts.
  - **`splice` helper:** `splice` in `packages/mokly/src/sidecar/splice.ts`.
    It sorts the replacements by start and joins the unchanged pieces and
    the new texts in one pass. For overlapping ranges, or ranges with one
    start, it applies each replacement to the whole string from the last
    start, so it gives the same bytes as such a loop.
- **Background:**
  - Before the one-pass splice, `finishMarkup` in
    `packages/mokly/src/sidecar/markup.ts` applied each replacement to the
    whole HTML, from the last start to the first. Each step copied the
    whole string. On the Conductive catalogue this loop took 46% of the
    render CPU of the sidecars.
  - `postcss-context.ts` rewrites the `require` references and the dynamic
    `import(` calls of a PostCSS module source. It collects the ranges in a
    map keyed by start and applies them with the same last-to-first loop.
- **Problem:** The rewrite copies the whole source once for each
  replacement, so its cost grows with the source length times the number of
  rewrites.
- **Impact if no action:** A PostCSS module with many `require` references
  or dynamic imports pays a quadratic rewrite each time the sidecar prepares
  it. No measured catalogue is slow because of it today.
- **Root question:** How does the sidecar apply source replacements so that
  the cost stays linear in the length of the text?
- **Options:**
  - **A.** Apply the rewrites with the `splice` helper. Its fallback keeps
    the bytes of the current loop also for overlapping ranges, so the output
    stays the same. Effort: Small.
  - **B.** Keep the current loop. Effort: Small.
- **Left out:** A lint that finds string concatenation in a loop: no
  pattern separates the quadratic case from the harmless ones, and a new
  lint needs the user's approval.
- **Wider fix:** A. One helper then serves each splice of the sidecar.
- **Previous examples:** The splice of `finishMarkup` before branch
  `calummoore/conductive-cheaper-sidecar-renders-63nf`.
  `apps/site/src/docs/sample-lines.ts:51` and
  `apps/site/src/docs/sample-render.ts:76` have the same loop in the sample
  tooling of the cloud site, on small inputs.
- **Recommendation:** A. It removes the last quadratic splice of the
  sidecar with the same bytes and little code.
- **Action:** fix after merge, apply A, because it reaches a file that the
  branch did not change and gives no measured gain to that branch.
