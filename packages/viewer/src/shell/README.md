# Shared Browse shell

Status: Some host content cleanup errors reach `CatalogueBoundary` as catalogue failures. The host content cleanup item (`plans/follow-ups/host-content-cleanup-errors.md`) owns that fix. In a controlled embedded root, a panel press whose route the host does not install keeps its record, so a later history step or frame link that installs the same route can still pan the canvas, until the press record item (`plans/follow-ups/sheet-pan-press-record-outlives-requests.md`) ends the record with its request.

Serve, the static build, and React hosts render this same tree in the
browser.

## Branch name

The exported navigation fallback retains the known branch name.
The [presentation contract](../../../../docs/protocol/mokly-css-evidence-presentation.md#details-copy)
keeps the sentence during loading; an index without a `base` omits it.

## Scope

`comparison_selection.ts`
uses each side's original path for comparison pane URLs, including moved variants.
`catalogue.ts` keeps each paired current entry's branch-point path in
`previousPaths`, read from the index's `previousPath`. No shell module
reads those pairs, follows a `variantOf`, or case-folds a path itself:
reference and parent resolution follow the
[branch-point lookup contract](../../../../docs/protocol/mokly-branch-point-lookup.md)
through one lookup.
`nav_moves.ts`
records that path on each row; under Changes a moved row reads
`<label> · Moved` in place of the changed mark, and under All it carries the
mark only when `materialChangedEntries` lists it. The Browse tab's Details rows add
a `Moved from` row after Source and a screen's Address, and the comparison
details name the previous path as the earlier side. A pure move is in Changes without changing, so workspace
statuses count material changes only and keep it Unmodified: the projection
sets `materialEntries` from each entry's `changes.kind`. The same lookup
contract owns
counterparts for workspace inputs, variants and nested component instances.

`catalogue_branch_point.ts` implements that pure lookup beside `createCatalogue`.
`branchPoints(catalogue)` is its one construction point: it indexes a catalogue
generation on first use and returns the same lookup while that index stays
installed, including when held details change. `resolve` requires an explicit before/after side and kind.
`parent` gives an eligible parent of a resolved variant or a stored title
without a link, and `parentOf` locates a current entry or removed record first.
`removedVariants(parent)` lists the removed variants whose parent resolves to
that entry, in record order. `previousPath` gives only accepted move pairs.
Results retain current entries or complete removed records. The lookup pairs
no counterparts: the entry detail already carries the paired input changes. Usage
links, the Browse tab's Variants, removed tree rows, workspace keys, the breadcrumbs
of the Path row, the Details rows and the public workspace all use it.
[`branch_point_guard.test.ts`](../../../../tests/branch_point_guard.test.ts)
fails when a shell or viewer module outside the lookup reads `previousPaths`,
follows a `variantOf`, or case-folds a path.

These React components are the Browse shell tree: catalogue, stages,
navigation and the right panel. The tree renders only in the browser:
`src/browser.tsx` mounts the standalone shell into the stub that Serve and
`build` deliver, and React hosts render it inside `MoklyViewer`, with
host-owned slots as ordinary children. The
[viewer contract](../../../../docs/protocol/mokly-viewer-shell-state.md#shell-tree-and-state)
defines the tree and its state model, and the
[shell delivery contract](../../../../docs/protocol/mokly-shell-delivery.md)
the data it reads.

`nav.tsx` reads the store and renders the catalogue column with
`@mokly/ui/catalogue-navigation`, whose tree `@mokly/ui/catalogue-tree` draws
from plain records: `nav_rows.ts` builds the sections and the folder groups,
which the package draws as native `<details>` that only browse, and
`nav_leaf_rows.ts` the leaves: links carrying their
entry-kind glyph. The tree lists no variants, so a screen or component's row
stands for them: it is the current row while one of them shows, it carries
their changed mark, and it stays visible while one of them matches. `nav_filter.ts` builds the All and Changes filter and the status
line. The package records interactive folder and section choices during
summary activation, before queued toggle events, and reports each through
`onDisclosure`. Search therefore receives the last choice as its pre-filter
baseline. Non-interactive summaries retain native behavior.
`nav_tree.ts` lists a folder's own page as the folder's first child row. A
document, page, or use case is labelled `Overview` when its title is the
folder's title. A screen or component keeps its own title. A row node keeps its
variants for marks, search, and the change order, but draws none. A deleted
variant joins the variants of the current parent the lookup resolves,
including a moved or case-renamed parent. `nav_removed_variants.ts` records actual attachment before
removing the row from flat fallback, so a former parent that is now a variant
or another kind cannot make its historical child disappear and every removed
entry remains represented once. A removed page or document is a flat row.
Only Changes shows removed rows of any kind; All and search hide them. Current
section nodes keep the tree's order. Flat removed rows keep `removedEntries` order,
with each removed parent's variants directly after it, under the
[serialization contract](../../../../docs/protocol/mokly-catalogue-serialization.md#canonical-bytes).
Specs and Components keep independent section roots even when they reuse the
same folder paths. `filterHierarchy` prunes each section to its own kinds and
keeps the order of the rows it shows.
`search_query.ts` implements the single [search rule](../../../../docs/protocol/mokly-folders.md#titles),
using resolved titles from `registry/folder_titles.ts`. Row visibility
and route reveals use that shared query and row, and
`nav_rows.ts` counts each folder's child rows with the same visibility.
`home_summary.ts` uses each index entry array's length and a type-checked label
for every entry kind. The [shell layout contract](../../../../docs/protocol/mokly-shell-design.md#layout)
owns both rules.
`crumbs.ts` derives breadcrumbs from the same tree: a folder with its own page
links to it, a visible folder without one becomes a button that
`nav_reveal.ts` resolves to the disclosures exposing that folder, and the
store's `revealFolder` opens them, clears only a hiding filter, opens the
catalogue's sheet in the compact layout, and asks `nav_scroll.ts` to focus
the folder row.
`nav_scroll.ts` also scrolls the catalogue to the row of a new route. While the
catalogue hides, such as in a closed sheet, that scroll waits until it shows,
and a folder reveal takes its place. Both scroll through `scroll_within.ts`,
which moves the catalogue's scroller only, so the host's page stays in place.
An embedded reveal proposes the cleared query as a whole; `nav_scroll.ts`
keeps the reveal pending until the host commits a selection that shows the
row, and gives up when a commit leaves it hidden. A new route ends a reveal
that still waits.
`disclosure_keys.ts` derives section-scoped folder disclosure keys by matching
fixed prefixes and complete paths; display labels never enter a key. It rejects
empty path segments and every earlier key form on restore.
`disclosure_storage.ts` owns the v4 map codec and its storage key; the
stored preferences the browser entry reads and the shell store share its
validation. Earlier storage versions are never read, translated, or removed.
`routes.ts` resolves URL paths to current or retained catalogue records;
`target.ts` wraps a found entry as a route target without an extra routing
filter. The [folder contract](../../../../docs/protocol/mokly-folders.md)
owns the shared folder ordering and identity used by this shell.
`@mokly/ui/catalogue-tree` names the changed mark's class, attribute and
wording, so every rendered row uses the same presentation contract, and its
stylesheet draws the mark from `data-changed` and `data-changed-variants`
alone. `nav_model.ts` applies search and Changes
visibility to parents and their variant children. A row under Changes opens
its own entry with the sticky view axes, as under All, so a click under
Changes never changes the Browse tab's selection.
`inspect_variants.ts` marks each changed variant in the Browse tab's Variants list
and names each removed one `{title} · Removed`. The shared typed query
parser applies each valid viewport or scheme independently and ignores invalid
or repeated values; the embedded host and standalone router consume the same
route result. `details_rows.tsx` holds the Tags row of the entry's
Details rows, and `@mokly/ui/metadata-row` draws it.

`view_marks.ts` is the shared vocabulary for per-view change evidence: the two
axes that name a view, the reader labels of the schemes, the wording of the change marks,
and the id of the Appearance's mark; each toggle of the Frames filter names
its own wording's id. `frames_filter.ts` holds the Frames choice of the screens
and the rule that marks a toggle while it hides a changed view. Its viewport
toggles show the selection's viewport: `framesChoice` reads them from it, and
the store's `toggleFrame` turns a toggle change into the next viewport through
`toggledFilter`, as one selection change that a controlled host hears as a
proposal. A link that names one viewport, such as an Affected link,
therefore turns the other viewport
toggle off, and the wide canvas shows that viewport's column alone; turning
the other toggle on brings the second column back. Its scheme toggles are one
choice of the shell, the state's `frames`, which in-shell navigation keeps
and a full page load turns both on. A use case keeps its own choice in
`use_case_choice.ts`.
`workspace_views.ts` resolves the views that the filter shows on the wide
canvas, or the compact layout's picked frame, to the views actually shown,
including Dark-to-Light fallback, and carries the matching status,
comparison eligibility, and evidence provenance as one decision.
`inspect_frames.tsx` passes the marks, their ids, and their wording to
`@mokly/ui/frames-filter` at each render, so navigation and controlled-host
updates cannot leave stale indicators.
`public_workspace_views.ts` derives the changed views themselves from
the published catalogue's ready per-view comparisons. Workspace data keys
those lists by component variant path or screen path, and
`workspace_views_data.ts` reads the list of the shown selection, so every
reader selects the evidence that belongs to the preview;
`@mokly/ui/change-mark` draws the dot and clips its wording.
The parallel `viewStates` map keeps each ready view's axes and index
`comparison`, including `kind` and `eligible`, in index order under the same
key. A missing key means per-view status is
unknown. `workspace_views.ts` resolves documents actually displayed after
Light fallback. `view_status.ts` returns status, eligibility, and evidence
provenance together. It combines the shown comparisons in Changed, Added,
Removed, Unmodified order and uses the chosen comparison's eligibility.
Missing or partial matching evidence retains the selected entry's fallback
status and eligibility. `publicWorkspace` sets
`affectedComparison` when the routed entry's detail marks it
comparison-eligible and names the changed components that affect it, in or out
of Changes. `workspace_views.ts` then keeps the comparison eligible for each
shown view that reads Unmodified while its usage holds one of those
components, so a pure move, a component variant, and an entry whose other
views changed compare as an affected-only entry does.
`workspace_context.tsx` owns one routed workspace and the views that it
shows. `workspace.tsx` consumes that shared resolution on every change of the
Frames choice, the selection's viewport and scheme, a component variant, or
the evidence, and passes the effective scheme to the comparison
presentation.
The comparison holds one generation for each row that it demands, under the
[selected comparisons contract](../../../../docs/protocol/mokly-selected-comparisons.md):
each row of the shown frames that `useComparison` receives, a screen or one
row of a component's variant set, or without frames the routed entry's row
alone. `workspace.tsx` passes the canvas's frames that compare. A removed
component or variant has no live frames, so it passes none, and the removed
row compares alone. `comparisonFrames` in `comparison_eligible_frames.ts`
gives the shown frames whose rows compare under the
[screen controls](../../../../docs/protocol/mokly-changes-controls.md#screen-controls):
the row's shown views are eligible, or a shown view that reads Unmodified uses
a changed component that the row's own detail names. `comparisonOffered` in the
same file gates the compare modes, and so the Changes section of a screen or a
component, and the route's comparison intent: a variant set with live
frames offers them while one of its shown rows compares, whichever row the
route names, and a screen, or a removed component or variant, while its
routed views are eligible. A row that does not compare keeps its live frames
while a mode shows. `comparison_presentation.ts`
turns the frames into the demand, with one key for each row: each row with the
axes of its frames. Without frames, the routed row is keyed on the selection's
axes. `comparison_request.ts` establishes one row's generation root: a pinned
catalogue's advertised root without a request, or the root that Serve's
selection endpoint redirects to. The standalone shell renews it with HEAD.
An embedded live viewer requests it and renews it with GET through the host
transport when supplied.
`comparison_context.tsx` supplies the read environment to the shared snapshot
loader. The embedded environment resolves the host transport for each read.
Replacing the transport keeps the environment, pending work and accepted
presentations in place.
`comparison_row_lifecycle.ts` runs each demanded row on its own. A row without
a generation gets one request, a loaded row whose key changes renews first,
and a key change while the row's work runs keeps that work, whose completion
applies the row's latest key. In a static build, the rows that start together
share one deployment check (`comparison_deployment_check.ts`). A row that
leaves the demand aborts its work and keeps its generation, which renews when
the row returns. A failed row keeps its failure for its key while the other
rows continue; `retry` requests one row again, the routed row by default, and
`refresh` every demanded row. `comparison_row_snapshot.ts` shows the demanded
rows to the controller, for the demand of each render: `generations`, by
entry id, with the rows that still load and the rows that failed, keeps its
identity while nothing in it changes, and the presentation follows the latest
mode and axes once every demanded row has settled. A row whose key a render
changes reads as loading in that render, so no document of its new frames
loads before its renewal. `use_comparison_documents.ts` presents and aborts
each row's documents on its own, starts nothing new for a row that renews,
reads a failed row's failure, and keeps the accepted presentations while
`generations` is absent, as each tab but the Browse tab makes it, so a return
shows the mode with no new load. A failed row shows the comparison failure with
Try again on its own frames while the other rows compare; Current remains
available. Every failed comparison uses the details sentence "The comparison is
unavailable.". The shell never shows server or browser error text there.
`use_comparison.ts` owns the chosen comparison mode through
`comparison_mode.tsx`, which gives host inspection the mode that
the canvas shows: the chosen mode while Browse is the selected tab, and
Current while another tab is. Component sibling navigation keeps that owner
mounted. The workspace reads the same shown mode, so Props and highlighting
are read-only only while a compare shows.
`views.tsx` keys the workspace with `workspaceIdentity`. Every current
screen shares one key, so the workspace, its stage and each frame cell stay
mounted between two screens, and the old `<iframe>` does not move.
`frame_elements.ts` gives the handoff: the new page loads in a new `<iframe>`,
and the old one stays only as a picture until the new page paints. A component keys with `workspaceKey`, the parent
the lookup resolves, so a removed variant of a moved or case-renamed parent
opens in its siblings' workspace and keeps their mode, and every row's
generation. A removed entry keys with its own path. The state of one entry
resets by `workspaceKey`, its owner, in the render of the switch:
`entry_owner.ts` gives `useOwnedState`, `useOwnedReducer` and
`useOwnerChange`, and `EntryOwnerContext` gives the owner to the stage. A
setter of an earlier owner changes nothing, so late work of the old entry
never reaches the new one. The entry bar, the overlay and the right panel
take the owner in their keys. `workspace_preview.tsx` puts the stage in
`ComparisonCanvas` for every live entry, also in a catalogue without
comparisons, where the wrapper takes no focus and shows nothing, so the
stage keeps its place in the tree. The mode owner uses `workspaceKey` and
also includes the index revision, so a publication returns an
active comparison to Current. Current, a new owner, a new comparison
environment and unmount cancel every row, and a late response changes nothing.
`comparison_intent.ts` applies a route's comparison intent once. The store
counts route installations and keeps the installed route's intent; the
routed workspace settles it when `comparisonEligibilityKnown` first reports
final eligibility, and only while the workspace offers its compare modes it
opens Side by side and selects the Browse tab, where the canvas shows that
mode. Otherwise the intent leaves the selected tab as it is. A
publication keeps the count, so it cannot reopen the comparison, and the mode
owner never reads the address.

Every element of the shell is a `@mokly/ui` component under
`packages/ui/src`: props in, callbacks out, no store. Each module here that
renders is a container. It reads the store, the contexts, and the frames, and
it renders package components with props and callbacks, as `appearance.tsx`
reads the identifier and workspace contexts and renders
`@mokly/ui/appearance-selector`. `top_bar.tsx` and `nav.tsx` render the top
bar and the catalogue navigation the same way, and `head.tsx` gives a view's
title and folder crumbs. `tags.tsx` renders the search field's tag picker
with `@mokly/ui/tag-picker` and each tag chip of the Details rows with
`@mokly/ui/tag-chip`. `right_panel.tsx` renders the right panel's tabs with
`@mokly/ui/panel-tabs`. `workspace_browse.tsx`, `workspace_inspect.tsx`,
`target_panel.tsx`, `inspect_head.tsx`, and `inspect_head_rows.tsx` render the
Browse tab and Inspect with `@mokly/ui/inspect-panel`,
`@mokly/ui/metadata-row`, and `@mokly/ui/inspect-selection`, and
`inspect_frames.tsx` renders `@mokly/ui/frames-filter`. `workspace_inspect.tsx`
renders Inspect's split and `workspace_layers.tsx` its Layers tree with
`@mokly/ui/layers-tree`.
`selection_overlay.tsx` draws the canvas selection and the hover outline
with `@mokly/ui/canvas-selection`, and `workspace_selection_view.tsx` the
compact layout's pill with `@mokly/ui/selection-pill`. `views.tsx` and
`workspace.tsx` render the status beside a title with
`@mokly/ui/change-status`. The Props tab of Inspect's Selection and the Browse
tab's Changes section and Used by render `@mokly/ui/prop-field`,
`@mokly/ui/controls-panel`, `@mokly/ui/props-panel`, `@mokly/ui/usage-list`,
and `@mokly/ui/comparison-evidence`, from records
that their containers build, and the preview shows the status of an edit's
render with `@mokly/ui/edit-status`. The controls' wording of
`component_controls_copy.ts` reaches them as props. The preview's containers
render `@mokly/ui/canvas-stage`, `@mokly/ui/canvas-frame`,
`@mokly/ui/canvas-missing-view`, `@mokly/ui/canvas-state`,
`@mokly/ui/canvas-previous-version`, `@mokly/ui/preview-frame`,
`@mokly/ui/preview-state`,
`@mokly/ui/canvas-comparison`, `@mokly/ui/swipe-divider`,
`@mokly/ui/comparison-stage`, `@mokly/ui/comparison-pane`,
and `@mokly/ui/empty-state`. Each `<iframe>` element
is `PreviewIframe` of `@mokly/ui/preview-frame`: a container passes its `ref`,
its `src` or `srcDoc`, its `sandbox`, its `key`, and its data attributes, and it keeps the
mount hooks, the sources, the read-only guard, and the scroll controllers.
`views.tsx` renders the main
region of `@mokly/ui/shell-layout`, `workspace.tsx` lays out the workspace
with `@mokly/ui/workspace-layout`, and `embedded_viewer.tsx` lays out an
embedded root and its host slots with `@mokly/ui/embedded-layout`, which
places each slot's content and never reads it. `embedded_viewer.tsx` gives
the `changesStart` content to the right panel through the provider of
`changes_start.tsx`, and the Changes section places it. It gives the `statusEnd`
content to the head that names the entry through the provider of
`status_end.tsx`: the section's head of `canvas_stage.tsx` places it on a wide
canvas, and the entry bar of `entry_bar.tsx` in the compact layout, so one
head holds it at a time. It gives the host's tabs
to the right panel and the dock through the provider of `host_tab.tsx`, and
the right panel places each tab's content; the standalone shell has
no slots. `useHostProps` of `catalogue_boundary.tsx` keeps the first host tab
of each `id` that no shell tab has, and `useLeftOutWarnings` of
`host_tab.tsx` writes the console warning for each `id` that it leaves out. `right_panel.tsx` renders
the right panel with `@mokly/ui/floating-panel`, and `sheets.tsx` the compact
layout's dock with `@mokly/ui/canvas-dock`, and the catalogue's sheet state
that both roots pass to their layout, and the views render the compact layout's entry bar
with `@mokly/ui/entry-bar`. The standalone shell's root
and the loading, failure, and version states of both roots render
`@mokly/ui/shell-layout`, and the highlight labels of the workspace and of a
host's inspection render `@mokly/ui/highlight-label`.
`catalogue_boundary.tsx` wraps the ready shell of both roots. A document of the
supported version that the shell cannot render, an entry detail included,
moves the root to its failure state with Try again. A detail file that
`decodeEntryDetail` refuses with `DetailPositionError` fails only the route
that requested it. A value that host code
throws passes on to the host. Both
inspection layers
draw one `@mokly/ui/highlight-mask` over each highlighted frame from the same
boundary snapshot as their labels, for same-origin and cross-origin frames.
The mask clips to the visible frame. Each mask, through
`frame_inspection_mask.ts`, leaves the areas of the marks of the canvas
selection and of the hover outline clear of its scrim, so their outlines,
handles, and tags read as the canvas draws them.
A local ESLint rule
rejects every intrinsic JSX element in `packages/viewer/src`, so a container
renders only package components, fragments, providers, and portals. Text
that the shell derives from catalogue data stays here and reaches the
components as props, such as the sentences of `entry_wording.ts` and the
change-mark wording of `view_marks.ts`. The design library and the
artboards of the [design mockups](../../../../docs/design/README.md) render
the same package sources, so a change to a package component also changes its
design mockups.

The shell holds no style rule. `@mokly/ui/styles.css` holds every rule of the
shell, in the cascade order that `packages/ui/src/styles.css` lists: the
theme, the shared controls, the components, then the layout and its
responsive rules. The viewer build writes the standalone `shell.css` and the
embedded `styles.css` from that stylesheet and the `@font-face` rules of the
shell fonts, Geist and Geist Mono.

The theme gives the stub's document class the Auto appearance before the
bundle runs. The standalone shell sets its appearance, scheme, and state marks
on its own root, as an embedded root does, and never on `body`. The appearance
state also supplies the appearance on `<html>`, so the stub page around the
shell takes the same appearance as the root. The
embedded stylesheet uses packaged relative font URLs and keeps the
fallbacks that let a host's accent value inherit. It needs no `@scope` block,
because no package rule reaches the host page or host slot content. The
standalone shell keeps the original font paths.

`catalogue.ts` indexes the generated records of `ShellCatalogueReadModel`.
Its `entries` holds current records, and `removedEntries` holds `ShellRemovedEntry`
records. Its `byPath` index contains both sets, whose paths are unique across them.
An explicit snapshot selects its exact removed record. `createCatalogue` builds
these lookups, tags, Dark availability, and accepted move pairs. A publication
reuses the lookups when the projected records and the tree stay the same.
`registry/catalogue_hierarchy.ts` reads the index `tree` for folders, titles,
hidden flags, and ancestor titles. `filterHierarchy` derives and orders each
navigation section. The catalogue's `publicModel` joins held details separately.
A detail commit replaces that model and retains the index lookups and sections.
`tag_selection.ts` captures the open picker before a tag changes the search state.
A tag of the Browse tab's Details rows then returns focus to the toggle in its own
shell. Picker
chips keep the focus return of `@mokly/ui/tag-picker`.

`store.tsx` and the focused `store_*` modules own the shared route,
selection, disclosure, sheet, right panel tab and Frames choice state. Every
container
renders under `ShellStoreProvider` and reads that state through
`useShellStore`, also in tests. `store_browser.ts`
owns standalone history, whose addresses name the selection's viewport while
it is not Both. Each navigation's destination address names the kept
viewport, and a viewport that the reader
chooses on the shown entry replaces the `viewport` query of the current
history entry. An address without `viewport` shows Both, so Back, Forward
and a page load show the viewport that their address names.
`store_browser_urls.ts` holds these address rules. `store_host.ts` owns host
selection commits.
`store_routes.ts` installs each route's display for both roots.
`store_interactions.ts` binds both roots to clicks. It dismisses
the tag picker on an outside click, including a click outside an embedded
root. It returns picker focus only when the panel held focus.
`shell_key_bindings.ts` binds the [shell keys](../../../../docs/protocol/mokly-shell-keys.md)
to the document of a standalone shell or to the embedded root. `shell_keys.ts`
routes shell and frame keydowns through the same table. It also routes the
six fixed values from earlier frame probes. `host_keys.ts` checks and adds
the embedded viewer's host commands. The key matcher and the rules for
text fields and activation controls come from `@mokly/frame/internal`.
`shell_frame_keys.ts` derives the frame key list from the current commands,
the switch and the host's tabs. `shell_key_sheet.tsx` holds the
[key sheet](../../../../docs/protocol/mokly-shell-key-sheet.md) and the
Single-key shortcuts switch. The standalone shell stores the switch as
`mokly:single-key-shortcuts` in the origin's storage. `embedded_key_state.ts`
keeps the embedded switch for the viewer's mount and applies the host's
values. `ShellKeysProvider` gives the key routes the current commands,
switch value, and open state of the sheet. While the sheet is open, no other
key of the shell acts. `shell_key_sheet_rows.ts` builds the sheet's groups,
including Project for host commands and Appearance only in a standalone
shell. `useShellKeyHints` gives each part the `KeyHints` of its shell
controls, and `useSingleKeys` gives the catalogue search the switch, so its search
field names `/` only while `/` acts. The shell's Escape command, in
`shell_key_bindings.ts`, also hides the shown key tooltip, so an Escape that
a canvas frame forwards hides it too. `switch_preference.ts` holds the stored and in-memory choices
that the switch and Scroll together share.
`shell_pane_focus.ts` moves focus among the catalogue, main region and right
panel through the shell's refs. The catalogue registers its own entry steps.
The Frames filter, Appearance, right panel strip, comparison controls
and Inspect Layers tree register their commands where they handle input.
`useSearchShortcut` makes the toggle's tooltip name `⌘K` on Apple's platforms
and `Ctrl K` on the others. The field's hint and the key caps use the same platform.
`nav_search.tsx` builds the search record of `@mokly/ui/catalogue-navigation`
from the store. For a search key it focuses the field at once, or opens the
search first and focuses the field in the render that shows it, because a
hidden field takes no focus. `store_search.ts` owns the search actions: the
open state, the query, the tag picker and a tag's term. Opening the search in
the compact layout opens the catalogue's sheet, and closing it clears the
query. The state keeps `searchOpen`, and `searchShown` of `store_state.ts`
shows the field also while a query filters the catalogue. Each action commits
its query before its other state, because an uncontrolled embedded root
replaces its whole state when it commits a selection.
`nav_search.tsx` registers Search with the shared key table, and gives it
the host's `onSearchKey` from `search_key_host.ts` when present. Its
Escape handler lets a host pick or an open tag picker take the key first.
`routes.ts`,
`nav_model.ts`, `search_query.ts` and `entry_wording.ts` are deterministic
helpers. `selection.ts` owns selection changes and query equality.
`store_browser_actions.ts` owns standalone link navigation, and
`store_browser_urls.ts` owns provider-normalized URL policy. Frame documents
remain static while `frame_event_router.tsx` routes authenticated logical-link
events from visible sessions in the owning `frame_registry.tsx`. It opens the
URL of an external-link event in a new tab through the store's `openExternal`,
and a catalogue link's new tab through `openFrame`, only while the browser
reports a recent reader action. `store_host_tabs.ts` holds both tab actions of
the embedded viewer.
`frame_mount_hook.ts` and `frame_session_usage.ts` retain mount-scoped usage
adoption, including the mainline race fix when mounting finishes after a newer
usage revision arrives. An unavailable
frame destination changes only an uncontrolled or standalone display;
controlled viewers report the frame error and wait for host-owned selection.

`data_controller.ts` owns one shell root's data outside React: the installed
index, the detail files whose fences accepted them, with their decoded
entries, the publications of the event stream, and the live descriptor.
Static sources also check the deployment file during navigation. `data_requests.ts` lists the detail files a route
renders from. A current route requests the family file of its entry by the
parent's path, so a variant and its parent share one request. That file holds
every current saved variant of the set, whose rows the canvas shows with their
usage. A removed route requests the entry's historical file by its path and
snapshot. A use case also requests the family file of each distinct step
screen. `data_loading.ts` loads
each file under the fences of the
[shell delivery contract](../../../../docs/protocol/mokly-shell-delivery.md#fetch-and-fences),
decodes it after its fence accepts it, and loads a publication refresh;
`data_refresh.ts` runs one such refresh at a time for the controller and keeps
the route whose refresh failed. `data_detail_loader.ts` keeps each failed load
with the id of its file, and forgets it when the installed index names another
file. `held_details.ts` in `../catalogue` holds each
accepted file with its decoded entries by path.
`data_commit.ts` adopts a new index and its details as one snapshot and
rebinds the route and the disclosures to it;
`data_store.ts` binds the controller to the store. A new `source` of
`ShellStoreProvider` gets its own controller over the new index and the
details that `sourceDetails` gives, and `shellStateForSource` of
`data_commit.ts` rebinds the kept state to its catalogue, so the shell keeps
its tree and its state across a change of source. Only the controller of the
installed source changes the shell: `data_store_host.ts` drops what an older
controller answers. `data_context.tsx`
exposes the routed delivery, the route-detail reload action, and the live render
capability. A failed live removed-preview renewal
uses that action to discard the held detail and request it under the same
fences. The catalogue keeps its index lookups while the detail loads. The
stage of `stages.tsx` draws the section from the index at once, under the
[section rules](../../../../docs/protocol/mokly-shell-canvas-stage.md#section),
and its frames mount beside the routed details, because a frame's address
needs only the entry's path, viewport and scheme. A frame mounts with
pending usage, and the detail then adds its usage to the mounted frame
through the adapter's `updateUsage`, without a reload of the `<iframe>`. Only
a failed detail replaces the section: `stage_delivery.tsx` shows the
unavailable state with retry, which `@mokly/ui/preview-state` draws. The
`checking` delivery of `data_requests.ts` holds the frames while a static
catalogue checks its deployment before a screen uses a family file that
arrived with another entry, and the `replaced` delivery holds them too.
`framesWait` names both: `useLoadSource` of `frame_source_hook.ts` then starts
no new load. A frame keeps the page of the same entry that it loads or shows,
with that page's identity and usage. It drops a page of another entry at the
switch, so that page's session ends at the click, as at a switch with no
wait, and the frame has no page until the wait ends. It drops a page of
another source in the same way. A host pick that starts
during the check waits for the destination's frames, under its claim. A
detail that only loads holds no frame. `useMountedShellFrame`
reports a frame's status only for the element whose mount started, by its
source and its generation, so the first commit of a switch or of a new
element already holds the frame as `loading`, and no ready state, usage or
event of the old page counts for the new one. `frame_late.ts` decides when a canvas frame is late, under
the [late frame rule](../../../../docs/protocol/mokly-shell-device-chrome.md#canvas-frames):
`useFrameLate` starts a timer of `LATE_FRAME_DELAY_MS` when the frame's page
stops being ready or the frame starts to wait, starts it again at each switch
to another document, keeps it when a new element loads the same document,
and ends the late state at once when the page is ready, fails, or the frame
unmounts. A frame that
shows an earlier page, in the same `<iframe>` or as a picture, is late over
that page; other frames show the note alone. Each shown late frame counts in the
`LateFrames` of its `canvas_stage.tsx`, which gives the canvas its one
status. The live, step and reading frames are late frames. A removed
entry's frames and the frames of a comparison stand on the canvas only
after their documents arrived, under their own loading states, so they have
no late state. The Browse tab's head of `inspect_head.tsx` shows
the title and the Details rows of the index at once, and it reads the routed
delivery with `useRouteDelivery()`: until every route detail arrives, its
description's place holds `Loading description…`, or after a failure
`Description couldn’t be loaded.` with Try again. A route without details,
such as a removed entry without a comparison generation, shows no such line. A use case
shows the unavailable state, also after a failed publication refresh, only
after each of its details has arrived, failed, or been replaced, because a
detail that still loads can show another deployment. Until then the section
stays, while an embedded host still hears of each failure at once. A
detail of
another deployment is not a failed load: the controller stops every load,
ends the live connection as a disconnect does, and ignores later failures,
the source reports the change once, and a route that
still waits has the `replaced` delivery. Its stage keeps the frames that it
shows, and its other frames wait, until the new data arrives, from the
standalone shell's full page load or from the `index` that an embedded host
supplies. The element generation of `frame_source_hook.ts` advances
when a frame's `documentKey` changes from one key to another at the same
source, so a publication reloads only the frames whose document changed, and
the first key, which the detail brings to a mounted frame, reloads nothing.
It also advances at a switch between two screens, when the frame's `page`,
the screen whose page it loads, changes while the frame has an element, also
during a deployment check, when the next source is not known yet. The new
element then loads the new page behind the old one, under the
[loading rule](../../../../docs/protocol/mokly-shell-device-chrome.md#canvas-frames).
It advances too when the frame registry of another source replaces the
frame's registry, so the frame opens a new element on that source's origin.
`useFrameElements` of `frame_elements.ts` keeps one record for each element
number with the state of its load: loading, ready, painted, or failed.
`useLivePaint` of `frame_paint.ts` marks the live element painted two
animation frames after its session is ready, and each new mount of the
element sets it back to loading.
The old element stays as a picture, which `canvas_live_frame.tsx` renders
with the `picture` prop of `@mokly/ui/preview-frame`, until the live element
has painted. It keeps a picture only of a page that the canvas showed after the
page painted: each render marks the record of a painted live page `seen`
when the last render showed the frame with no picture over it. A new mount
clears the mark, unless the mount keeps the document, as a same-origin mount
of another fragment does. So a page that loaded in a frame that the Frames
filter or the compact layout hid never becomes a picture before the frame
shows it. At a
second switch before the new page paints, that page goes and the earlier
picture stays. A failed, outdated or unavailable page, and a frame that the
canvas leaves out, drop the picture at once. A new element for the
destination of a switch, such as at a publication of a new document key,
keeps the picture until the destination paints. A load of the shown screen
shows no picture: a live edit or a fragment keeps the element, and a
publication reload of the screen takes a new element at once. Saved component view records
supplied by prop controls keep the `documentKey` that the entry detail holds
for their view. Only a temporary render URL bypasses that key.
`useFrameOpening` of the same module gives each new element the `src` and the
sandbox of its adapter's `opening`, under the
[opening rules](../../../../docs/protocol/mokly-frame-mount-lifecycle.md#opening).

A canvas frame of a screen can load the next screen behind its live page,
under the [standby contract](../../../../docs/protocol/mokly-shell-standby.md).
`standby_intent.ts` reads an intent at the shell's root: a pointer or focus
that rests 100 ms on a link, or a press. It asks the store's `linkRoute` for
the route, which the click rules of `store_browser_actions.ts` and
`store_host_routes.ts` give, so an intent and a click agree on the target.
`standby_request.ts` turns that route into a request, and the one
`StandbyOwner` of `standby_owner.ts`, which `standby_context.tsx` gives to
the shell, holds the screen that waits, its 30 seconds, each load again for
another `detailId`, and each end. Each screen records the deployment and the
frame registry of its intent, and a frame of another one loads no standby.
While another deployment has replaced the catalogue, `standby_context.tsx`
gives the frames and the links no owner, and ends the owner's screen. A frame
loads a standby only when the canvas shows its match after the click:
`canvasFrames` of `workspace_canvas.ts`, the canvas's own calculation, reads
the selection that the link gives under the navigation's rule.
`frame_elements.ts` numbers the elements of a frame of `stage_frame.tsx`:
the standby's element takes a number above every number that the frame
gave, and at each switch to its page and address the live number and record
become the standby's, so React keeps the element, its page, and its paint.
While a picture lies over a page that loads, the frame starts no standby, so
a frame holds at most two documents. A check that finds another deployment
ends a standby that no session took. Only an element whose page the reader
saw becomes a picture, so a standby
that painted behind the cover never does. The frame mounts its standby only
while it renders the standby or its live element takes it, so a switch that
does not take the standby ends its mount. A standby that fails ends in its
frame only, and the frame remembers its key and loads that standby no more.
`frame_standby.ts` mounts the standby's page with pending usage and no
session, and `frame_standby_record.ts` holds that mount until the switch.
`frame_mount_hook.ts` then takes the mount, its receiver, and its opening,
registers the session, and sends the usage. A standby that has painted
shows with no picture; one that still loads goes on behind the picture. A
released standby reports nothing, so the late end of a cancelled mount
leaves the standby that replaced it. `canvas_live_frame.tsx` renders the
standby with the `standby` prop of `@mokly/ui/preview-frame`.

A canvas frame of a live view runs its
[live screen](../../../../docs/protocol/mokly-live-screens.md) in the Browse
tab with no compare. `live_screens.ts` holds the `ShellLiveScreens` of the
frame registry: the delivery of live frames, which is the shell's own adapter
when it has an `opening`, or else a `postMessageAdapter` of Serve's
[live port](../../../../docs/protocol/mokly-serve-live-port.md) at the page's
loopback host name, and the frames whose live screen did not start, by
document key, with `retry`. `runsLive` of `live_screen_frame.ts` is the one
rule that decides which frame runs live, and `useLiveScreens` gives each frame
of `stage_frame.tsx` its live document, or `pending` until the first live
descriptor installs or its load fails, which `data_descriptor.ts` records as
`settled`. An embedded shell with a same-origin adapter, and a page on
another host name, never wait and run no live frame. Each live document opens in its own element, with the live opening,
because a frame takes its origin and its sandbox at its first load, so a
change to the static document of Inspect and back keeps the old element as a
picture, as a switch does. A standby of a live view opens live too.
`live_screen_start.ts` starts the frame once for each mount when its session
is ready and the canvas shows it, measures a component frame again after
`ready`, and records each failure, after which the frame opens its static
document.

A use case stands on the canvas at every width, under the
[use-case rule](../../../../docs/protocol/mokly-shell-canvas-stage.md#use-case)
of the canvas stage contract: `stages.tsx` routes it to
`canvas_use_case.tsx`, which gives `canvas_stage.tsx` one section with a block
of step frames for each step in one row. `canvas_use_case_frames.ts` holds the
step frames in step order: each step shows its screen's views of the use
case's own Frames choice, Desktop beside Mobile and Light above Dark.
`use_case_choice.ts` holds that choice, apart from a screen's frames and from
the selection's preview scheme. It opens on Desktop and Light at and above the
layout breakpoint, and on Mobile and Light below it. A step whose screen has no
dark view of a viewport shows its Light view once, and under Dark alone its
label says so. The compact frame picker lists a frame as `{number} · {title}`,
and adds its view while the choice shows several. While a step shows several
frames, `useCaseBlocks` gives the section one group for each step, whose
`CanvasStepHead` names the step, and each frame is named by its view. The plan
marks the views that the choice leaves out hidden. The stage mounts a frame when
its view first shows, and keeps it mounted while the filter hides it.
`canvas_use_case_frame.tsx` mounts each step frame with the mount hook of
`stage_frame.tsx` under the step's own frame identity, so instance events and
markers carry the step's index, and only the first step's frame opens at the
route's fragment. The step's link, which opens its screen, has the accessible
name `{step title}, {screen title} screen`. In the compact layout the canvas
shows one step frame at a time: `canvas_use_case_pick.ts` keeps the pick of
the target view, the first step's frame when a use case opens, and stays on
the picked step when the filter turns the picked view off. The view that it
moves to is then the pick. The entry
bar's picker lists the step frames and names the use case's status. The other
step frames stay mounted out of the section. A host's element pick offers the
elements of each step frame, which lists the layers of its own page, so
`canvas_use_case.tsx` finds each step frame's session with
`useFrameSessions` and draws the pick's hover outline of `use_canvas_hover.ts`
on the step frame under the pointer. A use case has no Inspect, so its canvas
draws no selection. `use_case_inspection.ts` runs Highlight components of
`workspace_inspection.tsx` on the shown step frames, without a label handler.
A page has no view to highlight, so the highlight hears no frame there.

`layout_breakpoint.ts` holds the layout breakpoint of the
[canvas frames contract](../../../../docs/protocol/mokly-shell-device-chrome.md#responsive-behavior)
as one media query, narrower than 900px, which every shell and viewer rule and script
reads, so the floating panels, their sheets, the dock and the entry bar
switch at the same width. It also holds the 1180px panel step, below which
the floating panels narrow. The `@mokly/ui` stylesheets cannot import these
queries, so they repeat them, and the viewer's
[styles test](../../tests/styles.test.ts) holds them to these.

Both roots draw the Canvas layout: the standalone shell and an embedded root
pass `useCanvasLayoutParts` of `sheets.tsx` to their layout, the catalogue's
sheet, the dock and the catalogue's width. The store holds the open sheet,
one at a time, and whether it is expanded; a navigation closes the
catalogue's sheet and keeps the right panel's sheet while an entry shows,
and a sheet's close control returns focus to the dock's control that opens
it. The catalogue's width is the reader's choice or the starting width of
`canvas_layout.ts`, 252px or 224px below the panel step, and a double click
on the separator forgets the choice. The right panel's width of
`panel_resize.ts` works in the same way, from 312px or 284px, and
`store_panel_width.ts` keeps it as `store_inspect_split.ts` keeps the split
below. `usePanelBounds` of `nav_resize.ts` bounds both reader-chosen widths to half the
shell. The store also holds Inspect's split,
the share of the panel's body that the Layers tree may take, which
`store_inspect_split.ts` keeps in the same way: a standalone shell stores it
for its origin, `standalone/preferences.ts` reads it before the first render,
a double click on the Layers separator forgets it, and an embedded root keeps
it in its state while it stays mounted. `nav.tsx` passes the index's `base` to
the catalogue's foot. A target view puts its tabs in the right panel of
`right_panel.tsx`: Browse always, Inspect where the entry has something to
inspect, and the host's tabs last where an embedded host gives them, in that
order. The Browse tab of `workspace_browse.tsx` shows the entry: the head, the
Changes section of `changes_section.tsx`, Variants, Frames, and Used by.
Inspect of `workspace_inspect.tsx` shows the Layers tree of
`workspace_layers.tsx` at its top and, under the tree's separator, the details,
which scroll apart from it. Selection fills the details.
`workspace_inspect.tsx` keeps its chosen icon tab, Detail or Props, and gives a
selected frame the edit form of `workspace_props.tsx` on Props and the count of
its components on Detail. A selected component takes the form of
`component_instance_controls.tsx` in Serve, and the list of its props
elsewhere. A page, a Markdown document, a use case, and a removed screen's
previous version have no Inspect. `target_panel.tsx` gives a page, a document,
and a use case, also a removed one, the Browse tab, with the Changes section of
a page that lists changed files or of a use case with changed steps, and
`workspace_panel.tsx` gives a removed screen's previous version the Browse tab
without that section. A full page load selects the Browse tab, and a route that
names an instance selects Inspect, on the first route and on each navigation.
Any other navigation keeps the selected tab, and an entry without it shows the
Browse tab. The panel records the tab that it shows in the store, and the dock names
that tab. The panel's tab is a shell tab's name or a host tab's `id`, which the
host hears as it is. Each host tab's body is a `hostTab`
container of `PanelHostTabBody`, which the shell registers as a host slot by
the tab's `id`, and the dock names the current host tab by its icon and
label. Every tab, also a host tab, keeps the reader's width and the resize
separator, so a change of tab never changes the panel's width. Each host
tab follows Inspect's canvas rules where
the entry has Inspect, through `tabCanvasMode` of `canvas_modes.ts`, so the
panel asks the frames for their elements and their Inspect state while it
shows. While the panel's sheet shows a host tab, `usePanelSheet` of
`sheets.tsx` gives the sheet that tab's `sheetHeight` each time that height
starts to apply or changes, and each time that tab becomes current, also
from another host tab, and the reader's drag and a sheet pan's lowering hold
between these. The handle's `showPanel` of `viewer/host_bridge_handle.ts` opens the
panel's sheet in the compact layout, which `inCompactLayout` of
`canvas_layout.ts` reads, while an entry shows, and `hidePanel` closes it.
Its `showFrame` goes through `frame_chooser.ts`, where the shown entry's view
registers how it shows one of its frames: `workspace_picks.ts` for a screen or
a component, and `views.tsx` for a use case.
The store keeps the tab with `store_panel_tab.ts`: a host that passes
`panelTab` hears each choice of the reader and keeps the tab, and otherwise
the store selects it and reports each change. `comparison_canvas.tsx` draws the
compare on the canvas. The dock's Fit refits the canvas that `canvas_stage.tsx`
registers in `root_context.tsx` while it shows, also during a compare, and it
hides while the state of a comparison covers the canvas. `root_context.tsx`
also keeps the latest view of the routed entry's canvas and that entry's path,
because the canvas unmounts while the next entry loads. `canvas_stage.tsx`
offers that view as the canvas's kept view only to another entry, so the next
entry of the same layout keeps it and the same entry's Frames filter still
refits.

On a phone, `use_sheet_pan.ts` pans the compact canvas above the panel sheet
for a selection that the reader makes in the open sheet, or over which the
reader opens it, in the Browse tab and in Inspect, as the
[compact layout](../../../../docs/protocol/mokly-shell-device-chrome.md#compact-layout)
says. `workspace_selection_view.tsx` requests the pan from the sheet's own
controls: a set's own example row in Variants, a row of Inspect's Layers
tree, through `workspace_layers_input.ts`, and the chip in Selection that
names a selected element's holding component. A press on a link in the right panel, such as a saved
variant's row in Variants or a Used by link, records its route in the
shell root's `ShellElements` (`pressRoute`, from the click handlers of both
roots), and the installation of that route requests the pan of the
selection that the route names. When the pressed route already shows, such
as the Variants row of the page that shows, no installation follows, so the
press requests the pan at once. A history step is no press, so it pans
nothing. The hook also requests the pan whenever the panel sheet opens over
a drawn selection, from the pill or the dock, so no opener needs its own
call; a compare draws no selection, so it takes none. A request lowers an
expanded sheet to its compact height at once. Once the selection is drawn,
and after a page scroll to an instance or an element once the drawn box is
the box that a read after the scroll gives and the highlight labels, if they
show, are measured again, for which it waits `LABELS_READ_LIMIT` at most,
the canvas moves once, by whole pixels, because
the canvas draws its section on whole pixels, and as the host, so the move
does not carry to the next entry as the reader's view. `canvas_sheet_pan.ts`
measures the parts through the refs that `ShellElements` keeps, the entry
bar, the right panel, the drawn selection, the selected frame's label, and
the highlight labels at the selection's depth, which count when the label
layer marks the selected instance or element as the selection whose depth
its labels show, also where the selected copy's own label gives way to its
name tag, and never for a frame, with `canvasSelectionBoxes`,
`labelLayerBoxes`, and `labelLayerDepth` of
`@mokly/ui` and the sheet's compact top from `compactSheetTop`,
`sheetCentreOffset` gives the middle of the canvas above the sheet's place for
`showMarker`, whose steps `marker_reveal.ts` holds, and
`sheetPanDistance` gives the move: the least that puts marks that fit 8px
above the sheet, none for marks that already stand there, and for marks that
do not fit, the move that brings their own top, the name tag or a selected
frame's label, to the bar's bottom. A press outside the sheet or in a frame,
a sheet that closes, the wide layout, a switch to another entry, and the
next request drop a request that still waits, so a tap on the canvas never
pans it. The canvas keeps the
pan when the sheet expands or closes.

`stages.tsx` shows the routed screen, component, page or document on the
canvas of `@mokly/ui/canvas-stage`, under the
[canvas stage contract](../../../../docs/protocol/mokly-shell-canvas-stage.md),
in both layouts. `canvas_layout.ts`
watches the breakpoint, and a render without a window is wide. `workspace.tsx`
asks `workspace_canvas.ts` for its entry's frames, which reads
`canvas_frames.ts`: a screen's frames, Desktop
beside Mobile and Light above Dark, or a component's variant set, a row for
its own example and then one for each current saved variant, Light beside
Dark, each with the row's desktop view. The Frames filter keeps the columns
and the rows that it shows on the wide canvas, the columns of the selection's
viewport; the other frames stay mounted with their documents but take no
room. In the compact layout `canvas_compact.ts`
keeps the picked frame alone: a screen's frame of the selection's viewport
and scheme, with Both read as Mobile, or that viewport's other frame while
the filter hides the scheme, or a variant set's selected frame, while a set
without a selected frame shows its whole set.
The entry bar's frame picker lists the shown frames of the model, a screen's
frames of both viewports with its Mobile frames first, so the viewport
toggles name the picked frame there. A pick sets the selection's viewport
and scheme or opens the picked row's entry in its scheme through the store's
`openEntry`, as one selection change, so a controlled host hears one
proposal. The other
frames stay mounted out of the
section, and the picked screen frame's label leads with the entry's slug. A
live edit renders the view of each shown frame of the edited screen or
row (`canvasEditContexts`), one context for each viewport and scheme: every
shown frame on the wide canvas, and the picked frame in the compact
layout, so a pick of another frame changes the contexts and cancels
the old render. A component's own route in the compact layout shows its
whole set, so an edit of its row renders both of its frames.
`withEditPreviews` gives the frames the edit's renders. `component_controls.tsx`
holds the edits of the entry and of the components on it as the one value of
`component_edits.ts`. The path of the shown entry or of the chosen row owns
them, not its loaded file, so they stay while that file loads again.
`edited_values.ts` keeps the value of each edited prop from before its edit.
`component_instance_target.ts` gives the selected component as a target of the
form, with the schema that `component_details.ts` loads from its family file,
and `layers_edited.ts` names the Layers rows that mark an edit. One render
sends the edits together in the form of `edit_overrides.ts`.
`component_edit_checks.ts` lets a render take only the instance edits that
passed a check against the installed schemas, and it names the edits that a
publication asks to check again. `component_schema_change.ts` moves the fields
and the overrides of an edit to the new schema.
While edits exist, the canvas selection
keeps its instance when a render replaces the frame's document. The workspace passes
the frames with the stage, and its highlights draw on every shown frame. `canvas_workspace.tsx` mounts each frame
with `canvas_live_frame.tsx`, which shares the mount hook of `stage_frame.tsx`
and names its frame `{title} — {viewport} — {scheme}`, with
`data-workspace-frame`, `data-workspace-color-scheme` and, on a component
frame, `data-workspace-variant`. While the mount hook's `held` keeps the
frame's page from input, each canvas frame, a live, a reading, or a step
frame, passes it to `PreviewIframe`'s `inert` and to `CanvasFrame`'s `held`,
so the reader's pointer, keys, and focus do not reach the page, and the
canvas's own wheel and pinch act over the frame. A route's fragment
opens the routed entry's frames at it, and not the other rows of a variant
set. Once each document of
a component frame is ready, the mount hook's `onReady` hears of it, and
`useFrameMeasure` of `canvas_live_frame.tsx` asks the mounted frame's
`contentBox` once, while the canvas shows the frame, as `useFrameAway` says. A
document in a hidden
frame, or under a comparison's state, has no layout, so the
measurement of a frame that loaded hidden waits until the frame first shows,
and `CanvasFrame`'s `unsized` keeps the frame out of sight until the answer,
or for five seconds when no answer comes. When the frame appears,
`useFrameReveal` refreshes the registry's geometry, so the highlight and the markers draw over
it also when its size stays the same.
`componentFrameSize` of
`canvas_frame_size.ts` turns the box into the frame's size, the document's
own size with its fractions, which the size tag rounds. An adapter
without the measurement, a failed measurement, and a document without
content keep the desktop size, and a measurement that ends after the frame
loads another document is dropped. A fitted canvas refits to the measured
frames. Each live canvas frame, a screen's, a component's or a reading
frame, and each step frame of a use case, mounts with the adapter's canvas
input: the mount hook's
`onCanvasInput` receives it with the frame element, and the
`useCanvasFrameInput` hook of `canvas_frame_input.tsx` routes it through
`CanvasControlContext`.
`canvas_input.ts` maps a point of the frame's viewport to the page through
the frame's box and scale. ⌘ or Ctrl with the wheel and a pinch zoom the
canvas about that point with the handle's `zoomAt`. `useCanvasFrameInput`
routes forwarded zoom, Escape, and search keys through the shell key table,
only while focus is in the frame that reports them. A host key also needs the
host's `frames` mark, and a recent reader action, which
`reader_activation.ts` reads for the keys and for the links of a frame.
While the document reports keyboard focus, the frame's
`focusVisible` draws its focus glow; `canvas-blur`, a focus without
`visible`, and the end of the document's mount put the glow out, since the
mount hook sends `canvas-blur` when it disposes of or replaces the mount.
`canvas_active_frame.ts` holds the canvas's active frame under the
[active frame contract](../../../../docs/protocol/mokly-shell-canvas-active-frame.md),
and `CanvasEntryStage` provides it through `CanvasActiveFrameContext`. Each
caller of `useCanvasFrameInput` names its frame by a key: a live or a step
frame by its plan's key, a reading frame by `READING_KEY`, and both panes of a
compared frame by `compare:` and the frame's key, so the panes of Side by side
are active together. A `canvas-press`, a `canvas-focus` with `visible`, and a
selection that the canvas draws on a live frame make the frame active, so a
selection that the Browse tab keeps without a drawing makes its frame active
once Inspect shows it again. The hook's `forwardScroll`
tells the frame's mount, or `forwardCanvasInput` for a frame without an
adapter, to forward the plain wheel while the frame is not active, and each
caller passes it to its `CanvasFrame` as `wheelPans`, so the canvas's wheel
shield keeps that frame's document from pointer input while the wheel moves
the canvas. Both paths also pass the current frame key list and replace it
when it changes. The hook's `dimmed`, from the context's `dimmed(key)`, is true while another
frame of the canvas is active, and each caller passes it to its
`CanvasFrame`. `CanvasEntryStage` wraps each frame of its section with
`withFrameShown` of `canvas_frame_shown.tsx`, and the hook records its key
with the context's `show` while its frame is not hidden, so `dimmed` is false
while the active frame is hidden: by the Frames filter, or as a live frame
while the canvas compares. It is also false while no frame is active and in the
compact layout, and the panes of Side by side share the active key, so both
stay clear.
`canvas_input.ts` turns a forwarded `canvas-scroll` into the handle's `panBy`.
A click on the empty canvas, the shell's Escape command, a change of
layout, and a move to another entry end the active frame, and in the compact
layout every frame is active. The active key is owned state of the routed
path, through `useOwnedState` of `entry_owner.ts`, so the move drops it in
the render of the move, and a return by Back finds no active frame. The active frame hears each Escape of the canvas once, and it first
asks the canvas's `onEscape`, which a workspace gives as its selection's
`escape`: an Escape that steps the selection up keeps the active frame, and
one listener decides both, so the step and the active frame never race. An
Escape that ends Highlight components or a host pick reaches neither. A
canvas without a selection, and an Escape that clears the selection, end the
active frame. A wheel that the canvas takes never claims the scroll owner of a
comparison: the frame cancels it, and it stops a plain wheel on its window, so
`comparison_layer_listeners.ts` never acts on it.
`canvas_reading.tsx` shows a page or a Markdown document as one reading frame,
named by its source file, through the mount hook of `document_stage_frame.tsx`.
`stages.tsx` keys the reading stage by its entry, so another page or document
mounts a new stage with a new element, and the earlier page never shows under
the new title. A fragment or a scheme of the same entry keeps the stage and
its element. A Markdown document without a dark render keeps its light document under
Dark, and while the catalogue has a dark axis its reading frame's label adds
`Light only` after the file name. Its canvas is `fixed`: it binds no canvas
keys, registers no canvas for the dock's Fit, and treats its frame as active.
The frame gives the canvas its document's scroll through
`canvas_document_scroll.ts`, from `scrollBy` of the mount hook, or from the
presented document of a previous version's `SnapshotFrame`. `canvas_stage.tsx`
gives the section the head band's title, path chip copy and status.
`canvas_stage_keys.ts` supplies its key actions while the canvas shows and its section can move: the
zoom keys; Zoom to selection, which zooms the canvas to the box of the
selection that the canvas draws, through the handle's `zoomToBox`; and
Space, which holds the canvas's hand while the pointer is over the canvas
and releases it when Space is released or the window loses focus. A held
Space's repeats keep the hand and cancel the page's scroll. Zoom to
selection, which never acts while a compare shows, leaves a digit that the
layout types with Shift to the compare modes. `canvas_chrome_zoom.ts`
binds the zoom wheel and Safari's pinch over the chrome on the same target.
It zooms the canvas about the stage's centre with the handle's `zoomBy` and
leaves a touch pinch to the page. `canvas_stage.tsx` also asks the registry's geometry for one
refresh per animation frame after each pan or zoom, which fire no scroll or
resize event. The canvas clips the frames and their highlights. The frames'
stage is the canvas stage's invisible box, the canvas between the floating
panels and above the zoom pill, from `stageRef`, so a marker under a panel is
cut at the panel's edge, and one fully under it is hidden. A compare mode
draws on the canvas's frames, so the canvas keeps its pan, zoom, Fit and
keys; while the state of a comparison covers the canvas, its keys stop.

`use_stage_presence.ts` connects the visible canvas to the embedded viewer's
stage callbacks. `canvas_stage_view.ts` reads each committed view and applies
host commands through the canvas handle. `canvas_stage_pointer.ts` keeps the
pointer in host coordinates and maps it through the current layout and scroll.
`stage_presence.ts` sends the last clears when the viewer unmounts.
`workspace_presence.tsx` sends the selection that the canvas draws in the
shown tab, under `canvas_modes.ts`, to the same host, and gives
`workspace_selection_view.tsx` the overlay of the other readers' selections
in Inspect. [Viewer presence](../../../../docs/protocol/mokly-viewer-presence.md)

`remote_presence.ts` carries the host's other readers to the containers.
`stage_cursor_feed.ts` gives `remote_cursor_layer.tsx` the stage's layout and
the frames that take part, and `remote_cursor_places.ts` maps each pointer
into the reader's stage: the reader's own scroll of its frame, the offset
shortened to the gap beside the frame and, when it still ends inside another
frame, to its path before the first frame, and no pointer outside the shown part of its document or the stage. `remote_selections.tsx` draws the selections of
other readers in a frame's overlay, and `nav_leaf_rows.ts` gives each row its
readers.

Static route parsing accepts the canonical slash, extensionless, and
`index.html` forms; the shared parser resolves each selection through
`catalogue/entry_selection.ts`. Historical
resolution binds that route to its published snapshot; an explicit query must
match, while an inferred identity is canonicalized into the URL. Entry
destinations come from the shared route helpers.

Authenticated frame navigation stays logical until `frame_event_router.tsx`
resolves its path through `byPath` and derives the canonical URL with `viewHref`.
Primary, modified, middle, and named-target activations therefore share the
same `/view/` destination. A modified or a middle activation opens it in a
new tab, whatever target the link requests; an unmodified one opens a named
target in that context, and `_self`, `_top`, and `_parent` take the outer
route, under the
[navigation contract](../../../../docs/protocol/mokly-navigation.md#enhanced-navigation-and-safe-degradation).
An unknown path installs the missing view only for
standalone/uncontrolled shells and is recoverable by any later selection;
controlled viewers emit an error and keep their display.
The Browse tab's Details rows omit derived route
and generated-path rows because the browser's address bar and the Path row
already identify the entry.

Snapshot selection is route-owned state as well as public selection state. One
validated query/parser/resolver carries it through the first render,
controlled hosts and history. Headings, crumbs, Details and previous-preview lookup consume
the resolved removed record and route.

`workspace_data.ts` describes shell data. Its `entry` is always the exact
routed screen, component parent, or component variant; component routes also
retain their parent component's record. A screen or component parent reads
its lists from its own decoded entry. A current component variant reads Used by
and Affected from its parent's entry in the same family file, while its own
entry supplies its other workspace facts. Every value is projected only from
the installed index and detail records: every catalogue of a delivery carries
its published records.

`workspace_evidence_data.ts` merges an entry's own reasons, which
`publicWorkspace` reads from the routed entry detail's `reasons`, the selected
screen's or variant's projected and live view evidence, and a loaded
comparison by path and rule key, so Current and a loaded comparison show the
same facts once. It takes the ignored content ids from each shown view whose
evidence is ready, then from a loaded comparison's views, and lists each id
once. An `unchanged` view adds none. `workspace_evidence_merge.ts` clears held
reasons that a newer publication no longer carries.
`workspace_stylesheet_evidence.ts` turns that evidence into
one item per changed file, with the contract's outcome sentences in order: own
component rules, page selectors, unresolved rules, or else the full matched
styles. `@mokly/ui/comparison-evidence` draws each file once with its
sentences and selector lists nested in its item, like the approved card.
`entry_wording.ts` declares each kind's nouns once and builds the kind's
evidence sentences, status lines and pane labels from them. A component's
sentences name the shown variant, while its file list and its own rules name
the component.
`evidence_details.ts` builds the files and exclusions records, so
`workspace_evidence.tsx` and `page_evidence.tsx` pass the same facts to
`@mokly/ui/comparison-evidence`, which draws the shared block, and the fold
around it counts the changed files of those records.
`reason_sentences.ts` words each reason, `workspace_evidence.tsx` decides
which facts show, and the package follows the designs' order: a moved entry's
earlier side and the reason sentences, then the files and exclusions, the
paired prop values, and the changed components. The ignored content, the
shared-component sentence, the saved props block, which no
design places, and the no-changes line follow, in that order.
`workspace_evidence_data.ts` shows the shared-component sentence, which
`entry_wording.ts` words for a screen or a component, in place of
the no-changes line when Changes does not list the routed entry and changed
components affect it, by the facts of `../review/shared_impact.ts`: the
detail's related components or a component-owned record on a shown view.
`comparison_selection.ts` gives an unchanged view its "Components this screen
uses changed" pane heading when that view keeps a component-owned record, or
when its usage holds a changed component that the detail names:
`workspace_context.tsx` collects those views with `viewsUsingComponents`. Only
the Changes section shows the evidence. The workspace projects the selected
views' `resourceEvidence` from the held entry detail through
`public_workspace_views.ts` and `../review/view_evidence.ts`. A
whole-document page has no workspace: `page_evidence_data.ts` reads its status
from the index record and its evidence record from the page's entry detail,
and `page_evidence.tsx` passes them with the page wording to
`@mokly/ui/comparison-evidence` in the fold of the page's Changes section,
which a page has while its evidence lists a changed file. `views.tsx`
shows that status beside the page title, and a Markdown document's beside its
title. In the Changes section of a use case, `use_case_evidence.tsx` gives the
`Changed step:` lines of `changed_steps.ts` alone, from the reasons that
`public_reasons.ts` keeps for a record that Changes lists: one line for each
step whose screen a `screen` reason names, by the step's title or else its
screen's.

An entry detail that is not held carries `omitted` usage, and no list is
derived from it. `use_workspace_data.ts` exposes loading until every detail
the route needs is accepted. A current component variant therefore waits for
its family file, which holds its own and its parent's entry. It exposes the
failed state with retry after a
failed or rejected load, rather than publishing a partial or false-empty list.
It keeps one entry-owned workspace object, so a publication that replaces the
details keeps loaded usage and local editor state. Its `detailDelivery` also
holds back the Props fields in `workspace_props.tsx`, which shows `Loading
props…` or the failed state with retry until every route detail arrives, as
the [controls contract](../../../../docs/protocol/mokly-component-controls.md#scope-and-user-behaviour)
requires.
`workspace_usage.tsx` displays a component's usage rows from the detail, with
their instance counts and links to their first uses, and a screen's use cases
from the index. Its key uses the entry kind, path, and removal
state, with a number for repeats in the same section. An eligibility update
keeps the link element and its focus when the key stays equal. `usageHref`
opens an eligible affected or removed consumer in Side by side, at its
recorded view. A current Used by row opens Current and names the instance
only, so the destination keeps the reader's viewport and preview scheme.
`routeSelection` in `canvas_selection_frames.ts` then picks the shown frame of
that view, lists the other shown frames, and then the hidden screen frames of
a shown scheme. The canvas selection tries them in order until a frame's usage
holds the instance. A hidden frame that holds it marks the pending instance
`found`, and `use_canvas_selection.ts` then shows that frame's viewport: Both on
the wide canvas, and the frame's viewport in the compact layout. See the
[usage row contract](../../../../docs/protocol/mokly-live-evidence.md#usage-rows).

Standalone composition lives in `src/standalone`: `shell.tsx` loads the index
from the stub's origin, shows the loading, failed, and version states, and
renders the shell chrome; `data_source.ts` reads the index, deployment file,
and detail routes,
and `live_source.ts` the live descriptor, the event stream, and the render
route of Serve. The publication commit and the store share the navigation
sections. A publication keeps the sections when their inputs stay equal.
A changed tree keeps each equal subtree. `sameNavigation` in `nav_reuse.ts`
lists the entry fields that place and name rows: a section builder that
reads another entry field adds that field to the list. The commit reconciles the current
disclosures and pre-filter baseline to the installed keys, and keeps each
equal map. Initial restore uses the same `disclosure_storage.ts` reconciliation
with an explicit fallback. A publication keeps surviving collapsed choices.
Route navigation owns active-route reveal.
`nav_rows.ts` and `nav_leaf_rows.ts` read each disclosure from the store,
which holds every current key, because it builds its disclosures from the
same sections. A removed-entry route whose snapshot record leaves a refreshed
index shows the missing state.

`workspace.tsx` coordinates the React workspace without owning transport or
frame internals. `component_controls.tsx` owns cancellable temporary prop edits,
and `component_control_fields.tsx` derives each control's field.
`control_fields.ts` turns a value into its field and back, and checks it.
`@mokly/ui/prop-field` lays out each field as a row, its name in a
label column and then its value, help, and error, as the
[controls design](../../../../docs/protocol/mokly-component-controls-design.md)
draws them. Numeric fields use each control's effective bounds and step.
`control_numbers.ts` aligns those bounds with the HTML input's zero-based step.
The focused `workspace_*` containers turn usage, instances, supplied props and
evidence into the records of the Browse tab's and Inspect's sections, and
`@mokly/ui/panel-tabs` owns the keys of the right panel's tabs.
`use_canvas_selection.ts` and `canvas_selection.ts` hold the canvas
selection under the
[selection contract](../../../../docs/protocol/mokly-viewer-selection-canvas.md),
with the rules of each tab in `canvas_modes.ts`. The host's tab follows
Inspect's rules where the entry has Inspect, and it stays current after a
click. In Inspect, a click on a
frame selects under the
[element clicks](../../../../docs/protocol/mokly-viewer-element-selection.md#clicks),
which `use_canvas_clicks.ts` takes from `canvas_click_selection.ts` with the
frame's listed layers: the innermost component under the pointer decides, a
later click selects the element under the pointer only when that component
holds it, else the selection stays, and a click outside every component
selects its element once the frame's first list settled with layers. While
Highlight
components is on, a click selects components only. A click that follows a
link selects nothing, and the canvas draws every selection. The Browse tab
draws only a selected frame, and it keeps a component or element selection
that Inspect made without a drawing. A compare draws no selection. A host pick
takes the click in every tab, also when the pick ends during the click,
because the canvas reads the inspection's claim from the click's arrival. Each
listener of the registry hears a frame event once, and a listener that throws
stops no other listener. On a variant set, a frame's label selects its
frame in the Browse tab and in Inspect. The empty canvas and Escape act only
on the selection that the canvas draws. The empty canvas clears it. Escape
steps it up one level under the
[Escape rule](../../../../docs/protocol/mokly-viewer-element-selection.md#escape-and-hover),
which the pure rule of `canvas_escape_step.ts` decides, so in the Browse tab
Escape clears a selected frame. From an element, it
selects the holding component when the element is a top element of that
component's region, and otherwise the parent element. From an instance, it
selects the component that holds the chosen copy. From a frame, an outermost
instance, or an entry's child of `body`, it clears the selection. Escape acts
on the whole document of a standalone shell and only on an embedded root, and
Highlight components and a host pick take it first. The canvas's active frame
hears the Escape and asks the selection's `escape`, whose step keeps the
frame active, so the selection steps only while its canvas shows. An Escape
that a canvas frame's document forwards steps the selection up through the
same shell key table. `holding_component.ts` gives the holding component of an
element or of a copy: the innermost instance range around its region, through
slot ranges, up to the root range. One table of holders, which one pass over the
ranges fills, gives it to Escape, to the click rules, and to the component rows
of the Layers tree. One guard, `frameUsageState` of
`frame_instances.ts`, decides which usage of a session these rules read. The
usage is pending while the page loads or the usage is pending. It is
unavailable without a session, for a page that failed to load, for
unavailable usage, for usage beyond the inspector's bounds, and for malformed
usage, whose ranges do not compact or read back, or name other keys than its
instances. Else it is the ready usage. No reader of the guard throws for
malformed usage. The Layers sources take the guard's result. Escape and the
frame states of the selection read it through `readyFrameUsage`, and the copy
rules through `readyFrameRanges`. One accessor, `listedElements` of
`frame_element_details.ts`, gives a frame's listed layers: the layers of a
ready element state whose usage names the same regions as the frame's ready
usage. Layers of usage that names other regions count as loading, because
their region ids can name other regions. The clicks, the hover outline,
Escape, the Layers model, the selected element's box, and the element-details
line read it. `frame_layers.ts` holds the table of one list: the layers in
tree order, the position of each session id, and typed arrays of each
layer's parent and owner region and of each region's place, which the rules
walk by position. A session id names an element everywhere else: in the
frame's events and requests, and in the canvas selection. A host keeps a
description instead, which the viewer matches against the table. The table
checks the rules of the wire that the viewer relies on, so a list that breaks
one gives no table and counts as a failed list. An
instance selection keeps the chosen copy beside its key, as the range id `r-n`
of one copy, under the
[instance copies contract](../../../../docs/protocol/mokly-viewer-instance-copies.md#chosen-copy).
`instance_copies.ts` lists the copies of each key. A click takes the copy of
`canvas_click_copy.ts`, which tells whether the click names it. The click names
the copy that holds the clicked element, else the one copy that lies directly in
that element. Else it falls back to the first of several such copies, or to the
first copy. The selected component is a place: the chosen copy of a selected
instance, or the copy that holds a selected element. A click on another copy of
that instance selects that copy first when the click names it, and a fallback
never moves the selection. The hover outline takes the same copy.
`copy_elements.ts` fills one table of the elements around each region of the
layers in one pass over them: the first layer of each region, and the
children with a layer at and before each place that the list gives. The Layers
tree, the click copy, and the scroll to a copy read this table. A highlight
label gives the copy at whose box it stands, and `selectInstance` takes the
copy that its caller gives, else the first copy. An Escape takes the copy that
holds the instance or the element that it steps up from. A route's instance,
and the selected instance after the host's `scrollToInstance`, take the first
copy that shows a box in the frame's next boundary list, under
`canvas_shown_copy.ts` and `use_shown_copy.ts`. The host bridge reaches the
selection through the registry's `hostScrolls` of `host_instance_scrolls.ts`,
which tells it only after the scroll resolves. A failed host scroll keeps the
copy, and a press on a Layers row selects the row's own copy. A ready
usage that no longer gives the chosen copy to the key gives the first copy. A
frame's session tells the selection when its document is replaced or the
instance leaves its ready usage. An element selection stays while the viewer
lists the layers of the same document again with ready usage, because its
session id keeps naming the element. It clears if the frame settles without
element details or a list no longer holds the selected element. Loss of ready
usage also clears it. A variant set keeps the
frame selected when its instance or element selection clears. The pure rule in
`canvas_click_selection.ts` decides a click in each tab and under each claim:
only Inspect selects, and a host pick takes the click. The place of the selected
component, the layer's owner region, and the usage range parents, through
`holding_component.ts`, decide whether a click would select a component or an
element. The hover outline of `use_canvas_hover.ts` shows, from the newest
`hover` event of a canvas frame, what that rule gives at the pointer, by
`canvas_hover.ts`, which adds the hover's own rules: never in the compact
layout, which the hook reads itself, and not where a click would keep the
selection or select what is selected already. During a host's element pick, in
every tab, it shows the element under the pointer instead, and the canvas's own
outline shows during no host pick. `canvas_hover_targets.ts` finds the target
again when the selection, the tab, the layout, a claim, or the frame's usage or
element state changes while the pointer rests, and `canvas_hover_reader.ts`
measures it with `canvas_hover_box.ts`: an instance's chosen copy from the
frame's boundary list, or the event's boxes for a key with one copy, and an
element's boxes. A hover exit and a `geometry` event of the frame end the
outline until the next hover. A Layers row under the pointer takes the place
of the frame's hover: `canvas_hover.ts` gives what a press of the row
selects, its own copy or its element, whatever Highlight components does,
under the hover's own rules, and a `geometry` event of the row's frame
measures it again, because the row still names the same layer. The tree of
`@mokly/ui` reports the row again after each change of its rows, which
`workspace_layers.tsx` maps through the new rows, so a row that goes ends its
outline and the frame's hover shows again. A workspace reads the outline through
`workspace_element.ts`, in the canvas mode that its clicks read, and draws it
over its frame beside the selection, cut to the frame's edges.
`selected_element.ts` gives what Selection says of a selected element: its
holding component or the entry, its tag, `id`, and classes, and its source:
the line where its holding component is used, or the entry's file. No
element has its own line.
`use_selected_element.ts` reads it, with the element's name, from the frame's
listed layers, so it follows each list of the frame's layers. The canvas
draws the element with an instance's marks, named by its tag and first
class.
`selection_details.ts` gives Selection the element with its frame, size, and
box model, and the pill its name, its holder's title, and its left padding.
An element outside every component belongs to its frame's own entry, the
set's row on a variant set. The chip of a holding component selects the copy
of that component that holds the element, and shows it in Selection. A request
to show the selection is an event: each explicit choice, each Escape step, and
each route's instance counts once, and Inspect scrolls to its Selection section
at each count, so a usage revision never opens or scrolls it. A count that
arrives while another tab shows, such as a frame that a Variants row of the
Browse tab selects, waits until Inspect shows, so the shown tab keeps its scroll
position. `workspace_picks.ts` joins the selection to the canvas: in the compact
layout a variant set's selected frame is the picked frame, which follows the
selection's scheme, and a pick of another row opens that row's entry.
`root_context.tsx` shares the root ref, drag
state, focus targets, host slots, the dock's controls, named scroll regions,
the shown canvas, the parts that the sheet pan measures, and the route of
the last press on a link in the right panel. Containers use package refs for focus
and measurement. `focus_after.ts` moves focus after a recovery action of the
component controls. `retry_focus.ts` moves focus after each other Try again,
first to the status that replaces the button and then to the content, under
the [recovery focus rule](../../../../docs/protocol/mokly-viewer.md#package-and-props).
An element of the content that takes no focus yet claims the content's step
when it comes first, so the other elements take none, and it takes focus once
it can, while focus is still on nothing. An element that does not show, such as
a frame that the Frames filter hides, leaves the step to the next one.
Frame sessions carry their source choices and stage refs, so
geometry never reads package selectors. Each shell root
owns one `frame_registry.tsx` instance, so frame
path-keyed identity, readiness, validated usage revisions and disposal cannot cross an
independent embedded viewer. `frame_mount_hook.ts` mounts each frame and mounts
it again when the reader presses Try again after a failed load. After a mount
resolves, its session calls `watchSameOriginRemount` from `@mokly/frame/internal`.
The helper works only when a built-in mount owns the frame at registration.
It tells the shell of each end of that mount at once, with the code of the
end. Only an end at a `pagehide` that drops the host page waits for the next
load. A host page that the browser keeps in its cache keeps its mounts, so the
shell does nothing at the return. When a frame does not answer after the
return, the helper tells the shell of the end, empties the frame, and then tells the
shell to mount it again. At
an end, the shell rejects readiness, aborts the session signal, drops the
subscription and mount, removes the registry session, and sends
`canvas-blur`, while its rendered status stays ready or becomes ready. A
`timeout` end changes none of this: its error event has failed the frame, and
the failed session stays until the next load, so markers and inspection
report the failure. The effect's signal keeps the watch alive for recovery.
A custom adapter gets no recovery watch.
The watch starts a fresh mount when no built-in mount owns the frame and its
same-origin document matches the assignment again, such as after Back. Another
resource stays visible without a status change. An adopted reload ends nothing,
and an inaccessible cross-origin document starts no recovery. `frame_session_usage.ts`
adopts changed usage. A mount reports ready in the same
step as its last usage-revision check, so usage adopted during mounting always
reaches the frame. A failure that a frame event reports stays until a new
mount: usage that reaches the frame later does not make it ready. Public-handle inspection and
`workspace_inspection.tsx` coordinate through the registry's inspection owner,
`frame_inspection_controller.ts`, over the claims of
`frame_inspection_claims.ts`. A host pick ends at another owner, a host's
clear included, only through the `onTaken` of its claim. An operation takes its
claim at its call, and the
highlight before it stays in the snapshot as `kept`. `settle` commits the
operation once the frames have their modes, and `fail` gives them and the claim
back through `frame_highlight_restore.ts`, under the
[frame mode rules](../../../../docs/protocol/mokly-viewer-selection.md#frame-modes).
The host bridge keeps what its highlight draws in
`inspection_geometry_ownership.ts` while a clear or a pick takes its place, and
draws it again when the claim comes back.
`frame_modes.ts` alone sends each instance mode and each element pick stop. It
records per frame the mode that the frame can still answer in, so an operation
waits only for the frames that it names and the ones whose mode it replaces.
The owner's highlight modes of `frame_highlight_modes.ts` give the frames of
the highlight that shows their frame mode, under the
[highlight rule](../../../../docs/protocol/mokly-viewer-selection.md#selection-events-and-imperative-use).
While the Browse tab shows, every highlight only draws, so its frames stay in
mode `off`, the page keeps its links, and hover and click report any
component. In Inspect, Highlight components gives its frames mode
`pick` and a host's instance highlight mode `highlight`. A host pick keeps
mode `pick` in every tab. `right_panel.tsx` tells the owner whether the canvas
follows the Browse tab's rules, as it tells the element controller whether it
follows Inspect's, and a change of the tab gives the frames their new mode. A
host tab follows the Browse tab's rules where the entry has no Inspect. A
frame in mode `off` forwards its Escape, and the workspace's root ends
Highlight components on it once the canvas's own Escape has heard it, so that
Escape does nothing more. In the Browse tab an Escape that ends the highlight
returns focus to the switch. In another tab focus stays, unless a label that
goes with the highlight has it: focus then moves to the right panel's selected
tab, whose button `PanelTabs` gives to the root's `panelTab` ref. A highlight
label selects its instance and selects Inspect. A label without a handler
only draws and lets the pointer through to the page, under the
[label rule](../../../../docs/protocol/mokly-component-explorer.md#highlight-components).
`highlight_focus.ts` gives each frame's highlight its depth: the instances
that the frame's entry owns, as `frameEntryKeys` gives them, or, in
Inspect, the nested depth that the canvas selection focuses on its own
frame. A change of a frame's keys presents the highlight again, under the
claim that the switch took, so it starts no new inspection operation and
cancels no page scroll of a Layers row. Both label layers, the workspace's and a host's
inspection, place their labels with `highlight_label_places.ts`, under the
[label places](../../../../docs/protocol/mokly-component-workspace-design.md#frames-filter-and-highlighting),
and a label gives way where the canvas selection's name tag covers it, under
the [selected instance](../../../../docs/protocol/mokly-viewer-selection-presentation.md#selected-instance)
rules. Only the workspace's highlight gives the label of the selected copy
to the name tag. Only the workspace's layer keeps a label to the right of
the window's left edge and draws no label for a box outside the frame's
shown part. A host's element labels take the label step of its instance
labels in `../viewer/inspection_labels.ts`, among no other labels, so they
never move below their boxes. `use_label_measures.ts` reads the drawn width
and height of each label, which place it, and the drawn selection's name
tag and the areas of its marks, after each commit, and a change asks for
one more render before the page paints. A host's layers also read the
selection after each change of the shell's page, because the canvas
selection does not render them.
The registry's `frame_element_controller.ts` owns element details for each
frame, under the
[layer read rules](../../../../docs/protocol/mokly-viewer-element-selection.md#layer-reads).
It lists the layers of shown frames when `right_panel.tsx` shows Inspect or
while a host listens to instance hover or click. Idle marks a frame that
waits for its first read moment. In Inspect, pending can start while a frame
with ready usage waits for its mount. `elementDetailsLine` of
`frame_element_details.ts` gives the element-details line of the Layers head
from the frame's usage and element state, and `use_frames_layers.ts` gives
`workspace_inspect.tsx` the Layers model of the current frame once, whose line the Layers head and Selection both show, so Selection shows `Loading element details…` exactly while the head does: also
before the first list, and while layers of usage that names other regions
wait. A frame without a session shows no line.
`frame_element_session.ts` lists the layers of one mounted frame for one
usage revision through the adapter's `listElements`, and publishes a
snapshot for each session. The first list, and a list after a failed one,
show the pending state; a list while the session holds layers keeps them
until it settles. At most one list runs, and a change that arrives during it
lists once more after it. Element interactions await `prepare`, which lists
the layers unless the frame holds them, and waits for a list that runs. An
interaction that waited for the frame's next list awaits `latest` instead,
which leaves a failed list failed, so the call rejects with `unavailable`. The
geometry refresh of markers and highlights reads `latest` too. The
registry hands the frame's `layers` event to the controller, which lists
again while the session holds layers or after a failed list, and a `hover`
or `click` that names an element that the held layers lack, which lists
again too. A `geometry` event lists nothing. While an element pick starts, it
registers the frames that show with `watchPickStart` before it lists them,
which reports a failed list to the pick at once, and the pick leaves that
frame out.
`picksElements` stays false until `onPickStart`. The pick then registers the
frames that it started with `watchPick`, which draws the hover outline under a
pointer that rests, and which reports a later failed list and
a request error, and each ends the pick. A failed list reports to the watch of
the moment, also when the list began before that watch.
When a registry session ends, its element controller publishes the unavailable
state and cancels its lists before registry consumers refresh their
selection, markers, highlights and picks. A later session lists the layers of
its own document.

The registry's `frame_inspect_state.ts` owns the frame's Inspect state in each
mount, under the
[canvas selection rules](../../../../docs/protocol/mokly-viewer-selection-canvas.md#clicks-by-tab).
It reads from the element controller's demand whether `right_panel.tsx` shows
Inspect. While Inspect shows, each mount with the optional `inspect` gets
`inspect(true)`, and while another tab shows, `inspect(false)`; a new mount
starts with the state off. The mount hook's `held` keeps a frame's page from
input while Inspect shows, until the frame's mount is ready and the newest
`inspect` call of that mount has applied the state. The hold also waits until
the mount has applied the frame's newest usage and that usage is not
pending, so a frame whose entry's detail still loads takes no Inspect click
that would find no instance. A call that a newer call
replaced, or that rejected, releases nothing, and a mount without `inspect`
takes input once it is ready and has its usage. A frame without a ready mount stays held: a
loading or a failed frame, and a frame whose mount a later load ended, until
a fresh mount applies the state. In every tab, `held` also keeps the page
of a frame with `onCanvasInput` from input while its status is `loading`:
until its mount is ready, its document forwards no pinch, and the browser
would zoom the whole page. A canvas frame that waits for its page, such as
during a deployment check, is held in the same way, also before it has a
source and while only the picture of its old page shows, because a frame
without its page takes no input. A held frame takes no focus, so a frame's
Try again moves focus to the frame once its page takes input, under the
[recovery focus rule](../../../../docs/protocol/mokly-viewer.md#package-and-props).
The mount hook's `retry` sets the status to `loading` with the press, so the
frame is held from that commit on. Outside Inspect, a load that fails again
also moves focus to the frame.
After the routed stage's Try again, the stage's first frame claims the
recovery while it is held, so a later frame that takes input first takes no
focus, and the first frame takes focus once its page takes input.

`layers_model.ts` builds the model of one frame's
[Layers tree](../../../../docs/protocol/mokly-viewer-layers.md) from the frame's
usage and its element state, which `frameLayersSources` reads for a canvas
frame: from its newest session, else pending usage while the frame's plan
holds a page and unavailable usage while it holds none. While the frame's
page loads, its usage waits until the mount adopts it. The model gives the
head's usage state and element-details state as the records of
`@mokly/ui/layers-tree`, states and not copy, and the count of the frame's components; the element-details line and the listed layers come from
`frame_element_details.ts`. While the usage is ready, its tree holds the
element, component, and slot rows of a frame with element details, which
`layers_element_links.ts` links, or the component rows alone, which
`layers_links.ts` links. The links are typed arrays that one pass over the
layers fills in page order, and an element row is the layer at its
position. A row whose parent row has not joined yet joins the element that
holds its place, else the top, so the links always form a finite tree with
every row. `layers_rows.ts` names each row, gives the path of a canvas
selection, and lists the rows under open rows, at a cost that follows the
number of rows that show. An element row's id names its session id.
`layers_frame_rows.ts` joins the frames into one tree: a row for each frame
that the canvas shows, and under an open one the rows of its page.
`use_frames_layers.ts` gives it the frames' models. It computes a model only
for the current frame and the open frames, because a model costs work for each
layer of its page, and keeps the model while the frame's sources stay the same.
`layers_open_rows.ts` holds the frames that the reader opened or closed, and
for each frame the rows that the reader or a selection opened or
closed, by row id, so they stay when the element rows
join or leave the tree, when a list of the layers moves an element,
across a new document of that frame, and while its row is closed.
`workspace_layers.tsx` draws the tree and keeps its open rows, and
`workspace_layers_input.ts` gives its rows' press and hover.
`selection_box_model.ts` gives the box of the canvas selection, which the
canvas outline, Selection, the pill, and the sheet pan read.
`instance_box_model.ts` owns the selected instance's box model reader, and
`instance_box_sizes.ts` its box and rounded sizes. An adapter without
`boxModel` gives the smallest rectangle of the instance's boxes. An instance with more than one copy reads no box
model and takes the smallest rectangle of the chosen copy's boxes, so a
selected copy shows no padding redline. `element_box_model.ts` reads a selected
element's border box and box model through the adapter's `elementBoxModel`, else
the smallest rectangle of its boxes, from the frame's listed layers.
`elementBoundaryBox` of `instance_box_sizes.ts` gives that rectangle to this
reader and to the hover outline. Both readers share the reading type
`BoxReading` and the core of `frame_box_reader.ts`, which measures again after
each `geometry` event, coalesces the requests of one target, and rejects stale
session results. A new target ends the wait for the measurement before it. The
waits on a frame go through `ShellFrameElementController.inspect`, and
`frame_requests.ts` ends each one when its frame leaves or its caller aborts,
whatever a custom adapter does. It also limits the requests that nobody waits
for in one frame. A rectangle of boxes needs a boundary list, which measures the whole
page. `frame_boundary_lists.ts` holds the latest list of each mounted frame. The
box readers and the instance scheduler take it when it started after the change
that they answer, so several outlines, the markers and the labels of one frame
measure its page once for each change.
The registry has one geometry scheduler for each boundary kind. Workspace masks
and labels, public instance inspection, and instance markers share the
scheduler of instance targets. Host element markers and element highlights
share the scheduler of element targets in `frame_element_geometry.ts`, which
leaves a frame whose last list failed until its next `layers` event. Each new
element state of a frame refreshes that scheduler, and a list that fails also
drops the boxes and the running read of its frame and notifies the markers, so
its element markers become `unavailable` at once. A read uses the frame's last
good list and never waits for a running one, whose new state starts the next
read. A read that the frame answers with `missing-instance`, because its page
removed a listed element, is no error: the read waits for the frame's next
list, whose refresh reads again. `frame_element_reads.ts` sends the lists of
one read, one at a time. It splits a list that the frame rejects with `limit`,
so that the error reaches only the elements over the limit, and it measures
each of them alone at the later reads of the same usage revision, until one
fits. A split leaves out the elements that no consumer needs any more. An empty list
tells such an element from a frame with too many pending requests, whose error
fails the whole read. Another failed read, and a failed element of the
highlight, hide an element highlight on its frame until the next good read, as
a failed read hides an instance highlight.
A host keeps an element by a description, under the
[element references contract](../../../../docs/protocol/mokly-element-references.md).
`element_description.ts` gives the parts of a description that a list of the
layers gives: the owner region with its copy, and the path from the owner's
top elements. One table for each list gives each layer's index among its
siblings, its path length, and each owner's top elements. Each marker,
highlight, and scroll request takes a copy of the host's description with
only the fields that the contract names, so that a field that a host keeps
in a stored description changes no result. A stored description that is not
an object, such as null, names no frame. `element_match.ts`
matches a description against a list: exact at its path, else the best
scored layer of the owner region as a guess. A guess scores every path in one
pass in tree order, because each layer carries its parent's count of indexes
that differ from the description's path. A match measures nothing.
`frame_element_descriptions.ts` makes the description of an event's element
from the layers of the event's moment, without a measurement, and finds the
elements of a frame's descriptions, with one measurement of the matched
elements when a highlight needs their boxes.
`frame_element_targets.ts` finds the frame of a description's scope.
`frame_marker_elements.ts` matches each element marker again at each read of
the frame's element geometry, whose demand holds the elements that the
matches need. `frame_element_inspection.ts` measures an element highlight
before the host bridge displays it, holds the highlight's publication step,
and sends scroll requests to the frame. A host's call, the new match after a
list, and the restore after new usage each publish through the step: it
matches again, alone, each frame whose list changed or reset since its
match, keeps the match of each other frame, and publishes in the same task as
its last check. A host's call runs it again after the frames turn their
highlight modes off, so a list during that wait reaches the call's result.
Only the frames that matched again empty their shared element measurements
and read them again, so the markers of the other frames keep their boxes. A
list that fails ends the highlight, and each new list of its frames, or a new
presentation whose frames a later list already replaced, matches its
descriptions again: the highlight follows the new match, and it clears when a
description matches no element of a frame's latest list.
`frame_element_latest.ts` holds the stale rule of these matches. A match
whose frame lists again, or whose frame answers a request for a listed
element with `missing-instance`, waits for the frame's next list and matches
again. A host's call waits at most 5 seconds for that list. A highlight of
several frames matches again only its stale frames, and it settles only when
the match of each frame comes from that frame's latest list.
`copy_scroll.ts` scrolls a frame's page to a chosen copy for a Layers row: by
key for the first copy and on a frame without listed layers, else by element
to the copy's first element or to the element beside its listed place. A press on a component row of the Layers tree
calls it. A usage revision supersedes any unresolved
measurement before the viewer reads fresh evidence. The navigation's resize drag state stays on the
owning shell root so independent embedded viewers cannot alter the host page or
each other. Embedded roots also own their flex containment, and
`@mokly/ui/embedded-layout` measures host stage overlays against the current
preview, keeping sibling viewers, navigation and the right panel outside an
overlay's bounds. Browser transport
remains behind `useViewerCapabilities`. The
[rendering boundary of the component controls contract](../../../../docs/protocol/mokly-component-controls.md#rendering-boundary)
defines route loading, revision fencing, and the absence of the render
capability in the static build.
`marker_cause.ts` gives each `unavailable` marker its cause: from the frame of
its view, and without one from the catalogue, the open entry and the delivery of
its details. The session's layout says why the canvas leaves a mounted frame out.

Before the first render, the browser entry reads the stored disclosure map
and the navigation width through
[`../standalone/preferences.ts`](../standalone/preferences.ts), so the shell
paints them at once. Disclosure helpers persist the native `<details>` groups of sections and
folders. Folder
identities follow the [folder contract](../../../../docs/protocol/mokly-folders.md#order),
and persisted values follow the
[disclosure persistence contract](../../../../docs/protocol/mokly-disclosure-persistence.md).

Appearance follows the same order: the browser entry resolves the theme and
scheme through [`../standalone/startup.ts`](../standalone/startup.ts) before
it creates the React root. It writes the stub document's theme at that point.
[`../standalone/use_appearance.ts`](../standalone/use_appearance.ts) holds the
appearance in React state for loading, failed, version, and ready states.
The ready shell passes the theme and change callback to its controlled
Appearance selector. On each choice, and on each system change of the
effective scheme, it selects the effective scheme in the store, also when the
choice leaves that scheme the same. The first render keeps the scheme that the
route named, or else the appearance's.
A light-only catalogue keeps Light previews under a Dark interface.
Embedded roots receive `theme` from their host and keep independent preview
controls. Their entry graph imports no standalone appearance code.
Standalone route installation (`store_filters.ts`) sets the preview scheme
from a route's `scheme`. A route without a scheme keeps the current preview scheme. No route reaches the appearance owner, so the interface appearance depends only
on the reader's choice and the system.
Each preview wrapper records its actual
file's scheme for iframe media queries, native controls, preview surfaces and
comparison backgrounds, including globally light-only catalogues.
`scheme_fallback.ts` decides when a document keeps its light file under Dark
in a catalogue with a dark axis. A current document's reading frame then
names the fallback in its label, in both layouts. A removed document's
section head, and in the compact layout its entry bar, read `Showing previous
version — Light only` instead while the preview scheme is Dark. The
stylesheets of `@mokly/ui/canvas-frame`, `@mokly/ui/preview-frame`,
`@mokly/ui/comparison-pane`, and `@mokly/ui/canvas-comparison` set every
preview surface background and iframe color scheme from the wrapper's scheme.
Transparent content therefore keeps its selected Light or Dark base in screen,
page, component, historical and comparison frames, independently of interface
appearance.
React's frame adapters exclusively own source changes. Appearance state
supplies the effective scheme, avoiding iframe history entries
during manual or automatic appearance changes. The frame-source hook keeps the
first source and updates sources only for frames without an active adapter; it
must not race adapter-owned history-replacing navigation.
Display-only selection updates preserve manually collapsed filtered groups;
only changed search, tag or Changes filters reveal their matching groups.

`changes_section.tsx` builds the Changes section of any entry with
`@mokly/ui/changes-section`, under the [Changes section
contract](../../../../docs/protocol/mokly-changes-controls.md#changes-section):
its `EntryChangesSection` reads the `changesStart` content with
`useChangesStart`, registers its container as a host slot, and places it above
the modes and the details that the caller gives. The caller draws the section
only for an entry that has something to compare or to name.
`change_stepper.tsx` renders the change stepper of `@mokly/ui/change-stepper`
in the main region, beside the view of the routed entry, under the [change stepper
contract](../../../../docs/protocol/mokly-changes-controls.md#change-stepper),
so it stays while the entry's preview loads. `change_position.ts` finds its
place, count and neighbours among the entries that the Changes filter lists, in
its order. The steps open those entries at their catalogue rows' addresses,
which name no viewport and no scheme. An entry that the Changes filter does not
list has no stepper. `compare_modes.tsx` gives a screen's or a component's
modes to the section, under the offer rule of the [screen
controls](../../../../docs/protocol/mokly-changes-controls.md#screen-controls):
every mode while the workspace offers its compare, as a variant set does
while a shown row compares, and none otherwise; the row of
`@mokly/ui/compare-modes`; Scroll together of `use_scroll_together.ts`; and
Refresh while the comparison holds a row's generation. While the Browse tab
shows the section, the shell key table routes the keys 1 to 5 to the modes, and
the Scroll together and Refresh keys to their controls while they show. The
section's comparison details list the outcome line of each compared frame, such
as `Desktop · Light · Screen changed` (`comparison_outcome.ts`). The canvas
shows the chosen mode only while Browse is the selected tab: the workspace
gates the compare with `shown`, and the inspection, the edit previews and
the frames' selection read that a compare shows only then, so every other
tab sees the current frames. `comparison_mode.tsx` gives the host's pick the
same shown mode, Current while another tab is selected. A host marker follows
its own frame, so it shows in each mode that keeps the frame on the canvas.
`comparison_canvas.tsx` draws the compare on the canvas, under the
[pane layout](../../../../docs/protocol/mokly-comparison-panes.md#layout):
`workspace_comparison.ts` gives it the frames that compare, from the canvas's
shown frames (`comparison_rows.ts`; a removed component or variant, which has
no live frames, gets the frames of its own views and its own section).
`comparison_canvas_state.ts` decides what the canvas holds: `Loading
comparison…` until every demanded row has a generation, the failure when every
drawn row failed, whose Try again requests every row again, or the line of an
entry without a comparison, which `@mokly/ui/canvas-comparison` draws on a
canvas in place of the section while the section's live frames stay mounted out
of sight, or the compared frames. Through the context of
`comparison_canvas_context.ts`, `canvas_stage.tsx` then takes the section of
`comparison_cells.tsx`: in Overlay, Difference and
Swipe each compared frame takes its live frame's cell. In Side by side each live
column that holds a pair takes two columns, for the Before and the Current
frame, and a frame without a pair stands in the Current column. The context's
`pairs` gives such a section its narrow column gap. A frame that misses one of
its two versions makes the compare fall back to Side by side. A failed row's
frames have no versions: each draws the row's failure in its cell, whose Try
again requests that row again. The container's `shown` input, true by default,
gates the compare: while it is false the canvas shows its live frames, while the
mode, the loaded comparison and its presentations stay.
`comparison_canvas_parts.ts` keeps one scroll controller for each compared
frame, Swipe's divider position, which every
frame shares and which opens in the middle, and the measured sizes of
component frames (`comparison_frame_size.ts`): the larger width and height of
both versions, measured once with `measureContentBox` when both documents
load. `use_comparison.ts` requests, renews and fences the selected
comparison. Current entries use Serve's selected endpoint. Removed component
parents and variants use the current index's advertised generation in every
host, which separates historical entries from current entries at the same path.
`comparison_presentation.ts` owns its request identity and
axes. The comparison holds one generation for each compared row, by the row's
entry id (`generations`). `comparison_documents.ts` keeps the row's
presentations across mode, frame, viewport and scheme switches. It discards
them when Refresh, Try again, a new generation, Current or navigation
replaces the comparison. A failure shows the comparison copy with Try again.
The compared frames share one last-scrolled
version (`comparison_scroll_owner.ts`). `comparison_stack.tsx` draws one
frame of Overlay, Difference or Swipe, whose page viewport holds the Before
layer and the Current layer, at half opacity, blended, or to the right of
Swipe's divider of `@mokly/ui/swipe-divider`; `comparison_side.tsx` draws one
version of Side by side in its own canvas frame, with its Before or Current
tag, or the design copy of a missing version that the
[pane layout](../../../../docs/protocol/mokly-comparison-panes.md#layout)
names. `comparison_viewport.tsx` attaches the page viewport and its range
spacer, which `@mokly/ui/comparison-pane` draws inside the canvas frame's
document at the frame's nominal size, to the scroll controller through refs,
and `comparison_frame.tsx` reuses `preview_frame.tsx`'s `SnapshotFrame` and the
read-only guard for each version, marked `data-mokly-comparison-frame` with
`scrolling="no"`. Each version forwards its canvas input with
`listenForCanvasInput` to the `useCanvasFrameInput` hook of
`canvas_frame_input.tsx`, so ⌘ or Ctrl with the wheel, a pinch and the zoom
keys reach the canvas from a pane, Escape and the search keys reach the shell,
and its keyboard focus draws its frame's focus glow.

`comparison_scroll_sync.ts` is the per-section scroll controller behind the
interfaces in `comparison_scroll_types.ts`: it follows each layer document from
commit, measures it (`comparison_section_measure.ts` sizes every spacer to the
section's largest range and paints each canvas), writes each viewport's offset
to its documents, shifts a shorter document's frame by the remainder, adopts
scrolls it did not make, routes keys and anchors, and applies Scroll together
live. `comparison_layer_listeners.ts` attaches its one capturing `scroll`
listener, key listener and reader-action listeners to each pane document and
remembers the last pointer target. `comparison_scroll_mirror.ts` keeps each
viewport's settled offset, links Side by side viewports while Scroll together
is on, compares values rather than using timers, and owns `scrollInstantly`,
which every programmatic scroll uses so a smooth `scroll-behavior` cannot
animate it; `comparison_layer_document.ts` reads a layer document's range,
offset and canvas colour. `comparison_scroll_regions.ts` detects a document's
inner scroll regions and indexes them, `comparison_region_identity.ts` reads
authored names, ids, roles, accessible names and text fingerprints, and
`comparison_region_match.ts` is the pure four-rule matcher; none of them change
the document. A form control hides each member of its form that has the name of
the control, and a named image, form or frame hides one of the document. So the
comparison code reads the members of a compared document and of its elements
with `propertyOf` of `@mokly/frame/internal`. `comparison_region_mirror.ts` collects regions and matches at
most once per measurement, reserves pairs, records each region's last offset
for the echo rule, and writes both axes at once. `comparison_scroll_keys.ts`
maps keys to page steps and `comparison_key_route.ts` finds the region a key
belongs to from the focused element or last pointer target, right-to-left
regions included; `comparison_region_reveal.ts` reveals anchors in their
enclosing regions, innermost first. `comparison_scroll_preference.ts` owns the
`mokly:comparison-scroll-together` value and its stored, in-memory and fixed
stores, on the preferences of `switch_preference.ts`, and `use_scroll_together.ts` reads the one the comparison environment
supplies; the embedded viewer keeps its store above source replacement. No
module reloads a pane presentation when the switch changes. The
[comparison pane contract](../../../../docs/protocol/mokly-comparison-panes.md)
owns presentation and layout, and the
[scrolling](../../../../docs/protocol/mokly-comparison-scrolling.md),
[region pairing](../../../../docs/protocol/mokly-comparison-region-pairing.md) and
[Scroll together](../../../../docs/protocol/mokly-comparison-scroll-together.md)
contracts own the scroll behavior.

`previews.tsx` renders the one previous-version presentation a removed page and
a removed screen share, on the canvas at every width, under the
[removed previews contract](../../../../docs/protocol/mokly-removed-previews.md#behavior):
the host marked by `data-mokly-preview`, which `@mokly/ui/canvas-previous-version`
draws, around `canvas_removed.tsx`. While the request runs, or after it
failed, the canvas of `@mokly/ui/canvas-state` holds that state in place of
the section, with no zoom pill. Once the preview is ready, the section's head
holds the title, the path, the Removed status and the quiet label "Showing
previous version" (`canvas_removed_section.tsx`). `canvas_removed_screen.tsx`
draws a removed screen's section from `canvas_removed_frames.ts`: one canvas
frame for each historical view, Desktop beside Mobile and the Light row above
the Dark row, with a viewport choice that keeps one column, as for a current
screen. A viewport without a historical view holds the note of
`@mokly/ui/canvas-missing-view` in its frames' places; its second sentence
shows only while no frame of the other viewport shows. In the compact layout
the section shows the frame of the selection's viewport and scheme alone,
which the entry bar's picker picks as for a current screen, and the entry
bar names the previous version beside the Removed status while it shows:
`RemovedPreviewStage` reports it through `onShown` to the
`usePreviousVersionLabel` of `canvas_removed_section.tsx`. The
dock's Fit hides while the canvas holds a state, because only a section
registers the canvas. A removed page or
document opens as one reading frame, named by its source file, and a
document's canvas is `fixed`. A previous
version's frame has no frame adapter, so `SnapshotFrame` forwards the canvas
input of each document that it presents with `listenForCanvasInput`, with
the frame element, and the `useCanvasFrameInput` hook of
`canvas_frame_input.tsx`, which the live frames share, routes it through the
`CanvasControlContext` of `canvas_stage.tsx`: a zoom key runs its command,
a zoom wheel or a pinch, a two-finger pinch included, zooms the canvas about
its point in the frame, and the document's keyboard focus draws the frame's
focus glow. Escape and the search keys go to the shell, as from a live frame.
The React
request lifecycle reads preview
data directly from props. It advertises a packaged address only when the accepted
public catalogue publishes one, so a delivery without that descriptor stays
quiet. A removed screen uses the route's held, fenced detail. Its stage waits
for that detail and shows the unavailable state with Try again if the detail fails
or is rejected. Try again requests the route detail again. Page and document
previews fetch their own metadata. If provided, the host transport receives
metadata and historical document reads as `previous-version`. The stage
also waits for its historical documents and offers Try again if a read fails.
The request fencing lives in
`use_removed_preview.ts`; it creates the
shared snapshot-presentation loader for the loaded generation with only the
`before` side enabled, then fetches and validates the historical document of
every shown frame before reporting ready. Only a screen's viewport choice and
a document's preview scheme choose other frames, so only they request
documents again. Each loaded frame receives
only a script-disabled, viewer-origin `srcdoc`, with
`data-mokly-preview-source` naming the immutable snapshot address. The
viewer-owned guard cancels links and forms, scrolls same-document anchors
without native navigation, and restores the accepted presentation after any
later frame navigation. The copy and Try again contract comes from
[`previews/copy.ts`](../previews/copy.ts). After Try again, focus moves to the
loading state and then to the first frame of the section, under the recovery
focus rule: `canvas_removed.tsx` gives its loading state the status ref of
`retry_focus.ts`, and each `SnapshotFrame` of the section offers its frame as
the content.
`views.tsx` uses it for removed pages and `workspace.tsx` for removed screens;
neither offers a compare mode there, while a removed component or variant
offers every mode.
`@mokly/ui/empty-state` draws the loading and unavailable states, and the
note of a missing view keeps the `mbk-preview-note` and `mbk-preview-switch`
classes of `@mokly/ui/preview-state`, which the design catalogue's
stylesheets read.
See [previews](../previews/README.md) for the client side.

See [the package README](../../README.md), the
[viewer contract](../../../../docs/protocol/mokly-viewer.md), and the
[shell design](../../../../docs/protocol/mokly-shell-design.md).

Markdown documents use the reading frame of `canvas_reading.tsx` in both
layouts, with scheme-specific routes; in the compact layout the frame takes
the canvas's width.
`previews.tsx` and `use_removed_preview.ts` select the historical document's
scheme through the same page preview lifecycle. Documents have no viewport or
usage axis; logical links in a document reach the parent shell through the
frame adapter.

### Key Code

- [`canvas_modes.ts`](./canvas_modes.ts) gives the rules of the canvas
  selection in its three modes, `browse`, `inspect` and `compare`: what a click
  selects, what the canvas draws and clears, and where a frame's label selects
  its frame. `compare` selects nothing, and it also serves the previous version
  of a removed entry.
- [`highlight_focus.ts`](./highlight_focus.ts) gives each frame's highlight
  the instances of its depth, and the nested depth that the canvas
  selection focuses.
- [`highlight_label_places.ts`](./highlight_label_places.ts) gives the place
  of each highlight label, which both label layers share, and
  [`use_label_measures.ts`](./use_label_measures.ts) the drawn sizes of the
  labels, the place of the selection's name tag, and the areas of its marks.
- [`frame_highlight_modes.ts`](./frame_highlight_modes.ts) gives the frames
  of the highlight that shows the frame mode of the shown tab, and
  [`frame_modes.ts`](./frame_modes.ts) sends every mode and pick stop.
- [`frame_inspection_claims.ts`](./frame_inspection_claims.ts) owns the claims
  of the inspection operations, and gives a highlight back after a failed one.
  [`inspection_operation.ts`](./inspection_operation.ts) keeps why each
  operation ended, so that an element scroll beside it can tell the failed
  list of its own frame from other work.
- [`frame_element_controller.ts`](./frame_element_controller.ts) gives the
  frame registry its element state, the layer lists of each frame, the
  preparation of an element interaction, and the pick's failed lists.
- [`frame_layers.ts`](./frame_layers.ts) gives the table of one list of a
  frame's layers, by position in tree order and by session id.
- [`element_match.ts`](./element_match.ts) matches a host's element
  description against one list of a frame's layers, and
  [`element_description.ts`](./element_description.ts) gives the parts of a
  description that the layers give.
- [`host_targets.ts`](./host_targets.ts) reads each target that a host gives
  back, a marker's or an element call's, into a checked target with only the
  fields that the contracts name, or into none for a bad value.
- [`frame_element_latest.ts`](./frame_element_latest.ts) matches a frame's
  descriptions in its latest list, and waits for the frame's next list when
  a match turns stale.
- [`frame_inspect_state.ts`](./frame_inspect_state.ts) gives each mount the
  Inspect state of the shown tab, `useFrameHold` the hold of a frame's page
  in Inspect and while a canvas frame loads, and `useHeldFrameRetry` the focus of a held frame's Try
  again.
- [`layers_model.ts`](./layers_model.ts) gives the Layers tree of one frame's
  page: the head's states, the rows, and the inputs of a registry session.
- [`canvas_click_copy.ts`](./canvas_click_copy.ts) gives the copy of an
  instance that a canvas click, or a hover at that point, takes, and whether
  the click names that copy.
- [`canvas_click_selection.ts`](./canvas_click_selection.ts) gives what a
  canvas click selects in each tab and under each claim, by the place of the
  selected component, which the clicks and the hover outline use.
- [`use_canvas_hover.ts`](./use_canvas_hover.ts) gives a container the hover
  outline of its canvas, in the layout that the hook reads: the frame, the
  kind, the name, and the box.
- [`workspace_element.ts`](./workspace_element.ts) gives a workspace its
  hover outline, its selected element, and the press of the holder's chip.
- [`frame_element_details.ts`](./frame_element_details.ts) gives a frame's
  listed layers and its element-details line.
- [`selection_box_model.ts`](./selection_box_model.ts) gives the box of the
  selected instance or element, and
  [`selected_element.ts`](./selected_element.ts) what Selection says of a
  selected element, which
  [`use_selected_element.ts`](./use_selected_element.ts) reads from the
  frame's listed layers.
- [`copy_scroll.ts`](./copy_scroll.ts) scrolls a frame's page to the chosen
  copy of an instance.
- [`workspace_layers.tsx`](./workspace_layers.tsx) draws Inspect's Layers
  tree, [`workspace_layers_input.ts`](./workspace_layers_input.ts) gives it
  the press and the hover of a row, and
  [`layers_frame_rows.ts`](./layers_frame_rows.ts) its rows, and
  [`use_frames_layers.ts`](./use_frames_layers.ts) the Layers models of the
  listed frames.
- [`store_inspect_split.ts`](./store_inspect_split.ts) gives the store
  Inspect's split and keeps it for a standalone shell's origin.
- [`comparison_selection.ts`](./comparison_selection.ts) derives pane
  addresses from each row's view axes and entry paths. In pinned delivery, the
  after pane and a marked before pane share the current document as their
  fetch source. The before pane keeps its snapshot address for presentation.
- [`use_comparison_documents.ts`](./use_comparison_documents.ts) creates the
  loader for each row's loaded comparison. It reports the row ready once
  the loader accepts the presentation for every selected pane address.
