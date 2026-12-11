# Installed docs link to unshipped pages

- **Severity:** Low. **Effort:** Medium. **Confidence:** High. **Harder later:** No.
- **Kind:** Fix after merge.
- **Added:** 2026-12-01, from the branch `calummoore/build-logs-progress-m2em`, item 110 of review round 2: the blocked wider fix of finding 60. Widened on 2026-12-09 from the branch `calummoore/agents-panel-m33-mokly-mcp-server-kiaa`, review round 1 of Milestone 33: the check of review finding 2245 found two more links into `docs/protocol/cloud/`.
- **Location:** `packages/mokly/scripts/build.mjs:43` and `packages/mokly/package.json:32` (the docs that the npm package ships), `scripts/release/packed_docs.mjs:67` (the check that skips `docs/protocol/cloud`), `docs/protocol/npm-release.md:54-55` (packed docs equal their sources), `docs/protocol/mokly-guides.md:154` (authors keep protocol links relative), and the links into `docs/protocol/cloud/` at `docs/protocol/ci-verification.md:128`, `docs/protocol/ci-workflow-cloud.md:29` and `:47`, `docs/protocol/developer-test-commands.md:187`, `docs/protocol/mokly-imported-styles.md:83`, `docs/protocol/mokly-vite-adapter-storybook.md:120`, and `docs/protocol/npm-release-management.md:26`.
- **Reason:** On 2026-12-02 the user chose F, which changes the package build and the packed-docs check outside the branch that found the item, after that branch had used its fix rounds.
- **Category:** Docs or spec.

- **Terms:**
  - **Installed docs:** the copy of `docs/guides` and of `docs/protocol`, without `docs/protocol/cloud/`, that the npm package `@mokly/mokly` ships (`packages/mokly/package.json:30` to `:32`), which a reader opens under `node_modules`.
- **Background:**
  - The package ships the protocol pages without `docs/protocol/cloud/`, as `docs/protocol/mokly-package.md:18` requires.
  - Authors keep links between protocol pages relative, as `docs/protocol/mokly-guides.md:154` says. The Markdown link test checks each relative link against the repository.
  - The site already rewrites the links of its rendered reference pages to versioned repository URLs (`apps/site/src/docs/reference.ts:40`). The package does not.
  - Packing compares each shipped protocol file with its source byte for byte (`docs/protocol/npm-release.md:54-55`).
  - On 2026-12-02 the user chose option F: the package build rewrites each link to an unshipped file. F changes the packed-bytes rule of `docs/protocol/npm-release.md:54-55`, and the branch that applies F updates that page and the packed-docs check.
  - The branch that found this item added one such link, from `docs/protocol/mokly-terminal-progress.md` to `docs/protocol/cloud/viewer-builds.md`, and then replaced it with a link from `docs/protocol/cloud/viewer-builds.md:162` to the progress page.
  - The cloud site reads the guides and the protocol pages from the package's built copy (`docs/protocol/mokly-guides.md:186`, `apps/site/src/content.config.ts:34` and `:47`), so F also changes the input of the site. F's address equals the site's `GITHUB_BLOB` (`apps/site/src/docs/reference.ts:20`), and each published page keeps relative links to shipped pages, so the site test at `apps/site/tests/docs_reference.test.ts:141` still passes.
  - `packages/mokly` must not import from `apps/site`, so F needs its own rewrite code beside the docs copy of `packages/mokly/scripts/build.mjs:37` to `:48`. `prepack` runs that build (`packages/mokly/scripts/prepack.mjs:6` to `:23`), so the rewrite reaches the packed tarball. The packed-docs check runs from `scripts/release/package_set.mjs:65`, and `tests/release_packed_docs.test.ts` tests it.
  - The guides also hold 47 links to site routes in 23 pages, such as `/docs/authoring/styles/`, as `docs/protocol/mokly-guides.md:118` to `:126` require. They stay dead under `node_modules`, and F leaves them as they are.
- **Problem:** On 2026-12-09, a search of the shipped protocol pages at commit `895a1e5e0` found seven links into `docs/protocol/cloud/` in six pages:
  - `ci-verification.md:128`, `ci-workflow-cloud.md:29` and `developer-test-commands.md:187`, each to `cloud/repository-verification.md#app-shards`.
  - `ci-workflow-cloud.md:47`, to `cloud/repository-verification.md#infrastructure-shards`.
  - `mokly-imported-styles.md:83`, to `cloud/publication-upload-validation.md#hosting-policy`.
  - `mokly-vite-adapter-storybook.md:120`, to `cloud/catalogue-delivery.md#headers-and-cache`.
  - `npm-release-management.md:26`, to `cloud/desktop-distribution.md#release-pull-requests`.

  On 2026-12-01 a count also found 92 relative links in 56 shipped pages that point to files that the package does not ship, such as plans and follow-up items. A reader of the installed docs meets each one as a dead link.

- **Impact if no action:** Readers of the installed docs, people and agents, meet dead links and must open the repository for those pages.
- **Root question:** How should the installed docs refer to pages that the package does not ship?
- **Options:**
  - **A.** No change. Readers open the repository for those pages. Effort: Small.
  - **F.** When the package build copies the docs, rewrite each relative link to a file that the package does not ship to `https://github.com/mokly-ai/mokly/blob/v{version}/{path}`, as the site does for its pages. Authors keep checked relative links. It changes the packed-bytes rule and the packed-docs check. Effort: Medium.
  - **G.** A rule in the Markdown link test that rejects a link from a shipped page into `docs/protocol/cloud/`. It adds a gate, and the seven older links must change. It does not cover links to plans. Effort: Medium.
- **Left out:**
  - Shipping the cloud pages, because `docs/protocol/mokly-package.md:18` requires the package to leave them out.
  - Options B to E of the review finding that raised this item, because they fixed only its one link, and that branch applied one of them.
- **Wider fix:** F. Every relative link of the installed docs then works, whoever adds it.
- **Previous examples:** The seven links above, and the link of the progress page that the branch that found this item replaced.
- **Related:**
  - `plans/follow-ups/guides-contract-says-all-protocol-pages-ship.md`: the same package boundary. That item corrects the contract that describes it. Do the two items in one branch.
  - `plans/follow-ups/dev-preparation-partial-build.md`: it changes the docs-copy filter at `packages/mokly/scripts/build.mjs:44`, next to the rewrite of F.
  - `plans/follow-ups/site-docs-states-wrong-reference-title-rule.md`: it changes `apps/site/src/docs/reference.ts` and the same section of `docs/protocol/mokly-guides.md` that the site's link rewrite follows.
  - `plans/follow-ups/guides-cannot-link-protocol-rules.md`: the same link map. Its option D lets a guide link a protocol page that the package ships by its relative path, and the site maps that link as `apps/site/src/docs/reference.ts:40` does. F here rewrites only links to files that the package does not ship, so it leaves those guide links relative, and they open the shipped page under `node_modules`. Neither item waits for the other.
  - `plans/follow-ups/status-lines-link-primary-branch-urls.md`: its option B makes a shipped page link a plan by a relative path, which option F here rewrites to a release link.
- **Recommendation:** F, the user's choice of 2026-12-02. Every relative link of the installed docs then works, as the site's reference pages already do, and authors keep relative links that the link test checks.
- **Action:** fix after merge, apply F, because the user chose F on 2026-12-02, and F changes the package build and the packed-docs check outside the branch that found the item.
