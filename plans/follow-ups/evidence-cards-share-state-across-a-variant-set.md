# Pages of a variant set share card state

- **Severity:** Medium. **Effort:** Small. **Confidence:** High. **Harder later:** No.
- **Kind:** Needs decision.
- **Added:** 2026-12-04, from the branch
  `calummoore/expandable-file-cards-in-comparison-ngb7`, review round 1: a
  problem inside the scope that the finding check of finding 1 found. On
  2026-12-04 review round 2, finding 7, widened it from sibling variants to
  the whole variant set, with its conditions and a reproduction.
- **Location:**
  - `packages/viewer/src/shell/workspace_entry.ts:33-45`, `workspaceKey` and
    its comment. A component mounts its workspace under its own path, and
    each of its variants with an eligible parent under the same path.
  - `packages/viewer/src/shell/views.tsx:159`, where `ShellMain` keys the
    workspace with `workspaceKey`.
  - `packages/viewer/src/shell/workspace.tsx:98-99`, which decides for each
    routed entry whether the Changes tab holds the evidence.
  - `packages/viewer/src/shell/workspace_panel.tsx:188` and `:151`, the
    evidence in the Changes tab and in the Browse tab.
  - `packages/viewer/src/shell/public_workspace.ts:129` and
    `packages/viewer/src/shell/workspace_evidence.tsx:123-124`, where each
    entry's file list comes from its own views.
  - `packages/viewer/src/catalogue/shell_model.ts:177-199`, where a view takes
    its resource evidence from the loaded detail only, and
    `packages/viewer/src/shell/data_store.ts:105-108`, the effect that
    requests the details after the route changes.
  - `packages/viewer/src/shell/data_requests.ts:46-47`, where the route of a
    current page of the set requests the one family file of the set, through
    `entryDetailRequest` at `packages/viewer/src/catalogue/detail_fences.ts:16-27`.
  - `packages/ui/src/comparison-evidence/evidence-files.tsx:57-58`, the open
    rule, and `:64`, where `FileList` keys the item of each file by the
    file's path.
  - `packages/ui/src/comparison-evidence/evidence-files.tsx:65-69`, which
    draws a card that opens for a file with outcomes, and a static card for
    any other file.
  - `packages/ui/src/comparison-evidence/file-card.tsx:88`, where `FileCard`
    renders `<details open={open}>`.
  - `tests/browser/comparison_outside_evidence.spec.ts:125-141`, the Card
    fixture of the reproduction.
  - `docs/protocol/mokly-css-evidence-shell.md:48-54`, the open rule, in the
    Shell Presentation section.
  - `docs/protocol/mokly-variant-navigation.md:37-41`, what a move between the
    entries of one variant set keeps.
- **Reason:** The open state of a card lives only in the browser, and no
  stored file holds it, so a later fix costs the same as a fix now.

- **Source:** Review.
- **Category:** Docs or spec.
- **Terms:**
  - **File card:** One file of the comparison evidence. `FileCard` draws a
    file with outcomes as a native `details` disclosure that opens and closes.
  - **Open rule:** The start state of the file cards. One stylesheet with
    outcomes starts open. With several, every card starts closed.
  - **Variant set:** A component's own page and the pages of its current and
    removed variants. One workspace shows them as rows on the canvas.
  - **Move inside a variant set:** An in-shell move from one page of a variant
    set to another, such as from the component's own page to a variant's page.
- **Background:**
  - Cal decided on 2026-12-03 that the comparison evidence draws each file as
    a card that opens and closes, with the open rule.
    `docs/protocol/mokly-css-evidence-shell.md:48-54` states the open rule.
    It says nothing about a move between two entries that share a workspace.
  - `packages/ui/README.md:211-215` says that a reader's choice holds while
    the evidence stays mounted.
  - `workspaceKey` mounts a component under its own path. It mounts a variant
    with an eligible parent under the parent's path. So every move inside a
    variant set keeps the workspace mounted: between the component's own page
    and a variant's page, and between two variants. The comment at
    `workspace_entry.ts:33-37` says that moving between siblings keeps the
    workspace state.
  - `docs/protocol/mokly-variant-navigation.md:37-41` says that a move between
    the entries of one variant set keeps the selected compare mode. It also
    keeps each compared row's comparison, pending work, and presented
    documents, because the canvas keeps the same rows.
  - On such a move, a card keeps the reader's toggle only when all of these
    hold:
    - Both entries show the evidence in the same tab. The Changes tab holds it
      for an entry that the Changes filter lists, or whose set offers a
      comparison. The Browse tab holds it for any other entry.
    - The destination's detail is loaded. A view takes its files only from the
      loaded detail, and the details load after the route changes. Until then
      the file list is empty, and the cards mount again when the detail
      arrives.
    - The file still has outcomes, so it stays a card that opens and closes.
    - The default open state of the list does not change, so it still holds
      one stylesheet with outcomes, or several.
  - Outside these conditions, the cards start again with the open rule.
  - The route of a current page of the set requests one family file, under
    the component's path, which holds the component and each current variant. A removed variant's page requests
    its own detail only. A request is not an arrival, so a move right after
    the first page load can still restart the cards.
  - Reproduction: `components/card` and `components/card/featured` of the
    browser fixture both list `card.css` and `theme.css` with outcomes, so
    both cards start closed. `tests/browser/comparison_outside_evidence.spec.ts:125-141`
    reads both pages.
    - Open one card on the component's own page, `components/card`.
    - Wait until the variant's detail has loaded. The component's route
      requests it, at `packages/viewer/src/shell/data_requests.ts:46-47`.
    - Open the variant in the shell, through the Variants list or the
      change stepper.
    - The same file's card on the variant's page stays open. The open rule
      would start it closed.
  - The Card set exists only in the browser fixture, at
    `tests/helpers/comparison_catalogue.ts:15` and `:22`. The only variant set
    of the viewer fixture, `components/action` and `components/action/default`
    in `docs/protocol/fixtures/catalogue.json`, lists no stylesheet with
    outcomes. So a viewer test adds a variant set whose pages list a
    stylesheet with outcomes.
  - A viewer test must load the destination's detail before the move, and
    must move in the shell. `renderPublicationShell` at
    `packages/viewer/tests/refresh_shell_fixture.tsx:84` fits. It takes the
    details, and it renders the standalone shell, which draws
    `ComponentWorkspace` on a component route. Move with `history.pushState`
    and a `popstate` event, as
    `packages/viewer/tests/browser_history_state.test.tsx:62-68` does.
  - `renderInShell` at `packages/viewer/tests/canvas_frame_fixture.tsx:120`
    does not fit. It passes no initial details. The workspace also reads the
    route and the catalogue of the store, at
    `packages/viewer/src/shell/workspace_context.tsx:51-58`, so a `rerender`
    with other props does not move it.
  - On 2026-12-04 the branch that found this item recorded the same cause for
    whole-document pages in
    `plans/follow-ups/evidence-cards-keep-state-across-pages.md`. There the
    open rule settles the answer, because no rule keeps any state from one
    page to the next. Inside a variant set, the workspace keeps its state, so
    two rules meet.
- **Problem:** A move inside a variant set keeps a card's toggle under the
  conditions above. This holds also on a first visit to the destination, once
  its detail has loaded. Outside them, the cards restart. No requirement says
  which of the two is right.
- **Screenshot:** None, because no browser ran when the branch recorded this
  item. A picture would box the open `card.css` card on the variant's page of
  the reproduction, where the open rule starts it closed.
- **Impact if no action:** The behaviour stays without a requirement. A later
  change can turn it either way, and no test or doc says which way is right.
- **Root question:** When a reader moves between the pages of one variant set,
  which open or closed state should each file card show?
- **Options:**
  - **A.** Keep the reader's toggle on a move inside the set, under the
    conditions of **Background**, and restart the cards outside them. Effort:
    Small.
    - State the rule and its conditions in the Shell Presentation section of
      `docs/protocol/mokly-css-evidence-shell.md`, beside the open rule. This
      is a requirement change.
    - Under these conditions the code already keeps the toggle, and outside
      them it already restarts the cards. So A changes no code.
    - Add a viewer test that follows the reproduction through
      `renderPublicationShell`, with the details of both pages loaded before
      the move, as **Background** says.
    - Cost: the conditions become a requirement. A reader then sees a card
      keep its state on one move and restart on another. The screen does not
      show the reason, such as a detail that loads late. A later change of
      these conditions changes a requirement.
  - **B.** Restart the cards on each move inside the set, so each page starts
    with the open rule. Effort: Small.
    - It needs an identity for the evidence: the routed entry's path. Key the
      evidence with it in the workspace container, or use the identity prop
      of option C of `plans/follow-ups/evidence-cards-keep-state-across-pages.md`,
      which takes the same path.
    - State the rule in the protocol, and add the same kind of viewer test,
      through `renderPublicationShell`.
    - Cost: a viewer change, and the reader's choices are lost on each move.
  - **C.** Remember each entry's own choices. Effort: Medium.
    - Keep the open state per entry and per file in the shell store, as
      option E of the page item does.
    - Each page starts with the open rule on its first visit. A return to it
      restores its own choices.
    - The store can also key the state by the variant set. A choice then holds
      on every move inside the set, also when the evidence changes tab.
    - State the rule in the protocol.
    - Cost: a package interface change, a new store slice, and changes in
      every evidence host and its tests.
- **Left out:**
  - Restart the cards on every render. It fails the goal, because it erases
    the reader's choices while the same page updates.
  - Remount the whole workspace on each move inside the set. It breaks the
    requirement of `docs/protocol/mokly-variant-navigation.md:37-41`, because
    the move then loses the compare mode and the comparisons.
- **Wider fix:** None, because the class is a gap in the spec, and the answer
  closes it in the protocol.
- **Previous examples:** The compare mode had the same question.
  `docs/protocol/mokly-variant-navigation.md:37-41` settles it: a move
  between the entries of one variant set keeps it.
- **Related:**
  - `plans/follow-ups/evidence-cards-keep-state-across-pages.md`: the same
    cause, for whole-document pages. Its option C, an identity prop with the
    routed entry's path, gives B here its identity. If the user chooses B,
    build it with that C. The page fix, its B, does not wait for this answer.
    C here is option E of that item.
  - `plans/follow-ups/changes-click-on-gated-set-untested.md`: the same
    `workspace.tsx`, whose lines 98-99 decide the tab here, and a shared fix.
    Its option B builds the first mounted harness of `ComponentWorkspace` on
    a variant set. The viewer test of each option here needs one too. Build
    one harness for both, such as one that starts from
    `renderPublicationShell`.
  - `plans/follow-ups/unmarked-lists-lose-list-role.md`: the same `FileList`.
    C here passes each card's open state through it, and D of that item grows
    the list component that it draws. Build C on that component. They do not
    conflict.
  - `plans/follow-ups/wrapping-parts-shared-component.md`: the same
    `file-card.tsx`. C here changes the disclosure of `FileCard`, and C of
    that item moves `Parts` out of the file. They do not conflict.
  - `plans/follow-ups/hidden-labels-copy-clipping-rule.md`: the same
    `file-card.tsx`. C here changes the disclosure of `FileCard`, and that
    item changes the class of the count label in `StyleCount`. They do not
    conflict.
  - `plans/follow-ups/evidence-type-in-package-sheet.md`: the same evidence
    hosts. C here changes each host, and C of that item changes the host
    sheets. They do not conflict.
  - [follow-up-text-errors-2026-12-08.md](./follow-up-text-errors-2026-12-08.md):
    it records text problems of this item that a later branch fixes. Neither
    item waits for the other.
  - [component-variants-copy-family-controls.md](./component-variants-copy-family-controls.md): a weak link, the same file at other lines. Its option C removes the parent lookup at `packages/viewer/src/catalogue/shell_model.ts:96-98`, beside lines 177-199 here. Neither item waits for the other.
- **Recommendation:** A. The workspace keeps its other state on a move inside
  a variant set, so the reader's choice holding there matches the rest of the
  workspace.
- **Action:** decide after merge, because no requirement covers the
  behaviour, and each option adds one to a protocol page.
