# Command palette

Status: Active. On branch `calummoore/command-palette-m3n4`, no pull request yet. The pull request that completes the work deletes this plan, as the `plans` skill says. Cal has not approved the plan yet. Milestone 1 also waits for pull request #707 and for decision 5. Milestone 2 waits for decision 6.

Cal asked for a command palette in the hosted viewer on 2026-12-03. Its look
is the switcher of the static prototype in `mokly-ai/mokly-site-redesign`
(`claude/canvas-viewer/js/overlays.js`, `bodies.switcher`, and
`css/switcher.css`), with tabs like the command palette of Conductor. Today
the hosted viewer has two overlays that list places: the switcher, which the
publication pill opens, and History. The package's search field filters the
catalogue rail, and `⌘K`, Ctrl+K and `/` move focus to it.

This change adds one cloud overlay, the command palette, with five tabs: All,
Branches, Screens, History and Actions. The pill opens it on Branches,
History opens it on History, and the search keys open it on All, also from a
canvas frame. It replaces the switcher and the history panel. The package's
search field stays the rail filter and loses its key cap. The package gains a
prop that hands its search keys to the host, and a pure export of its search
rule. The change adds no API change, no Rust change and no migration.

The change does not cover the local `mokly` dev server or the static build,
which keep today's search. Fit, zoom, the compare modes and change stepping
wait for a package command API, which Milestone 2 records as a follow-up
item.

Terms:

- **Palette:** the command palette, the new cloud overlay of the hosted
  viewer. Docs and code call it the command palette, because "palette" alone
  already names the colour palette of `@mokly/ui`.
- **Rail filter:** the package's **Search catalogue** field in the bar, which
  filters the catalogue tree.
- **Search keys:** `⌘K`, Ctrl+K and `/`, as
  [Shell design](../docs/protocol/mokly-shell-design.md#layout) and
  [Frame canvas input](../docs/protocol/mokly-frame-canvas-input.md#keys)
  define them.
- **Key footer and active row:** the strip "↑ ↓ Move", "↵ Open", "esc Close"
  at the end of a panel, and the row that ↵ opens. Pull request #707 adds
  both to the switcher.

Contract owners:

- [Viewer chrome](../docs/protocol/cloud/viewer-chrome.md), and the new page
  `docs/protocol/cloud/viewer-command-palette.md`.
- [Viewer compositions](../docs/protocol/cloud/folio-viewer.md), and the new
  page `docs/protocol/cloud/folio-viewer-command-palette.md`.
- [Viewer](../docs/protocol/cloud/viewer.md),
  [Viewer host](../docs/protocol/cloud/viewer-host.md) and
  [Viewer address state](../docs/protocol/cloud/viewer-address-state.md).
- [Product mockups: viewer](../docs/protocol/cloud/product-mockups-viewer.md)
  and [Product copy](../docs/protocol/cloud/product-copy.md).
- [Shell design](../docs/protocol/mokly-shell-design.md),
  [Embeddable viewer](../docs/protocol/mokly-viewer.md),
  [Viewer API](../docs/protocol/mokly-viewer-api.md) and
  [Frame canvas input](../docs/protocol/mokly-frame-canvas-input.md#keys).
- The [app README](../packages/app/README.md), the
  [mockups README](../docs/mockups/README.md), the
  [shell README](../packages/viewer/src/shell/README.md), the
  [viewer README](../packages/viewer/README.md) and the
  [UI README](../packages/ui/README.md).

Replaced ways. The search of 2026-12-04 that lists each consumer is in
`.context/command-palette/consumers.md`.

- The switcher panel → the Branches tab. Consumers: the pill and its focus
  return, More, the panel host, the stage cards that offer "Choose another
  branch", the switcher sources and tests, the drawing
  `product/viewer/switcher` with its parity owners and the browse flow, and
  the protocol pages, READMEs and follow-up items that name the publication
  switcher. Moved in Milestones 1, 2 and 5. Deleted in Milestone 5.
- The history panel → the History tab. Consumers: the same groups, with
  History's trigger and the drawing `product/viewer/history`. Moved in
  Milestones 1, 2 and 5. Deleted in Milestone 5.
- In the hosted viewer, the search keys that focus the rail filter → the
  hand-off to the palette. Consumers: the bar's key cap and its
  `aria-keyshortcuts`, the rooms and the switch width in `viewer-bar.css`
  and `bar-width.tsx`, the Mac window specs and their helper
  `widest-centre.ts`, and every ready viewer drawing. Moved in Milestones 1, 3
  and 9. The standalone shell and every host that does not take the keys keep
  the old way.

## Prerequisites

- [Pull request #707](https://github.com/mokly-ai/mokly/pull/707), branch
  `calummoore/switcher-key-footer-and-no-search-focus-em5e`, sub-workspace
  #525. It adds the active row (`packages/app/src/viewer/panels/active-row.ts`),
  the key footer claim `PanelKeys` in `packages/app/src/viewer/panel.tsx`, the
  footer styles `docs/mockups/styles/product/viewer-canvas-keys.css`, and the
  switcher search without a focus ring. The palette reuses each of them and
  copies none. Four questions of #707 are open with Cal: what a screen reader
  hears as the active row moves, the focus mark when no row is listed, the
  footer hints when no row is listed, and the merge itself. Each answer
  applies to the palette too.
- Under option B or D of decision 5, one more pull request merges into `main`
  before Milestone 1.

## Decisions

The options check of 2026-12-04 kept each answer of Cal. It added options to
decisions 2, 5 and 6, and it changed the recommendations of 5 and 6. Its
report is in `.context/command-palette/options-check-report.md`.

### Answered

1. **Who owns the palette. Cal, 2026-12-04: A, a cloud palette.**
   - Chosen: a new cloud panel in `packages/app` holds the five tabs, the
     prototype header and the key footer. Branches and History reuse the
     switcher and history reads. Screens lists entries from the index that the
     cloud already holds, and opens one through the URL selection that the
     cloud already controls. `@mokly/viewer` gains a documented prop that hands
     the search keys to the host, also when a canvas frame forwards them, and
     a pure export of its search rule. Two protocol sentences change:
     `viewer.md` says that the package owns search, and `viewer-chrome.md:182`
     says that the catalogue is not cloud navigation.
   - Reason: the cloud already owns every list but Screens, and it reaches the
     catalogue only through the index and the controlled selection.
   - Rejected: **B**, a public `@mokly/ui` palette component, because it goes
     against the app's Firna-first rule, and package styles are not a
     compatibility surface. **C**, a palette that the package owns with tabs
     from the host, because it needs a broad public API and two modal systems.
   - Left out: a cloud document listener for `⌘K`, because frames forward
     keys only to the package, and the host must not rely on package
     internals. A dropdown under the bar's field, because it fails the look.
   - Added by the check: these reasons cover a cloud listener in place of the
     prop. A cloud listener beside the prop, for keys outside the package's
     root, is option D of decision 6.
2. **What the bar's search does. Cal, 2026-12-04: A, keep the rail filter.**
   - Chosen: **Search catalogue** stays the tree filter. The search keys open
     the palette, also from frames. The field drops its `⌘K` key cap.
   - Reason: readers keep the hosted filter of the tree, and each key has one
     target.
   - Rejected: **B**, `/` keeps the field, because older published frames
     send `/`, `⌘K` and Ctrl+K as one value. **C**, a "Search ⌘K" button in
     place of the field, because it removes the hosted filter. **D**, two
     search controls: the rail filter beside a palette control. The study
     recorded no reason for D.
   - Left out: a key of its own for the palette, such as ⌘P, because frames
     forward only Escape, the zoom keys and the search keys, and ⌘P prints
     the page.
   - Added by the check: the root question is where the hosted tree filter
     lives, and what the bar's search and the search keys open. **E**, while
     a host takes the keys, the tree filter moves into the catalogue panel,
     and the bar's search becomes a control that opens All, with a true key
     cap and an accessible name for the keys. Cost: it changes the package's
     layout under a host, the shell design, the design mockups and the bar
     widths, and it hides the filter while the catalogue is closed. Effort:
     Large. Cal's answer stands. E is the one option that gives the keys a
     named control again.
3. **How the pill and History open. Cal, 2026-12-04: B, one overlay.**
   - Chosen: the pill opens the palette on Branches, and History opens it on
     History. The old `panel=switcher` and `panel=history` addresses open
     those tabs. This replaces the two panels on `origin/main`. Cal approved
     the replacement with this answer.
   - Reason: one overlay holds every list, and the existing triggers lead
     into it.
   - Rejected: **A**, keep both panels beside the palette. **C**, each
     trigger opens its tab without the tab strip.
   - Left out, added by the check: remove History's trigger, because Cal
     keeps History as a trigger, and it is a control on `origin/main`.
4. **The name of the catalogue tab. Cal, 2026-12-04: A, "Screens".**
   - Chosen: the tab lists screens, components, flows and Markdown documents,
     each with the icon of its kind.
   - Reason: readers call what they open screens, and "Catalogue" already
     names the package's rail.
   - Rejected: Specs, Mockups and Catalogue.
   - Left out, added by the check: Pages, because the tab lists no catalogue
     pages. Entries, because Product copy does not list "entry" as a product
     noun.

### Open

#### 5. The bar without the key cap in the drawings

- **Severity:** Medium. **Effort:** Small.
- **Source:** Design.
- **Category:** Process.
- **Location:** `packages/ui/src/top-bar/top-bar.tsx:200`,
  `docs/mockups/src/screens/product/viewer/published-viewer.tsx:191` and
  `docs/mockups/styles/product/viewer-bar.css:81-91`.
- **Background:** The ready viewer drawings render the real `@mokly/ui`
  `TopBar`. `TopBar` always draws the `⌘K` key cap, and an interactive bar
  names the keys through `aria-keyshortcuts`. No prop turns them off. The
  drawings and the app share the bar's rooms and its one switch width, and
  both include the cap. Decision 2 drops the cap in the hosted bar, and Cal's
  brief puts the bar without the cap in Milestone 1.
- **Problem:** The drawings cannot show the bar without the cap until
  `TopBar` has an option for it. That option is UI code. The `plans` skill
  keeps UI code out of the mockup milestone, puts all known mockup work in
  it, and completes the mockups before UI code begins. No option keeps all
  three rules.
- **Impact if no action:** Milestone 1 cannot draw the bar without the cap,
  or the plan breaks one of the three rules without Cal's word.
- **Root question:** How do the drawings show the hosted bar without the cap
  in Milestone 1, when they render the real package bar and share its widths
  with the app? The check added the widths.
- **Options:**
  - **A.** Milestone 1 adds the `TopBar` option, its unit test and its line
    in the UI README, as its one TODO that is not a drawing. Cost: the mockup
    milestone holds UI code. Effort: Small.
  - **B.** A small pull request into `main` adds the `TopBar` option before
    Milestone 1. Cost: UI code lands on `main` before Cal sees the drawings,
    and one more pull request to review. Effort: Small.
  - **C.** Milestone 1 draws the palette over today's bar. A second mockup
    milestone, directly after Milestone 3, removes the cap from the drawings.
    Cost: known mockup work leaves Milestone 1, and Cal reviews drawings
    twice. Effort: Medium.
  - **D.** Added by the check. Milestones 3 and 4, with the `TopBar` option
    and decision 6, become their own plan and pull request, which merges
    before Milestone 1. Cost: a second plan and review, and package code
    lands before Cal sees the drawings. Effort: Medium.
  - **E.** Added by the check. The shared `plans` skill gains a rule: when
    the drawings render a shipped part, the mockup milestone may add the
    smallest option of that part, with its unit test. A then keeps every
    rule. Cost: a change to the shared skills of `Firna-AI/skills`, which
    only Cal approves. Effort: Small.
- **Left out:** A cloud rule that hides the cap, because the package's styles
  are not a compatibility surface. A copy of the package bar in the drawings,
  because the drawings compose the package parts, and a copy drifts. An
  embedded bar that never draws the cap, because it hides a working shortcut
  in every host that keeps the keys.
- **Wider fix:** E. One rule settles the same conflict for each plan whose
  drawings render shipped parts.
- **Previous examples:** #714, commit `a1c740caa`, merged a plan whose first
  milestone held the package component together with the Canvas mockups that
  render it.
- **Related:** Decision 6. Both set the package's key behaviour, and
  Milestone 3 uses the `TopBar` option that this decision places. The widths
  change once, in Milestone 9, as the design calls say.
- **Recommendation:** A, in place of B. Every option breaks one rule of the
  `plans` skill, A is the smallest, and #714 used the same shape. E best
  protects later plans.
- **Action:** ask the user, because each option breaks a rule of the `plans`
  skill or changes that skill, and only Cal can approve either.

#### 6. Where the search keys open the palette

- **Severity:** Medium. **Likelihood:** Common. **Effort:** Medium.
- **Source:** Design.
- **Category:** Docs or spec.
- **Location:** `packages/viewer/src/shell/search_keys.ts:120-152`
  (`useSearchKeys`) and the cloud's skip link in
  `packages/app/src/screens/viewer/body.tsx:17-21`.
- **Terms:**
  - **Embedded root:** the element that holds a hosted viewer. Its keydown
    listener hears the keys of the viewer and of its slots.
- **Background:** An embedded viewer hears the search keys only on its root
  and from its frames, so that the host page keeps its own keys. The root has
  `tabIndex={-1}`, so a click inside the viewer focuses it. Until the reader
  clicks or moves focus into the viewer, focus is on the page body or on the
  cloud's skip link, outside the root. The package mounts only on a ready
  publication, and the palette also opens on a stage that shows a build, a
  failed publication or no publication.
- **Problem:** A key pressed outside the root, or on a stage without a
  catalogue, does not reach the package. The new prop has no rule for such a
  key.
- **Impact if no action:** `⌘K` right after the page loads, or on a stage
  without a catalogue, does nothing or opens the browser's own search.
- **Root question:** Where on the viewer page, and on which stages, do the
  search keys open the palette? The check added the stages.
- **Options:**
  - **A.** Keep the scope of today: the root and the frames. Cost: the keys
    do nothing until the reader enters the viewer, and nothing on a stage
    without a catalogue. Effort: Small.
  - **B.** While a host takes the keys, the package hears them on its whole
    document. Cost: a page with two viewers that both take the keys hears each
    key twice. The package cancels the browser's own `⌘K` on the whole page,
    also while another overlay ignores the key. A stage without a catalogue
    still has no keys. Effort: Small.
  - **C.** B, and the cloud hears the keys itself while no catalogue is
    mounted, with a key rule that the package exports. Cost: two listeners
    and an export. Effort: Medium.
  - **D.** Added by the check. The package keeps its scope, the root and the
    frames, and hands those keys to the host. The cloud hears every other key
    on its own document, with the key rule that the package exports. The
    root's listener runs first and cancels the key, and the rule ignores a
    cancelled key, so each key acts once. Cost: a public export, a second
    listener, and a rule that the cloud listens in the bubble phase. Effort:
    Medium.
- **Left out:** Focus that moves into the viewer on load, because the cloud's
  skip link stays first in the tab order, as
  `packages/app/src/_tests_/screen-policy.ts` checks.
- **Wider fix:** D. The package's root and the cloud's document use one
  exported rule, so a new stage or a new overlay needs no package change.
- **Previous examples:** The site's docs search opens on its keys on every
  docs page, as
  [Site docs layout](../docs/protocol/cloud/site-docs-layout.md) says.
- **Related:** Decision 5. Decision 1 left out a cloud listener in place of
  the prop. C and D add one beside the prop.
- **Recommendation:** D, in place of B. It covers the first key after a load
  and every stage, and the package keeps the scope that protects the keys of
  other hosts.
- **Action:** ask the user, because each option sets new behaviour at the
  package boundary, and C and D add a cloud listener, which decision 1 left
  out in another form.

## Design

The palette is a cloud overlay, as the projects and share panels are. Only
one overlay is open at a time.

- **Frame.** About 560px wide with a fixed height, centred over the scrim on
  desktop. On a phone it is the panel's bottom sheet at a fixed height. The
  header is the search field with an `esc` cap and a Close X. The mono
  uppercase tab strip follows it, with the selected tab on a filled
  background. Mono uppercase section labels group the rows. The key footer
  of #707 ends the desktop frame.
- **Rows.** A row has an icon or a status dot, a title, a mono meta line, and
  a right-aligned time, short SHA or key caps. The Current row is green, as
  the switcher's is. A row that leads somewhere is one link. An action row is
  one button. The panel rows of `panel-rows.tsx` draw them.
- **All.** With an empty field: the current reference, the changed screens
  and the first actions. While the reader types: the best rows of each tab.
- **Branches.** The switcher's rows and reads: branches with the default
  first, then pull requests, with the 1,000-row cap and its notice.
- **Screens.** The current screens, components, flows and documents of the
  index, with their variants, in catalogue order. A row is a link to the
  address of its entry.
- **History.** The publications and builds of the current reference, newest
  first, from `listHistory`.
- **Actions.** Switch project, View latest, open the pull request on GitHub,
  Share, Copy link, Set up publishing, Theme, Settings, Docs, Changelog and
  Sign out. Then the selection that the host drives: All or Changes, the
  viewport and the preview scheme.
- **Package.** A prop of `MoklyViewer` hands the search keys to the host. While
  a host takes them, the field draws no key cap and names no keys, and each
  key that the package hands over loses its default action. Decision 6 sets
  where the keys reach the package. `@mokly/viewer/data` exports the search
  rule.

### Design calls of the study

Cal, 2026-12-04. Change one only with a reason in this plan.

- The Actions tab lists only what the cloud can run through a documented
  API, the list under **Actions** above. Reason: the host must not rely on
  package internals. Fit, zoom, the compare modes and change stepping wait
  for a package command API, which a follow-up item records.
- The key footer is hidden on the phone sheet. Reason: a touch reader has no
  keys.
- The field keeps focus. ↑ and ↓ move the active row and wrap, ↵ opens it,
  and Esc closes. Tab reaches the tab strip, where ← and → switch tabs.
  Reason: the reader types and moves without leaving the field, as in the
  switcher of #707, and the strip keeps the usual tab keys.
- About 560px wide, with a fixed height. Reason: the field never moves when
  the tab changes or rows load.
- All with an empty field and while typing, as **All** above says. Reason:
  the common places need no typing, and one query searches every list.
- Each tab has a `panel` value. A tab switch replaces the history entry.
  Reason: a copied address opens the same tab, and one Back closes the
  palette, as for every overlay.
- Branches keeps the 1,000-row cap and its notice. Reason: the reads stay the
  same. A search past the cap is
  [its own item](./follow-ups/reference-search-stops-at-the-cap.md).
- The local `mokly` dev server keeps today's search. Reason: the task covers
  the hosted viewer only.

### My design calls

2026-12-04.

- **`panel` values.** `all`, `switcher` for Branches, `screens`, `history`
  and `actions`. `projects` and `share` stay. Reason: the two tabs that
  replace panels keep their values, so old addresses and the stage cards keep
  working with no alias. The other choice, `branches` with `switcher` as an
  alias, names the tab but keeps a converter.
- **Which tab opens.** The search keys open All. Reason: All is the one tab
  that searches every list.
- **The keys while open.** `⌘K` and Ctrl+K close an open palette, on any tab.
  `/` moves focus to the field from elsewhere in the palette, such as the tab
  strip or a row, and types `/` in the field. While another overlay or a menu
  is open, the keys do nothing. Reason: the prototype's key also closes its
  overlay, `/` is the search key and the field is the palette's search, and
  the settings dialog guards unsaved work.
- **One field.** Every tab shares the field, and its text stays when the tab
  changes. The text stays out of the address. Reason: the reader compares
  tabs for one query, and typed text would add history entries.
- **The active row on open.** The Current row on Branches, the current
  publication on History, and the first row elsewhere. Reason: #707 starts
  the switcher on Current.
- **Focus return.** To the trigger that opened the palette, whatever tab
  shows at the close. After a key opened it, to the element that held focus,
  as the shared modal does. Reason: the overlay rule of
  [Viewer chrome](../docs/protocol/cloud/viewer-chrome.md#slot-inventory).
- **What Screens lists.** Catalogue pages and removed entries stay out.
  Reason: decision 4 names four kinds, and a removed entry has no current
  screen. The package's Changes rail still lists it.
- **Opening a screen.** The address of the chosen entry replaces the
  palette's history entry, so the palette closes and one Back returns to the
  screen before, with the palette closed. A click on the rail still replaces
  the current entry, as every package proposal does under
  [Viewer address state](../docs/protocol/cloud/viewer-address-state.md#panels-settings-and-history).
  Reason: a row of the palette is a deliberate move, as a Branches row is,
  which the router pushes.
- **All while typing.** At most five rows of each tab, in tab order. A tab
  without a match has no section. Rows keep their tab's order. Reason: the
  rows stay predictable, and the tab shows the rest.
- **When an action shows.** View latest with a newer publication. The pull
  request for a pull request's publication. Set up publishing for
  administrators. Changes for a publication with a comparison. The preview
  scheme where the package draws its own switch. Share and Copy link for a
  ready publication. Reason: each row copies the rule of the control that
  runs the same action today.
- **Copy link.** It copies the link that Share would copy for the current
  selection, under the request rule of `share-state.ts`. The palette
  requests the link when a tab that lists Copy link opens. Until the link
  arrives, the row waits. After the copy, the palette closes and a toast
  confirms it. Reason: one Share rule, and a browser can refuse a clipboard
  write that follows a request.
- **Switch project and Share.** Each opens its panel in place of the palette
  and replaces the history entry. Reason: one overlay at a time.
- **The phone.** The pill and History in More open the palette. More gains
  no row, and the field takes no focus on open. Reason: every action already
  has a phone control, and #707 keeps the on-screen keyboard closed.
- **The search export.** It takes the index, the search text and the view,
  and returns the entries that the rail keeps, in catalogue order. Reason:
  the changed screens and the Screens tab then use the package's own search
  and Changes rules, not a copy.
- **The shared widths.** The bar's rooms and its one switch width in
  `viewer-bar.css` include the cap, and the app and the drawings share them.
  Milestone 1 keeps them, and Milestone 9 measures them again when the app
  drops its cap. Reason: one switch width serves the app and the drawings,
  and the app keeps its cap until Milestone 9. The drawings only gain room
  until then.
- **New pages.** The requirements go to
  `docs/protocol/cloud/viewer-command-palette.md`, and the composition to
  `docs/protocol/cloud/folio-viewer-command-palette.md`, because
  `folio-viewer.md` has 250 lines. The search field rules move from
  `mokly-shell-design.md`, which has 250 lines, to a page of their own with
  the hand-off rule.

### Known limits

- `refOf` in `packages/app/src/viewer/resolution.ts:157` names the head branch
  of a pull request's publication, so a publication opened by its own link
  marks the branch row Current, never the pull request row. Branches and the
  current row of All inherit this. The fix is outside this plan. On
  2026-12-04 no follow-up item covers it, so Milestone 2 adds one.
- Once the cap goes, no control in the hosted bar names the search keys,
  also to assistive technology. The field cannot keep its
  `aria-keyshortcuts`, because the keys no longer move focus to it. Cal
  rejected both controls that would name them, 2C and 2D. Only the check's
  option 2E gives the keys a named control again.
- The answers to the open questions of #707 apply to the palette.
- Three open items touch the palette. Their answers apply to it:
  [the capped list drawing](./follow-ups/switcher-truncated-list-lacks-mockup.md),
  [Set up publishing on a refused plan](./follow-ups/switcher-offers-setup-on-private-free.md),
  and [panels that grow while lists load](./follow-ups/viewer-panels-grow-when-lists-load.md).
  The fixed height answers the third for the two replaced panels. It stays
  open for projects and Share.
- For the review focus: the palette is a cloud overlay that a slot control or
  the package's hand-off opens, as the panels are. Screens is a flat list
  over the index that the cloud already reads, with the package's own search
  rule. It draws no tree, and the package keeps Browse and Changes.

## Milestone 1: Mockups

Tags: mockup

Depends on: Cal's approval of this plan; pull request #707 merged into `main`, and `main` merged into this branch, for its key footer styles and active row; decision 5, and under its option B or D, that pull request merged into `main` and `main` merged into this branch.

Draw the palette on each tab and state, on desktop in light and dark and on
the phone sheet. Draw the bar without the `⌘K` cap. Replace the switcher and
history drawings.

- [ ] Check `@firna/ui` for the tab strip first, then
      `packages/app/src/components` and `docs/mockups/src/components`, as the
      app README says. Register a new component only when none fits, in both
      places.
- [ ] Draw the palette frame from the panel frame and the panel rows: the
      header field with its `esc` cap and Close, the tab strip, the mono
      section labels, and the key footer with #707's
      `viewer-canvas-keys.css`. Copy no rule of #707.
- [ ] Add `product/viewer/command-palette` with All as its canonical screen,
      and one child page for each other tab. Each page draws its canonical,
      empty, loading and error states, five at most.
  - [ ] Branches takes the place of `product/viewer/switcher`, with its
        `no-branches` variant. History takes the place of
        `product/viewer/history`.
  - [ ] All draws the empty field and a typed query.
  - [ ] Screens draws each of the four kinds, and its states while no
        catalogue is mounted and after the index read failed.
  - [ ] Actions draws the Copy link wait, its toast and its failure.
- [ ] Move the browse flow and every drawing that opens the switcher or
      History to the palette.
- [ ] Draw the ready viewer bar without the `⌘K` cap, with the `TopBar`
      option of decision 5. Under its option A, this milestone adds the
      option, its unit test and its line in the UI README. Keep the shared
      widths of `viewer-bar.css`.
- [ ] Give each palette page a parity owner with `pending` set to the app
      file that Milestone 5, 6, 7 or 8 adds. Delete the owners and situations
      of the two replaced drawings.
- [ ] Write each text against Product copy: placeholders, labels, states and
      the toast.
- [ ] Check the tab strip and the rows at 320px with 200% text, and that the
      field stays still when the tab changes.
- [ ] Run `npm run build`, then `npm run mockups:build`,
      `npm run mockups:check`, `npm run mockups:test` and
      `npm run mockups:typecheck`. Smoke-test the changed pages through
      `npm run mockups:serve`. Save the captures under
      `.context/command-palette/`.
- [ ] Update the Key Code of the mockups README.
- [ ] Update the design and the TODOs of this plan for each problem that the
      mockups show.

## Milestone 2: Documentation and protocol

Depends on: 1; decision 6.

State the requirements and the decisions in force for the milestones that
follow. Two sentences of decision 1 change, and the other pages follow from
decisions 2 and 3.

- [ ] Add `docs/protocol/cloud/viewer-command-palette.md`: the triggers, the
      tabs and their rows, what each row opens, the keys, the focus return,
      the `panel` values and the states. Link it from Viewer chrome.
- [ ] Add `docs/protocol/cloud/folio-viewer-command-palette.md`, the
      composition, and link it from Viewer compositions.
- [ ] `viewer.md`: the package owns the rail filter, and the palette searches
      the cloud's lists and the index.
- [ ] `viewer-chrome.md`: the sentence at line 182 on cloud navigation, the
      rows of the pill and History in the slot table, the rule that each
      panel trigger opens one overlay, and the drawings' `⌘K` hint.
- [ ] `folio-viewer.md`: the bar is no longer the only cloud navigation, the
      field draws no hint, and **Panel** and **Publication row** name the
      tabs, not the switcher. Keep the page within its cap.
- [ ] `viewer-address-state.md`: the `panel` values and the tab switch.
- [ ] `viewer-host.md`: the host takes the package's search keys.
- [ ] `product-mockups-viewer.md`: the inventory rows and the bar without the
      hint.
- [ ] Rename the overlays on every other page that names the publication
      switcher or the history panel. Run the wider search of
      `.context/command-palette/consumers.md` again first. It found 21 pages
      under `docs/` and in the READMEs, some of which mean the project
      switcher, which stays.
- [ ] `mokly-frame-canvas-input.md`: a forwarded `search` goes to the host
      while the host takes the keys.
- [ ] `mokly-viewer-api.md` declares the new prop. Move the search field
      rules out of `mokly-shell-design.md` to their own page, with the
      hand-off and the scope of decision 6. `mokly-viewer.md` adds the search
      rule to the `./data` exports. Split a page that passes 250 lines.
- [ ] Give each changed page a status line that links the milestone that
      builds its behaviour.
- [ ] Add a follow-up item for the `refOf` limit, and one for the package
      command API of the Actions tab. Update each item that names the
      publication switcher, the history panel or a changed section. The wider
      search of `.context/command-palette/consumers.md` found 22 candidates.
      Run the fresh check of new items that the `plans` skill gives.
- [ ] Run `npm run format:check` and
      `npm test -- tests/markdown_links.test.ts`.

## Milestone 3: Package hands the search keys to the host

Depends on: 2; decision 5.

- [ ] Write the tests first, beside
      `packages/viewer/tests/canvas_shell_keys.test.tsx`. With the prop, the
      three keys and a frame's forwarded `search` call it, lose their default
      action and leave the field unfocused. The field draws no cap and names
      no keys. Without the prop, nothing changes. Cover the scope of
      decision 6. See each test fail.
- [ ] Add the prop to `MoklyViewer`, and give `TopBar` the option of
      decision 5 while a host takes the keys.
- [ ] Under option C or D of decision 6, export the key rule of
      `search_keys.ts` for the host, with its test.
- [ ] Update the shell, viewer and UI READMEs.
- [ ] Run `cargo xtask mokly-fixtures`, and commit its output when it
      changes.
- [ ] Run the targeted tests of `AGENTS.md`.

## Milestone 4: Package exports the search rule

Depends on: 2.

- [ ] Write the tests first. The export keeps exactly the entries that the
      rail keeps, for a title, a folder title, a story name, a tag term and
      the Changes view. See each test fail.
- [ ] Add the export to `@mokly/viewer/data`, built on `search_query.ts`, so
      the rail and the export share one rule.
- [ ] Update the viewer and shell READMEs.
- [ ] Run the targeted tests of `AGENTS.md`.

## Milestone 5: App palette with Branches and History

Tags: ui

Depends on: 1, 2; pull request #707 merged into `main`.

The palette replaces the switcher and the history panel. It reuses
`useActiveRow`, `rowKeyAction`, `PanelKeys` and the field of #707.

- [ ] Write the tests first. Logic: the `panel` values parse, and a tab switch
      replaces the history entry. Browser: the pill opens Branches on
      Current, and History opens History. Tab reaches the tab strip, and ←
      and → switch tabs. ↑ and ↓ wrap, ↵ opens, Esc closes, one Back closes,
      and focus returns to the trigger. Run each new browser test 10 times.
- [ ] Build the palette frame on `ViewerPanel`, with the header field, the
      tab strip and the key footer. `ViewerPanel` caps its width at 480px and
      sets no fixed height (`panel.tsx:100`), so give it the palette's size.
- [ ] Move the switcher body to Branches and the history body to History.
- [ ] Move every consumer: the pill, History, More, the stage cards, the
      focus return and the panel host. Delete the two panels and each part
      that only they used.
- [ ] Move the tests of the two panels to the tabs, with every assertion,
      `switcher-keys.spec.ts` of #707 included.
- [ ] Switch the parity owners of Branches and History from `pending` to
      `files`.
- [ ] Update the app README. Narrow the status lines that link this
      milestone.
- [ ] Run `npm run typecheck`, `npm run test:logic` and the changed browser
      specs of `@mokly-cloud/app`.

## Milestone 6: App Screens tab

Tags: ui

Depends on: 4, 5.

- [ ] Write the tests first. Logic: the rows come from the index through the
      package's export, with each kind's icon. A row links to the address of
      its entry. The states while no catalogue is mounted, while the index
      loads and after it failed. Browser: a chosen screen opens, and Back
      returns to the screen before it.
- [ ] Build the tab. Switch its parity owner to `files`.
- [ ] Update the app README and the status lines.
- [ ] Run the tests of the app.

## Milestone 7: App Actions tab

Tags: ui

Depends on: 5.

- [ ] Write the tests first. Logic: when each action shows, and the selection
      that each selection action writes. Browser: Copy link copies the Share
      link and shows the toast, and Switch project opens the projects panel
      in place of the palette.
- [ ] Build the tab. Copy link uses `shareLinkState`.
- [ ] Switch its parity owner to `files`. Update the app README and the
      status lines.
- [ ] Run the tests of the app.

## Milestone 8: App All tab

Tags: ui

Depends on: 5, 6, 7.

- [ ] Write the tests first. Logic: the rows of an empty field, and the best
      rows of each tab for a query. Browser: ↵ after a query opens the first
      row.
- [ ] Build the tab. Switch its parity owner to `files`.
- [ ] Update the app README and the status lines.
- [ ] Run the tests of the app.

## Milestone 9: App keys open the palette, and the bar drops its cap

Tags: ui

Depends on: 3, 8.

- [ ] Write the tests first. Browser: `⌘K` and Ctrl+K open All from the bar,
      the canvas and a frame. `/` does so outside a text field. `⌘K` closes
      an open palette. The keys do nothing while another overlay is open.
      The scope of decision 6 holds. The bar draws no cap.
- [ ] Pass the hand-off prop in `published.web.tsx`. Under option C or D of
      decision 6, add the cloud's document listener with the package's key
      rule.
- [ ] Measure the rooms and the switch width of `viewer-bar.css` again
      without the cap. Update `bar-width.tsx`, and the Mac window specs and
      `widest-centre.ts`, which name the `⌘K` and `Ctrl K` searches. Rebuild
      the drawings, and check them at the new width.
- [ ] Update the app README. Remove the status lines that link this
      milestone.
- [ ] Run the tests of the app and of `cloud-desktop`.

## Milestone 10: Verification, commit, review, and pull request

Depends on: every other milestone

- [ ] Run the targeted tests and the complete gate, `cargo xtask check`.
- [ ] Smoke-test each trigger, tab and key in `npm run dev:cloud`, on desktop
      and at 390px. Save the captures under `.context/command-palette/`.
- [ ] Commit with Conventional Commits and push the branch.
- [ ] Review the complete local diff against `origin/main` with the
      `implementation-review` skill after the push. Report the findings,
      then apply the fix rule: fix the `fix now` findings, record follow-up
      items under `plans/follow-ups/` for the rest, re-review once, and
      report.
- [ ] Delete this plan when the `plans` skill says, under "Deleting the
      plan".
- [ ] Open the pull request. Its description gives the decisions and the
      design calls of this plan with their dates, a permalink to this plan,
      and the follow-up items that the change adds.

## Post-merge follow-up (non-blocking)

- [ ] After the deploy, press `⌘K` in the hosted viewer before any click and
      from a frame, and check each tab against the drawings.
