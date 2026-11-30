# Screen index folders stay folders

Status: Active. On branch `calummoore/disallow-screen-children-sdkp`, no pull
request yet. The pull request that completes the work deletes this plan, as
the `plans` skill says.

A folder's own page is its index entry, such as `account/index.mockup.tsx`.
Today the kind of that entry changes the tree. A document, page, or use case
index keeps the folder as a folder row and shows as its first child. A screen
or component index replaces the folder row with its own entry row. That row
then discloses the entry's variants and every other member of the folder. So
one screen looks like the parent of other screens. This change makes every
folder a folder row. A screen or component index becomes the folder's first
child row, and its row discloses only its own variants. Authors change no
files. Paths, URLs, links, and breadcrumbs keep their targets.

The change does not cover how variants work, how documents index a folder,
or the `index` slug itself.

User decision, 2026-12-01: a folder whose own page is a screen or component
stays a folder row, and the screen shows as its first child (option A).
The user also said that the row can have the same name as the folder. The
alternatives were a build error for an index screen with other folder members
(option B), and no `index` slug for screens and components at all (option C).
Reason: the folder stays a folder, and no author has to move or rename files.

Design calls:

- My call, 2026-12-01: the row of a screen or component index shows the
  entry's own title, never `Overview`. Reason: the user asked for the same
  name as the folder. Without a record title the folder title is the
  entry's title, so the two names match. With a record title, the entry
  row keeps the title that search, breadcrumbs, and the inspector show.
- My call, 2026-12-01: a folder record may set `title` again for a folder
  whose own page is a screen or component. The `invalid-folder` reason
  `title cannot be set for a folder whose own page is a screen or component`
  goes. Reason: the folder is now an ordinary folder row, so the ordinary
  title rule applies. This removes a build error and adds none.
- My call, 2026-12-01: the public catalogue index goes from version 9 to 10.
  Reason: version 9 shipped in release 0.23.0, and an entry node no longer
  holds folder members, `hidden`, or `order`. The format rule raises the
  number when the shape or its meaning changes.
- My call, 2026-12-01: the disclosure storage key stays
  `mokly:nav-disclosure:v4`. Reason: the key format and the value shape do
  not change. A saved `variants:{path}` value of an index screen now opens
  only its variants, and the folder uses its own `folder:` key.

Contract owners:

- [Folders](../docs/protocol/mokly-folders.md).
- [Catalogue tree](../docs/protocol/mokly-catalogue-tree.md).
- [Paths](../docs/protocol/mokly-paths.md).
- [Variant navigation](../docs/protocol/mokly-variant-navigation.md).
- [Disclosure persistence](../docs/protocol/mokly-disclosure-persistence.md).
- [Format versions](../docs/protocol/mokly-format-versions.md).
- The [viewer shell README](../packages/viewer/src/shell/README.md).

Replaced ways:

- An entry node that holds folder members, `hidden`, and `order` → a folder
  node whose `index` names the screen or component, with the entry node as
  its first child. Consumers: `crates/mokly-model/src/projection_tree.rs`,
  `crates/mokly-model/src/tree_validation.rs`, `CatalogueNode` and its
  generated TypeScript type, `packages/viewer/src/registry/hierarchy.ts`,
  `packages/viewer/src/registry/catalogue_hierarchy.ts`,
  `packages/viewer/src/registry/folder_titles.ts`,
  `packages/viewer/src/shell/nav_tree.ts`, the tree fixtures and tests.
  Moved in Milestones 3 and 4. Deleted in Milestones 3 and 4.
- Entry list members → folder rows. Consumers: `NavLeafNode.members`,
  `NavigationList.rows` in `packages/ui/src/catalogue-tree/tree-records.ts`,
  `catalogue-tree.tsx`, the breadcrumb reveal, the design mockups. Moved in
  Milestones 1 and 5. Deleted in Milestone 5.
- Catalogue index v9 → v10. Consumers: `crates/mokly-model/src/versions.rs`,
  the viewer index reader, `docs/protocol/fixtures/catalogue-v9.json`, the
  cloud contract fixtures under `crates/mkc-mokly-contract/fixtures`, the
  cloud and viewer test fixtures, and every doc that names index v9. Moved
  in Milestones 2, 3, and 4. Deleted in Milestone 4.

## Milestone 1: Mockups

Tags: mockup

Depends on: none

The design mockups of the Browse shell show the Profile screen index of the
Account folder as an entry row that lists its variant and then the
Notifications and Security screens. They change to an Account folder row
whose first child is the Profile row with its variant.

- [x] Update `examples/basic/specs/design/parts/account_nav_data.ts` and the
      states that use it in
      `examples/basic/specs/design/library/chrome/catalogue-navigation.tsx`.
- [x] Check the other design rows under `examples/basic/specs/design` for a
      screen or component row that lists folder members.
- [x] Run the mockup check named in `AGENTS.md`. Smoke-test the changed
      pages.
- [x] Update the design and the TODOs of this plan for each problem that the
      mockups show.

Evidence: `.context/screen-index-folders/mockup-check-m1.log`. The design
rows also drop the list `rows` of a screen row, and Milestone 5 removes the
empty `rows` field with `NavigationList.rows`. The browser smoke test of the
changed pages runs with the Milestone 5 smoke test, because the shell rows
change there.

## Milestone 2: Documentation and protocol

Depends on: 1

- [ ] Update `docs/protocol/mokly-folders.md`: titles, rows and clicks, the
      `invalid-folder` reasons, and hidden folders.
- [ ] Update `docs/protocol/mokly-catalogue-tree.md`: shape and order.
- [ ] Update `docs/protocol/mokly-paths.md`,
      `docs/protocol/mokly-variant-navigation.md`, and
      `docs/protocol/mokly-disclosure-persistence.md`.
- [ ] Update `docs/protocol/mokly-format-versions.md` and every doc that
      names the catalogue index v9.
- [ ] Update `docs/guides/authoring/collections-and-tags.md`,
      `docs/mockups/README.md`, `docs/protocol/cloud/mockups.md`, and
      `packages/viewer/src/shell/README.md`.

## Milestone 3: Rust tree and index v10

Depends on: 2

- [ ] Emit a folder node for every index entry in `projection_tree.rs`. Its
      first child is the index entry node with its variants.
- [ ] Remove `hidden` and `order` from the entry node of `CatalogueNode`.
- [ ] Reject an entry node child that is not its variant in
      `tree_validation.rs`.
- [ ] Remove the folder title rule for screen and component index folders
      in `crates/mokly-catalogue/src/folders.rs`.
- [ ] Raise `CATALOGUE_INDEX` to 10. Regenerate the TypeScript types and the
      fixtures, with `cargo xtask mokly-fixtures` for the cloud.
- [ ] Update the Rust tests and snapshots.

## Milestone 4: Viewer reader and hierarchy

Depends on: 3

- [ ] Require index 10 in `packages/viewer/src/catalogue/index_reader.ts`.
- [ ] Remove entry members, `hidden`, and `order` from `HierarchyLeaf`, and
      the entry-to-folder conversion from `filterHierarchy`.
- [ ] Update `catalogue_hierarchy.ts` and `folder_titles.ts`.
- [ ] Move the viewer, cloud app, and browser fixtures to index v10.

## Milestone 5: Navigation tree rows

Tags: ui

Depends on: 4

- [ ] Remove `members` from `NavLeafNode` in `nav_tree.ts`. Label a screen or
      component index row with its own title.
- [ ] Remove `rows` from `NavigationList` in `@mokly/ui` and from
      `catalogue-tree.tsx`.
- [ ] Update the breadcrumb reveal and the tree tests.
- [ ] Smoke-test the example catalogue and a cloud mockup folder with an
      index screen in `npm run dev`. Save a screenshot under `.context/`.

## Milestone 6: Verification, commit, review, and pull request

Depends on: every other milestone

- [ ] Run the targeted tests and the complete gate named in `AGENTS.md`.
- [ ] Commit with Conventional Commits and push the branch.
- [ ] Review the complete local diff against `origin/main` with the
      `implementation-review` skill after the push. Report the findings,
      then apply the fix rule: fix the `fix now` findings, record
      follow-up items under `plans/follow-ups/` for the rest, re-review
      once, and report.
- [ ] Delete this plan when the `plans` skill says, under "Deleting the
      plan".
- [ ] Open the pull request. Its description gives the decisions and the
      design calls of this plan with their dates, a permalink to this plan,
      and the follow-up items that the change adds.
