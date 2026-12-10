# Evidence cards keep their open state across pages

- **Severity:** Medium. **Likelihood:** Common. **Effort:** Small. **Confidence:** High. **Harder later:** No.
- **Kind:** Fix after merge.
- **Added:** 2026-12-04, from the branch
  `calummoore/expandable-file-cards-in-comparison-ngb7`, review round 1,
  finding 1.
- **Location:**
  - `packages/viewer/src/shell/views.tsx:162`, where `ShellMain` renders
    `TargetView` without a key, and `:108`, where `TargetView` renders
    `TargetPanel`.
  - `packages/viewer/src/shell/target_panel.tsx:106`, the page evidence in
    the Changes tab, and `:137`, the page evidence in the Browse tab.
  - `packages/viewer/src/shell/page_evidence.tsx:19`, `PageEvidence`, which
    renders `ComparisonEvidence` for a page.
  - `packages/ui/src/comparison-evidence/evidence-files.tsx:64`, where
    `FileList` keys the item of each file by the file's path.
  - `packages/ui/src/comparison-evidence/file-card.tsx:88`, where `FileCard`
    renders `<details open={open}>`.
  - `packages/ui/README.md:206-210`, the sentences on the open state of a
    card.
  - `packages/viewer/tests/page_evidence_fixture.tsx:135`, `published`, the
    shell model of a published index with its loaded details, for the
    regression case.
  - `docs/protocol/fixtures/catalogue.json` and
    `docs/protocol/fixtures/entry-details.json`, the viewer fixture, which
    holds one page.
  - `docs/protocol/mokly-css-evidence-shell.md:3`, the status line whose
    description of this bug the fix removes.
- **Reason:** The fix changes a viewer container under `packages/viewer/src`,
  which the branch that found the problem kept out of its scope.

- **Source:** Review.
- **Category:** Product bug.
- **Terms:**
  - **File card:** One file of the comparison evidence. `FileCard` draws a
    file with outcomes as a native `details` disclosure that opens and closes.
  - **Open rule:** The start state of the file cards. One stylesheet with
    outcomes starts open. With several, every card starts closed.
  - **Changes tab:** The right-panel tab that explains why the selected entry
    changed. A page that the Changes filter lists shows its evidence there.
    Any other page shows it in the Browse tab.
  - **Evidence host:** A file that renders `ComparisonEvidence` and gives it
    its facts, such as a viewer container or a part of the Canvas mockups.
  - **Workspace:** The view of a screen or a component, which
    `ComponentWorkspace` draws. `ShellMain` keys it by `workspaceKey`.
- **Background:**
  - Cal decided on 2026-12-03 that the comparison evidence draws each file as
    a card that opens and closes, with the open rule.
    `docs/protocol/mokly-css-evidence-shell.md:48-54` states the open rule.
    The status line at line 3 of that page names this bug and links this
    item.
  - `packages/ui/README.md:206-210` says that a card takes the open rule when
    it first renders. It takes the rule again when the list changes between
    one stylesheet with outcomes and several. Between those times, a reader's
    choice holds while the evidence stays mounted.
  - `FileCard` renders `<details open={open}>`. React writes the `open`
    attribute only when the prop changes. A reader's toggle changes the
    element, not the prop.
  - `ShellMain` keys a screen or a component workspace at `views.tsx:159`, by
    `workspaceKey` at `packages/viewer/src/shell/workspace_entry.ts:38-45`.
    The key is the entry's own path, or the parent's path for a variant with
    an eligible parent. `ShellMain` renders `TargetView` for each other
    target, such as a page, a document, or a use case, without a key. So one
    `TargetView` stays mounted from one page to the next.
  - `TargetPanel` renders `PageEvidence` in the Changes tab for a page that
    the Changes filter lists, and in the Browse tab for any other page. The code is
    at `target_panel.tsx:99-106` and `:137-138`.
  - A card carries the reader's toggle to the next page only when all of
    these hold:
    - Both pages list the same file, with outcomes.
    - Both pages show the evidence in the same tab: both pages are listed in
      Changes, or neither is.
    - Both lists hold one stylesheet with outcomes, or both hold several. Else
      the `open` prop changes, and React writes it.
    - The next page's detail is loaded, as the next bullets say.
  - A page gets its files only from its loaded detail, through
    `resourceEvidence` of `ShellCataloguePage` at
    `packages/viewer/src/catalogue/scoped_types.ts:90`. The detail loads in
    an effect after the route changes, at
    `packages/viewer/src/shell/data_store.ts:105-108`. So on a first visit, the
    page has no files while its detail loads, and the file list mounts again
    with the open rule.
  - The bug shows when the next page's detail is already loaded, as on a
    return to a visited page or to the start page. A return is normal use.
  - So a regression case must meet each condition above, or it passes without
    the fix. A first-visit case passes without the fix. So does a case from a
    page that Changes lists to a page that it does not list.
  - The case needs a mounted render, because a toggle lives in the mounted
    `details` element. The page evidence tests in
    `packages/viewer/tests/page_evidence.test.tsx` read static markup through
    `renderPage` at `packages/viewer/tests/page_evidence_fixture.tsx:146`, so
    they cannot hold a toggle.
  - One way that loads both details: render `ShellMain` with a catalogue that
    already holds both details, as `published` does at
    `page_evidence_fixture.tsx:135`. Open a card, then `rerender` with the
    second page as the target. `TargetView` reads the page evidence from its
    `catalogue` prop, at `views.tsx:61-64`.
  - Another way: `renderPublicationShell` at
    `packages/viewer/tests/refresh_shell_fixture.tsx:84` takes the details and
    renders the whole shell. It moves by `history.pushState` and a `popstate`
    event, as `packages/viewer/tests/browser_history_state.test.tsx:62-68`
    does.
  - `renderInShell` at `packages/viewer/tests/canvas_frame_fixture.tsx:120`
    does not fit. It passes no initial details, and it creates its data
    source inside the call without returning it.
  - The viewer fixture has one page. `docs/protocol/fixtures/catalogue.json`
    lists only `guide`, and its detail in
    `docs/protocol/fixtures/entry-details.json` names only an excluded
    stylesheet. So the case adds a second page, and gives both pages a
    stylesheet with outcomes, as `publishedDetails` in
    `page_evidence_fixture.tsx` replaces the evidence of `guide`.
  - Seven evidence hosts render `ComparisonEvidence`:
    - The viewer containers `packages/viewer/src/shell/page_evidence.tsx:28`,
      `packages/viewer/src/shell/target_evidence.tsx:43`, and
      `packages/viewer/src/shell/workspace_evidence.tsx:58` and `:73`.
    - The Canvas mockup parts
      `examples/basic/specs/design/canvas/parts/changes.tsx:123`,
      `examples/basic/specs/design/canvas/components/parts/changes.tsx:78`,
      and `examples/basic/specs/design/canvas/evidence/parts/inspect.tsx:29`.
    - The entry of the wrap browser test,
      `tests/browser/comparison_evidence_wrap_entry.tsx:10`.
  - The package tests render `ComparisonEvidence` 12 times: twice in
    `packages/ui/tests/comparison-evidence-cards.test.tsx` and ten times in
    `packages/ui/tests/comparison-evidence.test.tsx`.
  - A change of the Canvas mockup parts needs the mockup check of
    `AGENTS.md`: `npm run build`, then
    `npx mokly build --config examples/basic/mokly.config.json --strict --out ../../.context/example`.
    Then smoke-test the changed pages through `npm run dev`.
  - The pages of one variant set share one mounted workspace: a component's
    own page and the pages of its variants. So their cards can share a toggle
    too, on a move between the component's own page and a variant's page, or
    between two variants. Whether they should is a separate product question,
    which `plans/follow-ups/evidence-cards-share-state-across-a-variant-set.md`
    holds. This item covers whole-document pages.
- **Problem:** A move from one page to another keeps the mounted evidence. A
  stylesheet that both pages list keeps its `details` element, and React does
  not write `open` again, because the prop did not change. So the next page
  shows the reader's last toggle, not the open rule. A probe that swapped the
  page evidence in a mounted tree showed the new selector in the lone card,
  which stayed closed.
- **Screenshot:** None, because no browser ran when the branch recorded this
  item. A picture would box the closed lone card of the second page's Changes
  tab. The reader closed the same file's card on the first page.
- **Impact if no action:** A new page can hide evidence that the open rule
  shows, or show evidence that the rule keeps closed.
- **Root question:** How does each page start with its own card state while
  keeping the reader's choices on that page?
- **Options:**
  - **A.** Give `PageEvidence` a key built from the page path at both
    placements, `target_panel.tsx:106` and `:137`. Add a regression case that
    moves between two pages with the same stylesheet. Cost: two keys must stay
    the same. Effort: Small.
  - **B.** Build the keyed page evidence in one place, and pass it to the tab
    that shows it. Both tabs then use one identity rule. Add the same
    regression case. Cost: a change of the viewer container
    `target_panel.tsx`, and a reader's choice ends when the reader leaves the
    page, as the README rule allows. Effort: Small.
  - **C.** Give `ComparisonEvidence` an identity prop, such as the entry path,
    and restart only the file list when the identity changes. Effort: Medium.
    - Make the prop required. Every evidence host then names the entry that
      its evidence describes, as a new `fitKey` fits `CanvasStage` again, at
      `packages/ui/src/canvas-stage/canvas-stage.tsx:126` and `:139-143`.
    - It also covers the moves inside a variant set, if the user chooses that
      their cards restart, as the variant set item asks. Its identity, the
      routed entry's path, then also restarts the cards on a move between a
      component's own page and a variant's page.
    - Cost: it changes the package interface, the seven evidence hosts, and
      the 12 renders of the package tests. It changes the Canvas mockups, so
      it needs the mockup check.
  - **D.** Key the page's whole right panel per routed entry. In
    `TargetView`, give `TargetPanel` a key built from the entry path and the
    route's snapshot. `ShellMain` keys the component workspace in a similar
    way, by `workspaceKey`, but that key holds no snapshot. Effort: Small.
    - Cost: each move also remounts the stepper, the tabs, and the host's
      `changesStart` content, which is the Mokly Cloud check at
      `packages/app/src/viewer/bar.tsx:155`.
    - The panel's scroll returns to the top.
    - In Mokly Cloud, a keyboard reader who presses Next change loses focus,
      because the embedded viewer moves no focus after a navigation. B keeps
      that focus.
  - **E.** Keep each card's open state in the shell store, per entry and per
    file. Effort: Medium.
    - Make the card a controlled disclosure with `open` and `onToggle` props,
      as `CatalogueTree` reports each disclosure through its `onDisclosure`
      prop, at `packages/ui/src/catalogue-tree/catalogue-tree.tsx:184`.
    - Each entry starts with the open rule. The reader's choice also holds on
      a return visit and through a detail reload.
    - Cost: a package interface change, a new store slice, and changes in the
      seven evidence hosts and the 12 renders of the package tests. It needs
      the mockup check. It reverses the README rule that a choice holds only
      while the evidence stays mounted.
- **Left out:**
  - Restart the cards on every render. It erases the reader's choices while
    the same page updates.
  - Key the whole page view, `TargetView`, in `ShellMain`. It also remounts
    the preview and the panel controls, and D is better on every point.
  - Key the file list by its evidence content inside the package. It is the
    only approach that changes no viewer file, but it fails the goal. Two
    pages with the same evidence for a file still carry the toggle. A live
    refresh that changes the open page's evidence erases the reader's choice.
  - Keep the carried state and change the README rule. It breaks Cal's open
    rule of 2026-12-03, which sets the start state of each page.
- **Wider fix:** C, with the identity prop required. Every evidence host then
  names the entry of its evidence, so a new host cannot miss the restart. C
  fits a later change after B, and this item holds it. Reason: C takes the
  routed entry's path as its identity. So it also restarts the cards on a
  move inside a variant set, which
  `plans/follow-ups/evidence-cards-share-state-across-a-variant-set.md` leaves
  to the user. The branch that applies B applies C too, after that answer,
  or records C as its own item before it deletes this one.
- **Previous examples:** Commit `c4138a0b9` of 2026-10-05 keyed the component
  workspace by its entry or its shared parent, in `workspaceKey` at
  `packages/viewer/src/shell/workspace_entry.ts:38`.
- **Related:**
  - `plans/follow-ups/evidence-cards-share-state-across-a-variant-set.md`: the
    same cause, on a move inside a variant set. That item asks the user
    whether the cards of the set's pages share a toggle. If the answer is that
    they restart, C here gives that item the identity that it needs. B here
    does not wait for the answer.
  - `plans/follow-ups/unmarked-lists-lose-list-role.md`: the same code.
    Options C and E change `FileList`, which draws its list through the
    evidence list component that that item grows. Build C or E on that
    component. A, B, and D change no package code.
  - `plans/follow-ups/wrapping-parts-shared-component.md`: the same
    `file-card.tsx`. E changes the disclosure of `FileCard`, and C of that
    item moves `Parts` out of the file. They do not conflict.
  - `plans/follow-ups/hidden-labels-copy-clipping-rule.md`: the same
    `file-card.tsx`. E changes the disclosure of `FileCard`, and that item
    changes the class of the count label in `StyleCount`. They do not
    conflict.
  - `plans/follow-ups/evidence-type-in-package-sheet.md`: the same evidence
    hosts. C here changes the props of each host, and C of that item changes
    the host sheets. They do not conflict.
  - `plans/follow-ups/evidence-paired-props-unstyled.md`: the same
    `ComparisonEvidence` and its host in `workspace_evidence.tsx`. C here adds
    a prop to the component and to each host, beside the paired props that
    that item names at `workspace_evidence.tsx:82`. They do not conflict.
  - [props-order-lives-in-two-fields.md](./props-order-lives-in-two-fields.md): a weak link, the same file at other lines. This item cites `resourceEvidence` at `packages/viewer/src/catalogue/scoped_types.ts:90`, and option B of that item replaces two fields of `VisualProps` at lines 36-38. Neither item waits for the other.
  - `plans/follow-ups/use-case-highlight-unavailable.md`: a weak link, the same file. That item changes the use case's Frames section in `packages/viewer/src/shell/target_panel.tsx:139-150`, and options A, B, and D here change the evidence placements of the same file. Neither answer depends on the other.
- **Recommendation:** B. It fixes both page placements with the smallest
  change. It keeps the stepper mounted, so keyboard focus survives in the
  embedded viewer. It does not wait on the variant set question. C best
  protects the codebase, as a later change after B.
- **Action:** fix after merge, apply B, because the fix changes a viewer
  container, and the branch that found the problem kept the viewer out of its
  scope.
- **Done when:** A move between two whole-document pages that list the same
  file starts the file's card by the open rule. A mounted regression case
  shows it. The status line of `docs/protocol/mokly-css-evidence-shell.md`
  no longer names the card state gap.
