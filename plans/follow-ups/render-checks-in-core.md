# Sidecar and core both parse each fragment

- **Severity:** Low. **Effort:** Large. **Confidence:** Medium. **Harder later:** No.
- **Kind:** Needs decision.
- **Added:** 2026-12-02, from option I of decision 1 of the plan of branch
  `calummoore/conductive-cheaper-sidecar-renders-63nf`. On 2026-12-02 Cal
  chose option B for that branch and kept option I outside its task.
- **Location:**
  - `packages/mokly/src/sidecar/markup.ts`, `finishMarkup`, which parses the
    rendered HTML with parse5, checks the boundary tokens, extracts the
    `<style>` elements, and rewrites the links.
  - `packages/mokly/src/sidecar/markup-records.ts`, `markerRecords`, which
    builds the marker records.
  - `crates/mokly-html/src/pipeline/runner.rs`, the core's parse of each
    fragment, and `crates/mokly-html/src/fragment_validation.rs`, which
    checks the marker records again.
  - `docs/protocol/mokly-sidecar-render-records.md`, the Results section,
    which an option that moves the checks changes.
- **Reason:** The change moves work across the sidecar boundary and changes
  the render-records contract, so it needs the user's decision.

- **Source:** Design.
- **Category:** Performance.
- **Terms:**
  - **Sidecar:** the Node process under `packages/mokly/src/sidecar` that
    bundles, evaluates, and renders the JavaScript entries.
  - **Boundary token:** 24 random bytes in hex on a private `<template>`
    element that the authoring API puts around each instance, slot, link,
    ignore region, and component output.
  - **Fragment:** the HTML that one sidecar render returns, with the marker
    comments that replace the authenticated boundary templates.
- **Background:**
  - After React renders a view, the sidecar parses the whole HTML with
    parse5 and source offsets. It rejects consumer markup that forges a
    marker, replaces each authenticated template with its marker comment,
    removes each `<style>` element into the styles of the result, and
    rewrites deferred links.
  - The core then parses the fragment again with its own spec-compliant
    parser and checks the marker records against the parsed comments.
  - Measured on 2026-12-02 on Conductive PR #709 after the change of the
    branch above: a replay of 500 recorded screen renders took 10.4 s of
    busy CPU. The parse5 tree of the whole fragment took 1.1 s, the walk of
    that tree 0.4 s, and the parse of each marker comment 0.2 s. So the
    sidecar's checks after the render take about 17% of its busy CPU.
- **Problem:** Each fragment gets two full HTML parses, one in each process,
  and the sidecar's parse is now its largest cost after React.
- **Impact if no action:** About a sixth of the busy CPU of each sidecar
  stays on a parse that the core repeats.
- **Root question:** Where do the checks after the React render run, so that
  each fragment gets one HTML parse?
- **Options:**
  - **A.** Move the checks into the core's parse. The sidecar returns the
    React HTML and the token of each marker. The core checks the templates,
    removes the `<style>` elements, rewrites the links, and computes the
    physical parents of the markers. The Emotion and styled-components
    attribution of inline styles must cross the boundary, and the core tree
    must equal today's tree for every input. Effort: Large.
  - **B.** Keep the checks in the sidecar. Effort: Small.
- **Left out:** A tokenizer in place of the parse5 tree in the sidecar:
  authentication needs the HTML5 tree, and a tokenizer cannot prove the same
  tree for consumer HTML. A faster parse5 parse: no option of the parser
  skips the tree.
- **Wider fix:** None. This is a cost, not a defect class.
- **Previous examples:** None found.
- **Related:** `plans/follow-ups/sidecar-render-later-gains.md` holds the
  style `Scope` element, the smaller later gain of the same plan that waits
  for a decision.
- **Recommendation:** A, when the build still misses its goal after the
  merged work. It removes the largest cost after React that Mokly controls
  in the sidecar, and the core already parses each fragment.
- **Action:** ask the user, because option A changes the render-records
  contract, and only the user changes a contract.
