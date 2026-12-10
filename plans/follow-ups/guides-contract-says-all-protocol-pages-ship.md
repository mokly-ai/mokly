# Guides contract says all protocol pages ship

- **Severity:** Low. **Effort:** Small. **Confidence:** High. **Harder later:** No.
- **Kind:** Outside the scope.
- **Added:** 2026-12-01, from the branch `calummoore/build-logs-progress-m2em`: a problem that the check of finding 60 of review round 2 found outside the branch. Updated on 2026-12-02 on the branch `calummoore/element-inspection-answered-follow-ups-b9o4`: **Related** names the item of the reference title rule.
- **Location:** `docs/protocol/mokly-guides.md:130` and `:181` to `:184`, and `docs/protocol/mokly-package.md:18`.
- **Reason:** The two sentences are older than the branch that found them, which does not change the guides contract.
- **Category:** Docs or spec.

- **Terms:**
  - **Guides contract:** `docs/protocol/mokly-guides.md`, which owns the docs that the npm package ships and the site publishes.
- **Background:**
  - `docs/protocol/mokly-guides.md:130` says: "The package ships all protocol sources".
  - `docs/protocol/mokly-guides.md:181` to `:184` say that a packed `@mokly/mokly` package contains "all protocol documents".
  - `docs/protocol/mokly-package.md:18` says that the package holds the Mokly protocol documents and that cloud protocols are excluded. `scripts/release/packed_docs.mjs` skips `docs/protocol/cloud` when it checks the packed docs.
- **Problem:** The guides contract and the package contract disagree about the cloud protocol pages.
- **Impact if no action:** A reader of the guides contract expects the cloud pages in the package, and an author can link to them from a shipped page.
- **Root question:** Which protocol pages does the guides contract say the package ships?
- **Options:**
  - **A.** Say in both places of `mokly-guides.md` that the package ships the protocol documents outside `docs/protocol/cloud/`, and link the package contract. Effort: Small.
- **Left out:** Shipping the cloud pages, because the package contract excludes them. Only one approach is real, because the package contract settles the content of the package.
- **Wider fix:** None. The `documentation` skill already requires one owner for each fact.
- **Previous examples:** None found.
- **Related:**
  - `plans/follow-ups/installed-docs-link-unshipped-pages.md`: the same package boundary, and the links that cross it. On 2026-12-02 the user chose its option F, which rewrites those links in the package build that `npm run build` and `prepack` both run. Do the two items in one branch.
  - `plans/follow-ups/site-docs-states-wrong-reference-title-rule.md`: the same section. Its option C changes the title rule of "Published Protocol Documents" in `docs/protocol/mokly-guides.md`, at lines 143 to 144, and option A here changes line 130 of that section.
  - `plans/follow-ups/guides-cannot-link-protocol-rules.md`: a weak link, the same package boundary. Its option D lets a guide link only a protocol page outside `docs/protocol/cloud/`, the boundary that A here states. Its options B, E and F change the table of the same section "Published Protocol Documents". Neither item waits for the other.
  - `plans/follow-ups/follow-up-text-errors-2026-12-08.md`: a weak link, the same package boundary. Its entry on `apps/site/README.md:41` corrects a sentence that names `docs/protocol/cloud/` as a source of the package, and A here corrects the sentences that say that the package ships all protocol pages. Both correct text against the rule at `docs/protocol/mokly-package.md:18` that the package does not ship `docs/protocol/cloud/`. Neither item waits for the other.
- **Recommendation:** A. It makes the guides contract agree with the package contract.
- **Action:** fix after merge, apply A, because the sentences are older than the branch that found them.
