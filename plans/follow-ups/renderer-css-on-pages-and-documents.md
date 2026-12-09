# Renderer CSS on pages and Markdown documents

- **Severity:** Low. **Effort:** Small. **Confidence:** High. **Harder later:** No.
- **Kind:** Needs decision.
- **Added:** 2026-12-08, from the configuration parts branch `calummoore/mokly-config-parts-jx9q`, an open question to the user that the plan of that branch did not answer before its deletion.
- **Location:** `docs/protocol/mokly-renderer-stylesheets.md:57-62`, the decision that every screen, component, and story document of a part links the stylesheet of its own part's renderer. `crates/mokly-graph/src/stylesheet_links.rs`, which builds the stylesheet list of a document.
- **Reason:** The user chose on 2026-12-06 that the CSS that a part's renderer imports goes on every page of that part, and only the user can say whether "every page" also means `.page.html` pages and Markdown documents.

- **Terms:**
  - **Part:** one product of a catalogue in `mokly.config.json`, with its own base folder, renderer, stylesheet rules, and Storybook folder.
  - **Renderer stylesheet:** the bundled stylesheet of the CSS that a part's renderer module imports, such as fonts and design tokens.
  - **Page and document:** a `.page.html` page or a `definePage` page, and a Markdown document. Mokly embeds each as a complete document, and none renders through React.
- **Background:** On 2026-12-06 the user chose that a story document links the renderer stylesheet of its own part, also with several Vite setups, and that an HTML screen or component without React content links the copy of its own part's graph. The user's reason was that CSS added to a renderer is expected on every page of the part, and the guide `docs/guides/authoring/styles.md` tells authors to import shared CSS from the renderer. The protocol now states this rule for screens, components, story documents, and HTML screens and components (`docs/protocol/mokly-renderer-stylesheets.md:57-62`). Pages and Markdown documents link no renderer stylesheet today, and a part's stylesheet rules can add global CSS to them.
- **Problem:** The user's words "every page of the part" can also cover `.page.html` pages, `definePage` pages, and Markdown documents. The protocol keeps them without renderer CSS, and the user has not confirmed that reading.
- **Impact if no action:** The pages and documents of a part get no fonts or tokens from its renderer. An author adds them with a stylesheet rule of the part.
- **Root question:** Do `.page.html` pages, `definePage` pages, and Markdown documents link their part's renderer stylesheet?
- **Options:**
  - **A.** Keep today's rule. Pages and documents link no renderer stylesheet, and stylesheet rules add global CSS. Effort: Small.
  - **B.** Pages and documents also link their part's renderer stylesheet. Under the Vite adapter with several setups, a graph then compiles a renderer also for a part with only pages or documents, and that compile can fail the build. Effort: Medium.
  - **C.** B for `.page.html` and `definePage` pages only. Markdown documents keep the reading theme of the viewer. Effort: Medium.
- **Left out:** The renderer stylesheet of another part, because a page would then get the CSS of another product.
- **Wider fix:** None, because this is one rule for one kind of document.
- **Previous examples:** None found.
- **Recommendation:** A. Pages and Markdown documents have no React content to style, and a stylesheet rule already gives them global CSS without a compile that can fail.
- **Action:** ask the user, because the user asked for renderer CSS on "every page", and only the user can say what that phrase covers.
