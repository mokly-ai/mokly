# Row ids from branch labels can hold whitespace

- **Severity:** Low. **Likelihood:** Rare. **Effort:** Small. **Confidence:** High. **Harder later:** No.
- **Kind:** Fix after merge.
- **Added:** 2026-12-04, from `calummoore/switcher-key-footer-and-no-search-focus-em5e` (#707), review finding 12.
- **Location:** `refRowId` in `packages/app/src/viewer/panels/ref-rows.ts:53-64`, `Row` and `PanelList` in `packages/app/src/viewer/panels/panel-rows.tsx:133` and `:213`, `RefGroup` in `packages/app/src/viewer/panels/ref-group.tsx:45-49`, the `activeDescendant` that `SwitcherPanel` passes at `packages/app/src/viewer/panels/switcher.tsx:174`, `label` in `crates/mkc-mokly-contract/src/manifest.rs:129`, `crates/mkc-store-pg/src/viewer/branches.sql:19`, `expectActiveRow` in `packages/app/src/_tests_/viewer/switcher-active-row.ts:21-41`, and `packages/app/README.md:272` and `:273`.
- **Reason:** Only a hand-set branch label holds a space, and the fix rule defers a Low product bug with the likelihood Rare.

- **Terms:**
  - **Switcher:** the viewer panel that lists a project's branches and pull requests below a search field. `SwitcherPanel` draws it.
  - **Active row:** the row that Enter opens while the focus stays in the switcher's search. It draws the row focus outline.
  - **Row key:** the `id` of a `PanelRow`. For the switcher, `refRowId` makes it: `branch:` and the branch label, or `pull-request:` and the number.
  - **Active descendant:** the search's `aria-activedescendant` attribute. It names the HTML id of the active row, so assistive technology follows the row while the focus stays in the field.
- **Background:**
  - `SwitcherPanel` hands the active row's key, through `SwitcherSearch`, to Firna's `comboboxInputA11y`. It writes the key as `aria-activedescendant` while the search has the focus and rows are listed.
  - `Row` in `panel-rows.tsx` gives the active row's frame the same key as its HTML `id`, at line 133.
  - So the row key is also an HTML id. HTML forbids ASCII whitespace in an id.
  - The switcher draws two `PanelList`s, one in each `RefGroup`: Branches and Pull requests. The search names a row in either list.
  - The upload contract checks a branch label with `label` in `crates/mkc-mokly-contract/src/manifest.rs:129`. It accepts 1 to 255 bytes with no control character, so a space passes.
  - The store lists the branch labels of a project's publications in `crates/mkc-store-pg/src/viewer/branches.sql:19`. The switcher lists each one as a row.
  - In GitHub Actions, `mokly publish` takes the branch from `GITHUB_HEAD_REF` or `GITHUB_REF_NAME`, else from the checkout. `ActionsContext::branch` in `crates/mokly-publish/src/identity.rs` reads them.
  - Git refuses a space in a ref name. So only a hand-set variable or another uploader sends a label with a space.
  - The comment on `refRowId` already says that an uploaded label can hold whitespace.
  - An open decision of the switcher keys work asks how a screen reader user hears the row that Enter will open. Its answers can move the id from the row's frame to the row's link or to a grid cell, or remove it. An id rule from the row key holds under every answer.
- **Problem:** A branch label such as `release candidate` gives the row key `branch:release candidate`. That key becomes an invalid HTML id and an invalid `aria-activedescendant` value. A finding check on 2026-12-04 saw Chromium 149 still resolve the reference, so the harm today is the broken HTML rule.
- **Impact if no action:** For such a label, the search names its active row by an invalid id. A browser or a screen reader that follows the HTML rule can lose the active row.
- **Root question:** How can the search name its active row by a valid and unique reference, whatever text the row key holds?
- **Options:**
  - **A.** Encode the branch label inside `refRowId`, for example with `encodeURIComponent`. Only the switcher's keys change. Each later panel with free-text keys needs its own encoding. Effort: Small.
  - **B.** Give each panel one rule that makes an HTML id from a row key. Use it for the row's `id` and for the search's `aria-activedescendant`. For example, join the `listId` that `SwitcherPanel` makes with `useId()` and `encodeURIComponent(key)`, and pass `listId` through `RefGroup` to each `PanelList`. The row keys stay as they are, so `useActiveRow` and `refRowId` do not change. Effort: Small.
  - **C.** Let each row make its own id and register it with the search. The search then tracks the rows as they mount and leave. Effort: Medium.
  - **D.** Name the active row by its element through `ariaActiveDescendantElement`, not by an id string. The rows pass their elements up. A browser without ARIA element reflection loses the reference for every row. Effort: Medium.
- **Left out:**
  - Rejecting a label with a space in the upload contract rejects data that the contract accepts today.
  - Removing the spaces can give two labels the same id.
  - Firna's `dropdownRowDomId` joins the list id and the row id with no encoding, so it keeps the space.
  - An id that moves with the active row, or an id from its position, can stay the same after a step or an edit. A screen reader then hears no move.
  - An id-safe key from the API changes the backend and the OpenAPI document for the same result.
- **Wider fix:** B. One id rule for the lists of a panel protects the switcher and each later panel with free-text keys, such as the planned command palette.
- **Previous examples:** None found.
- **Recommendation:** B. It keeps every row key as it is and gives every panel list a valid and unique id.
- **Action:** fix after merge, apply B, because the bug needs a hand-set branch label, and the id can change without a change of stored data.

Notes for the work:

- A `useId()` in each `PanelList` gives the two groups different prefixes. The search could then not build the id of a row, so the prefix comes from `SwitcherPanel`.
- `encodeURIComponent` throws on a lone surrogate. A label from the API is valid UTF-8, so it cannot hold one.
- Add a logic test of the rule: a key with a space gives an id with no whitespace, and two keys give two ids.
- A browser check that the reference resolves passes before the fix too. Chromium 149 resolves an id with a space, and `expectActiveRow` finds the row with the attribute selector `[id="…"]`.
- So the browser step that publishes on the branch `release candidate` checks that the id holds no whitespace. The `publish` helper in `packages/app/src/_tests_/publish.ts` takes any `branch`.
- Update the comment on `refRowId`, which calls the key the DOM id.
- Update `packages/app/README.md:272`, which says that the active row carries the DOM id that the search names, and the `refRowId` sentence of `:273`.
