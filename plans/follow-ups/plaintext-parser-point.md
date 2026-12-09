# Let the parser choose the plaintext point

- **Severity:** Low. **Effort:** Large. **Confidence:** High. **Harder later:** Yes.
- **Kind:** Fix after merge.
- **Added:** 2026-10-29, from PR #199 and the completed Rust rebuild plan: user item 98, engine review 2 finding 2, with user decisions 98 B, 147 B, and the one-tokenizer decision. Updated on 2026-12-02 with the rule for nested `noscript` end tags, and on 2026-12-04 with its wrapper.
- **Location:** `crates/mokly-html/src/normalization.rs:91`,
  `crates/mokly-html/src/serialize.rs:52`,
  `crates/mokly-html/src/text_mode.rs:1`,
  `crates/mokly-html/src/foreign_content.rs:1`,
  `crates/mokly-html/src/noscript_text.rs:1`,
  `crates/mokly-html/src/noscript_tags.rs:1`, and
  `docs/protocol/mokly-comparison-tree.md` (the plaintext and `noscript`
  paragraphs).
- **Reason:** On 2026-10-21 the user chose option B as work outside the merge
  of PR #199, and confirmed its serializer part on 2026-10-28.

- **Source:** Review.
- **Category:** Code structure.
- **Terms:**
  - **`plaintext` element:** an HTML element after which the HTML parser
    reads the rest of the document as raw text.
  - **Repair id:** the private `data-mokly-normalize` attribute that
    normalization puts on elements, so that it can find each element again
    after a parse.
  - **The rebuild:** the Rust rebuild of the Mokly core, the work of PR #199
    and of the Rust rebuild plan.
- **Background:** Normalization handles the plaintext point as follows.
  - `normalization::reparse` serializes a composed document and parses the
    bytes as a browser would. Then it restores Mokly's regions by repair id.
  - Text after a `plaintext` start tag must be written raw, and text before it
    escaped.
  - `serialize::document_with_options` predicts that point with its own
    text-mode rules in `text_mode.rs` and `foreign_content.rs`.
  - `reparse` checks the prediction: the parse must confirm the predicted
    `plaintext` element and each raw-text start by repair id.
  - Otherwise it serializes again with all text escaped and prediction off.
  - `serialize::html` also predicts the plaintext point. It writes the served
    bytes (`crates/mokly-graph/src/rendering.rs:70`), the frame probe page
    (`crates/mokly-static/src/frame_probe.rs:109`), and the bytes of the
    plaintext repair of the parse runner
    (`crates/mokly-html/src/pipeline/runner.rs:54`).
  - The same parser context of `text_mode.rs` serves two `noscript` rules.
    The raw-text guard of `noscript_text.rs` escapes `</noscript` in raw text
    inside an open HTML `noscript`. It reads the effective namespace and the
    count of open HTML `noscript` elements.
  - On 2026-12-02 Cal chose one serialization rule for nested `noscript` end
    tags, and no new build warning. `docs/protocol/mokly-comparison-tree.md`
    states it. Inside an HTML `noscript`, the served bytes hold no end tag of
    an inner element named `noscript`, so browsers with and without scripts
    end the outer element at the same point.
  - On 2026-12-04 Cal chose how the rule writes a nested `noscript` that no
    enclosing end tag closes first. An empty SVG or MathML `noscript` closes
    in its start tag. Any other such element keeps its name and attributes
    inside a wrapper whose end tag closes it, an HTML `applet`, an SVG `g`,
    or a MathML `mrow`. It advances its parser context
    through the wrapper, so the end tag of the wrapper joins the enclosing end
    tags. In both serialization passes of `reparse`, each generated wrapper
    carries a private mark. The parse check of `normalized_regions.rs` reads
    the mark and treats the wrapper as transparent, and the restored tree
    drops the mark.
  - That rule lives in `noscript_tags.rs` and in `following_closers` of
    `serialize.rs`. It reads the same namespace and `noscript` count, the
    count of open HTML `template` elements, and the end tags that enclose the
    inner element. `noscript_tags.rs` holds its own copy of the HTML end-tag
    rules (`html_end_rule` and `Closers::before`). Both serialization passes
    of `reparse` apply the rule, the predicted pass and the escaped retry, so
    it does not depend on the plaintext prediction.
- **Problem:** The serializer still predicts the plaintext point instead of
  reading it from the parser. Four review findings and fixes of the rebuild
  found cases where the prediction and the parser disagreed. One example is
  commit `b0842cad` of 2026-10-20, which fixed repaired foreign SVG end tags.
- **Impact if no action:** The prediction keeps a copy of parser rules.
  Each new case of divergence needs another prediction fix, and the escaped
  retry hides the case until a review finds it.
- **Root question:** How should serialization learn where the HTML parser
  enters plaintext mode?
- **Options:**
  - **A.** Keep the fail-safe check that retries with all text escaped when
    the parser disagrees. A fix round of the rebuild applied it.
    Effort: Small.
  - **B.** Serialize first with all text escaped. Find the first HTML
    `plaintext` element in that parse by its repair id. Write raw text only
    after it. B keeps or replaces, with the same results, the effective
    namespace and the open HTML `noscript` count that the raw-text guard
    uses. It keeps or replaces in the same way the enclosing end-tag context
    and the open HTML `template` count that the nested `noscript` rule uses
    in both serialization passes. It keeps the private mark of each generated
    wrapper in each pass that `reparse` parses, so that the parse check still
    treats the wrapper as transparent. Effort: Large.
- **Left out:** Only two approaches exist: predict the parser's choice and
  check it, or let the parser choose. A is the first, and B is the second.
- **Wider fix:** B. The parser alone decides the plaintext point, so no copy
  of the plaintext rules can drift. The `noscript` rules keep their own copy
  of the parser context and of the end-tag rules.
- **Previous examples:** The rebuild already moved the other text-mode
  choices to the parser. The source-identity redesign, which gives each
  element its source position, landed on the branch of PR #239. On
  2026-10-22 the work under option B moved to the post-merge set. On
  2026-10-26 the user chose one tokenizer run for the catalogue checks and
  the tree. PR #239 landed it too, so html5ever's tree builder now chooses
  every text mode. PR #239 merged on 2026-10-28 as the squash commit
  `02eec9371`.
- **Related:** `plans/follow-ups/element-map-parser-copies-take-authored-source.md` changes the same `normalization::reparse`, and option B here adds a parse that its copy mark must survive. `plans/follow-ups/shadow-template-moves-in-final-reparse.md` and `plans/follow-ups/link-control-anchor-splits-inside-paragraph.md`: the same file. Both concern a parser repair of the parses that `normalization.rs` runs, and B here changes the passes of `reparse`. No option of the three depends on another. `plans/follow-ups/private-comments-force-noscript-replacement.md`: the same passes. Its option D keeps regions typed until the private serializer writes them, and B here changes the private serialization passes of `reparse`, so do the two in one branch, or in order, so that the second adapts the passes that the first changes. `plans/follow-ups/ignore-region-drops-pre-line-feed.md`: the same file. It changes `Tag::write_start` in `noscript_tags.rs`, which the passes call, and no option of either item depends on the other. `plans/follow-ups/core-document-composition-cost.md`: the same function. That item measures the cost of each document, `normalization::reparse` included, and option B here adds a parse to `reparse`. A profile before and after B shows its cost. No option of either item depends on the other. `plans/follow-ups/renamed-tags-lose-their-source.md`: the same passes. Its options B and C change the source attribution of the final reparse, and B here changes the passes of `reparse`. No option of either item depends on the other. `plans/follow-ups/escaped-retry-test-misses-retry.md`: the same passes. That item fixes a test that never reaches the escaped retry of `reparse`, and its option C lets each retry test assert that the retry ran. B here replaces the predicted pass and its retry with an escaped first pass, so if B lands first, that test checks the escaped pass. No option of either item depends on the other. `plans/follow-ups/stale-end-tags-close-authored-ancestors.md`: the same parser copy. Its option B drops each end tag whose element the copy has already closed, and its option C lets the parser choose every end tag, as B here lets it choose the plaintext point. No option of either item depends on the other. `plans/follow-ups/fallback-tests-hand-write-each-wrapper-tree.md`: the same code. Its option F compares the published tree with a reference parse, so it checks the trees that the predicted parser stack gives. No option of either item depends on the other.
- **Recommendation:** B. The user chose it, and it removes the prediction of
  the plaintext point, one of the places where Mokly predicts a parser
  decision.
- **Action:** fix after merge, apply B, because the user chose B on
  2026-10-21 as non-blocking work and confirmed its serializer part on
  2026-10-28.

The full historical record is in the [Rust rebuild plan at the commit before deletion](https://github.com/mokly-ai/mokly/blob/f93afceaa1d94de3526c4825cc11708c951678ba/plans/rust-rebuild.md?plain=1#L5455).
