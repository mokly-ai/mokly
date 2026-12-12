# Relative links can silently render as text

- **Severity:** Low. **Effort:** Medium. **Confidence:** High. **Harder later:** No.
- **Kind:** Needs decision.
- **Added:** 2026-12-10, from review round 2 of `calummoore/merge-mockups-into-single-mokly-clhp`, finding 20, option E.
- **Location:** `crates/mokly-graph/src/markdown_links.rs`, `Resolver::resolve`, and [Links And Resources](../../docs/protocol/mokly-documents.md#links-and-resources).
- **Reason:** A new warning would make strict builds fail for links that Mokly accepts today.

- **Source:** Review.
- **Category:** Docs or spec.
- **Terms:**
  - **Discovered document:** A Markdown file selected as an entry by a configured catalogue root.
  - **Strict build:** A `mokly build --strict` run, which fails on build warnings.
- **Background:** A relative link to a discovered document opens that document in the catalogue. Mokly renders the link text alone when an existing destination is neither a discovered document nor a public resource. The repository link check only needs the file and its anchor to exist in the checkout.
- **Problem:** The design library once linked to `../../README.md#serve-and-check`. The destination was outside the design root, `docs/design/specs`, so the generated view showed only the link text. The review removed that paragraph, and the verification steps remain in `docs/design/README.md`.
- **Impact if no action:** A link can pass the repository link check and still lose its destination in a strict catalogue build.
- **Root question:** How should Mokly tell authors that a relative link has no clickable destination in the catalogue?
- **Options:**
  - **A.** Keep the current text fallback and rely on authors to check the generated document. Existing source references stay quiet. Effort: Small.
  - **B.** Warn whenever a relative Markdown link renders as plain text. Report the source location and destination. An ordinary build still emits the text, and `--strict` fails on the warning. Authors can write plain text for intentional source references. Effort: Medium.
  - **C.** Add an opt-in report for links that render as plain text. Contributors must run a separate check to find them. Effort: Medium.
- **Left out:** Publishing the target source file would break the catalogue's source protection rule.
- **Wider fix:** B. It catches the missing destination during the build that resolves the link.
- **Previous examples:** In `c913778ea`, the Verification section of `docs/design/specs/library/README.md` contained the relative link above.
- **Recommendation:** B. Authors see the lost link before they publish a strict build.
- **Action:** decide after merge, because B adds a new strict build failure and changes the document link contract.
