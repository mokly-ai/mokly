# No mockup draws the Share screen list failing

- **Severity:** Low (estimate). **Effort:** Large (estimate). **Confidence:** High. **Harder later:** No.
- **Kind:** Fix after merge.
- **Added:** 2026-10-30, from Milestone 12J of the deleted `plans/mokly-cloud-follow-ups.md`, on the branch `calummoore/plans-skill-update`. Updated on 2026-12-02 on the branch `calummoore/element-inspection-answered-follow-ups-b9o4`: **Previous examples** links the deleted switcher item at its last version and names the drawing that closed it.
- **Location:** the states and the four variants of `docs/mockups/src/entries/product/viewer/share.mockup.tsx:32-90`, `ScreenChoice` at `docs/mockups/src/screens/product/viewer/share-screen.tsx:60-109` and `SharePage` at `:111-201`, `ScreenChoice` at `packages/app/src/viewer/panels/share.tsx:31-93`, whose failure "Screens couldn’t load" is at line 57, `screensUnavailable` at `:102-107`, the link and the screen choice of `SharePanel` at `:218-238`, and `docs/mockups/src/_tests_/app-parity-allowances.ts:90-94`.
- **Reason:** The drawing is a new mockup page in both viewports and both color schemes, outside the scope of the parity work that found the gap.
- **Checked:** 2026-10-31, at commit `f568853e` of the former Mokly Cloud repository: the app showed the screen list failure beside the link, no drawing covered it, and the allowance was there. Checked again on 2026-12-01 in this repository, with the same result.
- **Category:** Mockup.

- **Terms:**
  - **Parity suite:** The mockup tests in `docs/mockups/src/_tests_/app-parity.test.ts`, which compare the drawn labels and state titles with the app's.
  - **Allowance:** One entry in `docs/mockups/src/_tests_/app-parity-allowances.ts` that lets one known difference pass until a follow-up item removes it.
  - **Share panel:** The viewer panel that makes a link to the publication or to one of its screens.
  - **Screen group:** The section of the Share panel, labelled Screen, that lists the screens that a link can point at.
- **Background:**
  - The Share panel reads the list of screens with its own read, beside the read of the link. So the screen list can fail on its own. Then the panel shows "Screens couldn’t load" and one Try again in place of the screen choice, and the link above it stays. `ScreenChoice` in `packages/app/src/viewer/panels/share.tsx:31-93` writes that failure, at lines 57-58, and `:218-238` renders the link and the screen choice apart.
  - `docs/protocol/cloud/viewer-chrome.md:111-114` requires that a failed screen list leaves the link, and `:121` says that Share then offers the publication-level link.
  - The mockup `product/viewer/share` has the variants `empty`, `loading`, `error` and `catalogue`, in `share.mockup.tsx:32-90`. `docs/protocol/cloud/mockups.md:156-158` allows at most four variants for a screen, so the entry is full. `docs/protocol/cloud/mockups.md:158-159` says that a further situation is a sibling screen with its own variants in the same folder.
  - An earlier parity check of the cloud mockups found the gap. The parity suite keeps an allowance for it in `allowedStates`, at `app-parity-allowances.ts:90-94`.
  - On 2026-11-30 the user chose that the screen list answers `operation-unavailable` for a publication whose stored index has an older catalogue index version, and that the Share panel then hides the Screen group, as for a publication without a comparison, and offers no Try again. `docs/protocol/cloud/viewer-chrome.md:124-130` states the display rule, and `docs/protocol/cloud/viewer-read-model.md:197-201` states the API answer. The Share panel follows the rule: `screensUnavailable` at `packages/app/src/viewer/panels/share.tsx:102-107` tells that answer apart, and line 230 then leaves out the Screen group. Every other failure of the list keeps the failure state of this item.
- **Problem:** No mockup page draws the screen list failing while the link stays. The product announces the state, and no reviewer sees it.
- **Impact if no action:** Nobody reviews the design of that state. The parity suite keeps one allowance for it in `allowedStates`.
- **Root question:** How does the catalogue show the Share panel when only its screen list fails to load?
- **Options:**
  - **A.** Make the whole panel fail when the screen list fails. It removes a recovery that the product has today, against the requirement of `docs/protocol/cloud/viewer-chrome.md:111-114`. Effort: Small.
  - **B.** Draw the screen list failure, then remove the allowance. Effort: Large.
    - Draw the link in place and "Screens couldn’t load" with one Try again in place of the screen choice.
    - Add the state as a sibling screen in a Share folder, in both viewports and both color schemes, as `docs/protocol/cloud/mockups.md:158-159` says. A fifth variant of `product/viewer/share` breaks the four-variant limit.
    - No Share folder exists yet: `share.mockup.tsx` sits in `docs/mockups/src/entries/product/viewer/`. Move it to `share/index.mockup.tsx`, which keeps the entry path `product/viewer/share` under the index rule of `docs/protocol/mokly-entry-modules.md:84-88`. Then add the sibling beside it, as `pull-request/index.mockup.tsx` has `closed.mockup.tsx`, `fork.mockup.tsx` and `plan.mockup.tsx`.
    - Keep the link visible, as `docs/protocol/cloud/viewer-chrome.md:111-114` and `:121` require.
    - Remove the `allowedStates` entry for `viewer/panels/share.tsx`, title "Screens couldn’t load", from `docs/mockups/src/_tests_/app-parity-allowances.ts:90-94`.
    - The suite fails with "the catalogue caught up; drop the allowlist line", at `docs/mockups/src/_tests_/app-parity.test.ts:191-201`, until the entry goes.
- **Left out:**
  - Keep the allowance without a drawing. The suite rule keeps an allowance only while an item removes it.
  - Restructure the Share entry so that the state fits as a variant. `docs/protocol/cloud/mockups.md:158-159` already gives a further situation its own sibling screen.
- **Wider fix:** None. The parity suite already finds this class.
- **Previous examples:** Other product states that the parity suite allows without a drawing, each with its own item: `plans/follow-ups/viewer-projects-without-workspaces-lacks-mockup.md`, `plans/follow-ups/viewer-unresolved-project-lacks-mockup.md` and `plans/follow-ups/switcher-truncated-list-lacks-mockup.md`. Another state had the item [`plans/follow-ups/switcher-failed-attempt-over-ready-lacks-mockup.md`](https://github.com/mokly-ai/mokly-cloud/blob/2e8658108a32704b258c2d33526678c7e6630fd4/plans/follow-ups/switcher-failed-attempt-over-ready-lacks-mockup.md): a switcher row whose newest attempt failed over an earlier ready publication. No item holds that state any more: since 2026-11-04 `product/viewer/switcher` draws it, as the row `alex/onboarding-copy` in `docs/mockups/src/fixtures/publications.ts`, and as `docs/protocol/cloud/product-mockups-viewer-builds.md:154-156` says.
- **Related:**
  - `plans/follow-ups/share-empty-state-shows-only-while-loading.md` changes the same panel. Draw this state after its fix, or with it. Commit [`54eadb3c`](https://github.com/mokly-ai/mokly-cloud/commit/54eadb3cb693b8e57124322f6148efe73e37e644), from PR #124 merged on 2026-11-04, already fixed the link that the same panel offered while loading.
  - `plans/follow-ups/older-index-screen-list-logs-error.md`: the same file, `share.tsx`, and the same decision of 2026-11-30 on `operation-unavailable`. Its options C and D change the rule that hides the Screen group, so the drawing here must follow the rule that holds then.
  - `plans/follow-ups/one-reason-branch-tests-lack-a-contrast.md`: the same code. `screensUnavailable` separates the hidden Screen group from the failure state that this item draws, and the Share test of that item checks that only `operation-unavailable` hides the group.
  - `plans/follow-ups/panel-wait-parity-test.md`: the same lines. Its location `share.tsx:26-58` holds the failure state that this item draws.
  - `plans/follow-ups/current-only-screen-list-unavailable.md`: a weaker link, the same rules at `docs/protocol/cloud/viewer-read-model.md:190-206`. Its option B lists the screens of a publication without a comparison, so this failure state can then show for such a publication too.
- **Recommendation:** B. The state exists in the product, and `docs/protocol/cloud/viewer-chrome.md:111-114` requires it, so the catalogue must draw it.
- **Action:** fix after merge, apply B, because the protocol already requires the state and says where its drawing goes, so only the drawing work remains.

Checks for the work:

- Run `npm run build` first, because the mockups use the built workspace packages, as the root `AGENTS.md` says.
- Run `npm run mockups:build`, then `npm run mockups:check`, `npm run mockups:test`, `npm run mockups:typecheck` and `npm run lint`, as `docs/mockups/README.md:99-108` gives them.
- Open every changed page from disk in both viewports and both schemes.

Source: [Milestone 12J](https://github.com/mokly-ai/mokly-cloud/blob/06320e4f484905567fa9e06bea1a87350b59abb3/plans/mokly-cloud-follow-ups.md?plain=1#L271-L312) of the deleted plan.
