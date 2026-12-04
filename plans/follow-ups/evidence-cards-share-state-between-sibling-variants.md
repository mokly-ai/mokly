# Sibling variants share the evidence cards' state

- **Severity:** Medium. **Effort:** Small. **Confidence:** High. **Harder later:** No.
- **Kind:** Needs decision.
- **Added:** 2026-12-04, from the branch
  `calummoore/expandable-file-cards-in-comparison-ngb7`, review round 1: a
  problem inside the scope that the finding check of finding 1 found.
- **Location:**
  - `packages/viewer/src/shell/workspace_entry.ts:33-44`, `workspaceKey` and
    its comment, which give a component variant its parent's workspace.
  - `packages/viewer/src/shell/views.tsx:144`, where `ShellMain` keys the
    workspace with `workspaceKey`.
  - `packages/viewer/src/shell/public_workspace.ts:131` and
    `packages/viewer/src/shell/workspace_evidence.tsx:123-124`, where each
    variant's file list comes from its own views.
  - `packages/viewer/src/shell/data_requests.ts:73`, where opening a variant
    set loads the detail of every sibling.
  - `packages/ui/src/comparison-evidence/evidence-files.tsx:64`, where
    `FileList` keys the item of each file by the file's path, and
    `packages/ui/src/comparison-evidence/file-card.tsx:90`, where `FileCard`
    renders `<details open={open}>`.
  - `docs/protocol/mokly-css-evidence-shell.md:45-51`, the open rule, in the
    Shell Presentation section.
  - `docs/protocol/mokly-variant-navigation.md:36-40`, what a move between the
    entries of one variant set keeps.
- **Reason:** No requirement says whether a reader's toggle holds between
  sibling variants, and each option sets one.

- **Source:** Review.
- **Category:** Docs or spec.
- **Terms:**
  - **File card:** One file of the comparison evidence. `FileCard` draws a
    file with outcomes as a native `details` disclosure that opens and closes.
  - **Open rule:** The start state of the file cards. One stylesheet with
    outcomes starts open. With several, every card starts closed.
  - **Variant set:** A component and its saved variants, which one workspace
    shows as rows on the canvas. Each variant is an entry with its own page.
  - **Sibling variants:** Two variants of one component in one variant set.
- **Background:**
  - Cal decided on 2026-12-03 that the comparison evidence draws each file as
    a card that opens and closes, with the open rule.
    `docs/protocol/mokly-css-evidence-shell.md:45-51` states the open rule.
    It says nothing about a move between two entries that share a workspace.
  - `packages/ui/README.md:207-211` says that a reader's choice holds while
    the evidence stays mounted.
  - `workspaceKey` gives a component variant its parent's key, and
    `ShellMain` keys the workspace with it. So a move between sibling
    variants keeps the workspace mounted, its evidence included. The comment
    at `workspace_entry.ts:33-37` says that moving between siblings keeps the
    workspace state.
  - `docs/protocol/mokly-variant-navigation.md:36-40` says that a move between
    the entries of one variant set keeps the selected compare mode. It also
    keeps each compared row's comparison, pending work, and presented
    documents, because the canvas keeps the same rows.
  - Each variant's file list comes from its own views. Opening a variant set
    loads the detail of every sibling, so the next variant's files are ready
    when the reader moves.
  - `FileList` keys each file's item by its path, and React writes the `open`
    attribute only when the prop changes.
  - On 2026-12-04 the branch that found this item recorded the same cause for
    pages in `plans/follow-ups/evidence-cards-keep-state-across-pages.md`.
    There the open rule settles the answer, because no rule keeps any state
    from one page to the next. Between siblings, the workspace keeps its
    state, so two rules meet.
- **Problem:** A reader moves to a sibling variant. A card whose file both
  variants list keeps the reader's toggle, also on a first visit. The open
  rule applies again only when the list changes between one stylesheet with
  outcomes and several. No requirement says whether this is right.
- **Screenshot:** None, because no browser ran when the branch recorded this
  item. A picture would box a closed card of a sibling variant whose list
  holds one stylesheet. The reader closed that file's card on the first
  variant.
- **Impact if no action:** The behaviour stays without a requirement. A later
  change can turn it either way, and no test or doc says which way is right.
- **Root question:** When a reader moves to a sibling variant, which open or
  closed state should each of its file cards show?
- **Options:**
  - **A.** Keep the shared state. A card whose file both variants list keeps
    the reader's toggle, and the other cards follow the open rule. Effort:
    Small.
    - State the rule in the Shell Presentation section of
      `docs/protocol/mokly-css-evidence-shell.md`, beside the open rule. This
      is a requirement change.
    - Add a viewer test that pins the rule with a mounted render, such as
      `renderInShell` at `packages/viewer/tests/canvas_frame_fixture.tsx:116`.
    - The code does not change.
  - **B.** Restart the cards for each variant, so each variant starts with the
    open rule. Effort: Small.
    - It needs the identity of the routed variant. Give the evidence a key in
      the workspace container, or use the identity prop of option C of
      `plans/follow-ups/evidence-cards-keep-state-across-pages.md`.
    - State the rule in the protocol, and add the same kind of viewer test.
    - Cost: a viewer change, and the reader's choice is lost on each move.
  - **C.** Remember each variant's own choices. Effort: Medium.
    - Keep the open state per entry and per file in the shell store, as
      option E of the page item does.
    - Each variant starts with the open rule on its first visit. A return to
      it restores its own choices.
    - State the rule in the protocol.
    - Cost: a package interface change, a new store slice, and changes in
      every evidence host and its tests.
- **Left out:**
  - Restart the cards on every render. It fails the goal, because it erases
    the reader's choices while the same variant updates.
  - Remount the whole workspace for each variant. It breaks the requirement
    of `docs/protocol/mokly-variant-navigation.md:36-40`, because the move
    then loses the compare mode and the comparisons.
- **Wider fix:** None, because the class is a gap in the spec, and the answer
  closes it in the protocol.
- **Previous examples:** The compare mode had the same question.
  `docs/protocol/mokly-variant-navigation.md:36-40` settles it: a move
  between the entries of one variant set keeps it.
- **Related:**
  - `plans/follow-ups/evidence-cards-keep-state-across-pages.md`: the same
    cause, for pages. Its option C, an identity prop, gives B here its
    identity. If the user chooses B, build it with that C. The page fix, its
    B, does not wait for this answer.
- **Recommendation:** A. The workspace keeps its other state between siblings,
  so the reader's choice holding there matches the rest of the workspace.
- **Action:** ask the user, because no requirement covers the behaviour, and
  each option sets one.
