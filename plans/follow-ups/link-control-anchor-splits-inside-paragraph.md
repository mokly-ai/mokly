# Link control anchor splits inside a paragraph

- **Severity:** Medium. **Likelihood:** Rare. **Effort:** Small. **Confidence:** Medium. **Harder later:** No.
- **Kind:** Outside the scope.
- **Added:** 2026-12-02, from branch `calummoore/element-inspection-core-maps-m3-m4-m9-pqv3`, found by the check of its review item 2.
- **Location:** `crates/mokly-html/src/controls.rs:123`, `crates/mokly-html/src/normalization.rs`, `docs/protocol/mokly-link-controls.md:141`.
- **Reason:** The rename of a control root to an anchor is older than the branch that found the problem, which did not change it.

- **Source:** Review.
- **Category:** Product bug.
- **Terms:**
  - **Link control:** a component element, or a raw `a`, `button`, `div`, or `span`, with a `to` attribute, which the core adapts into a link to another entry (`docs/protocol/mokly-link-controls.md:32-38`, `crates/mokly-html/src/controls.rs:157`). A raw `button` that holds a `div` inside a `p` splits in the same way.
  - **Parser copy:** an element that the HTML parser creates to continue a formatting element, such as `a` or `b`, after it closes a paragraph. The copy repeats the tag and the attributes of the original.
- **Background:**
  - `controls.rs:123` renames the root of an active link control, for example a `button` or a `div`, to `a` and sets its `href`. The contract says that an active control becomes one native HTML anchor (`docs/protocol/mokly-link-controls.md:141`).
  - The core then serializes the document and parses it again with scripting off (`crates/mokly-html/src/normalization.rs`), and the browser parses the same bytes.
- **Problem:** When the control root holds block content, such as a `div`, and sits inside a `p`, the anchor is a formatting element inside a paragraph that the block start tag closes. By the HTML parsing rules, the parser then makes an empty anchor and parser copies of it around the block content, and the core gives no warning. This was traced in the parsing rules and in html5ever's tree builder, not run.
- **Impact if no action:** The page gets several anchors, or an empty one, where the contract promises one. Readers and element maps see the parser's tree, and parser copies also inherit the anchor's source location in element maps.
- **Root question:** How does an active link control stay one native anchor when its content and its place in the page let the parser split an anchor?
- **Options:**
  - **A.** Warn when the final parse splits an adapted anchor, as `html-foster-parented` warns for a moved component. A new warning fails `build --strict`, so it needs the user's consent. Effort: Small.
  - **B.** Keep the control root's tag when an anchor would contain block content inside a paragraph, and set the link through `data-nav-href` as for an inactive control. This changes the contract's rule of one native anchor for those cases. Effort: Medium.
  - **C.** Check the final tree after normalization and report an error for a split anchor. A new rejection needs the user's consent. Effort: Small.
- **Left out:** Moving the control out of the paragraph, because it changes the author's layout.
- **Wider fix:** A. The same check covers every adapted element that the parser can split.
- **Previous examples:** The `html-foster-parented` warning reports a component that the parser moves out of a table (`crates/mokly-html/src/normalization.rs:141`). A link control inside an `a` already fails the build, because "The parser splits nested links" (`docs/protocol/mokly-link-controls.md:64`, `crates/mokly-html/src/controls.rs:184-230`); that existing rule is a precedent for option C.
- **Recommendation:** A. It tells the author about markup that cannot stay one anchor, with no change to valid pages.
- **Related:** `plans/follow-ups/element-map-parser-copies-take-authored-source.md`: the same cause, parser copies of an anchor, which there take the anchor's map source. `plans/follow-ups/nested-noscript-changes-element-numbers.md`: its option E proposes the same kind of new parser-repair warning, which also needs the user's consent. `plans/follow-ups/shadow-template-moves-in-final-reparse.md`: the same kind of problem, a repair of the final reparse that the core does not report, there a declarative shadow template that the adoption agency moves off its host. Its option B proposes the same kind of new parser-repair warning as A here, which also needs the user's consent, so answer the warnings of the two items together.
- **Action:** ask the user, because each option adds a warning or a rejection, or changes the contract's anchor rule.
