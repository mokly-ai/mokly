# Changes Screen Controls

Status: When a changed component affects only a component's Mobile view, that component's detail stays comparison-eligible, and the Affected link to that view still carries comparison intent. The shown-view rule item (`plans/follow-ups/shown-view-rule-has-two-copies.md`) limits both to the views that the frames show.

Continuation of [Changes serving](./mokly-changes-serving.md).

## Screen controls

The status beside the title and the compare modes describe the views actually
shown, not the entry-wide result or merely the requested axes. A Dark
selection on a light-only screen therefore resolves to its Light view for
status, control marks, and comparison presentation while retaining the Dark
control state and the visible Light-only fallback label. With one view shown,
the view's review state maps `changed` to Changed, `added` to Added, `removed`
to Removed, and `unchanged` or `ignored-only` to Unmodified. While several
views are shown, the shown status is Changed when any shown view is Changed,
else Added when any is Added, else Removed when any is Removed, else
Unmodified. Comparison eligibility follows
that shown status under the kind rule: Changed is eligible, and
Removed is eligible only for a component. Thus an entry with
changes can show Unmodified with no compare modes while the marks on the
Frames filter's toggles point to the views that changed. Changed
components make the one exception: when the entry detail marks the entry
comparison-eligible, an Unmodified view whose usage holds a changed component
that the detail's `relatedComponents` names stays eligible while it shows
Unmodified. This holds in or out of Changes: for an entry that Changes does not
list, a pure move, a component variant, and an entry whose other views changed
alike. While several views are shown, one eligible shown view makes the
comparison eligible.

The index and the entry details publish their comparison flags under the same
kind rule, for the views that the entry's frames show. The frames of a screen
show every view. The frames of a component show only its Desktop views,
because each row of its [variant set](./mokly-shell-canvas-stage.md#section)
shows only its
[desktop view](./mokly-component-explorer.md#catalogue-and-component-pages).
A view's `comparison.eligible` is true exactly when the kind rule makes its
`comparison.kind` eligible and the entry's frames show the view. A component's
Mobile view is therefore never eligible. A ready component record is eligible
exactly when one of its views is eligible. The record's `comparison.kind`
aggregates the review states of all its views, not the entry's `changes.kind`,
so a record whose `comparison.kind` is Changed can be ineligible. The detail's
`workspace.comparisonEligible` is true when one of the views that the entry's
frames show is eligible, or when a changed component's Affected link to one of
those views is eligible under the Affected link rule below, with the entry's
own usage of that view as the proof. The core's index readers reject a
component's eligible Mobile view. They also reject a ready component record
that is eligible while none of its views is eligible, that is ineligible while
one of its views is eligible, or that is eligible with a `comparison.kind`
other than Changed or Removed. Decision: each published flag is true only when
a reader can select that comparison, so that the flags, the viewer, and the
[before side rule](./mokly-comparison-serving.md#before-side-of-a-build) give
one answer. Flags from the aggregate kind of the entry were rejected, because
they mark comparisons that no reader can select, such as a change only in a
component's Mobile view, or a new Dark view beside an Unmodified Light view.

Per-view evidence is authoritative only when it names every effective view in
the current selection. Unknown, pending, or partial per-view evidence preserves
the selected entry's fallback status and comparison eligibility as two
independent values. In particular, a Changed fallback status must not turn an
explicitly ineligible public selection into an eligible comparison. Switching
viewport or requested scheme recomputes the effective views, status, marks, and
eligibility without a page load, as does a background evidence refresh;
selecting a sibling variant is navigation to that entry.

Controlled selection and comparison deep links use the same decision; a deep link is honored only after it confirms eligibility. Nonmatching
evidence uses the fallback decision.

Eligible views offer the five compare modes in the [Changes
section](#changes-section). A shown status of Added offers none, because an
added view has no earlier version. Unmodified views that use no changed
component retain their current preview without compare modes; removed screens
show their [previous version](./mokly-removed-previews.md) without them.
Affected consumers can compare actual rendered differences while their views
stay Unmodified, and an affected-only consumer stays outside Changes. On a
component's [variant set](./mokly-shell-canvas-stage.md#section), each shown
row is its own entry and decides its own comparison under the rules above, from
its own shown views and its own entry detail. The set offers the five compare
modes while any shown row compares, whatever the routed entry's own status. A
row that does not compare keeps Current, its current frames, while a mode
shows. A screen, and a removed component or variant, which
has no current frames, offer the compare modes from their own shown views
alone. Decision: the shown rows of a set decide its compare modes, not the
routed entry alone, because the canvas shows every row and each
row compares on its own; the routed entry alone would hide a changed variant's
comparison on the route of its unmodified parent or of an Added sibling.
Current is selected initially, including after navigation to another section
and after reload. Selecting the Changes filter, opening a current screen,
changing its viewport or color scheme in Current, and receiving a watched
update do not generate comparison snapshots in development; opening a removed
entry is the one selection that requests its historical preview. A static build
with Changes prepares snapshots at build time, but never fetch or render them
while browsing in Current. The first explicit diff selection requests the
comparison in either delivery mode. Returning to Current cancels pending UI
work and restores the current screen. Navigation must never let a late
comparison response replace another screen. Shell-owned links carry comparison
intent only when the destination view is eligible. An eligible Affected link
names a view that its destination can compare: a Changed view, or an Unmodified
view whose usage holds the changed component. An Added view is never eligible,
so its Affected link opens Current without a comparison query.
The destination revalidates that eligibility before honoring a
comparison query, so stale, manually edited, or historical URLs cannot bypass a
current-only state or trigger a hidden comparison request. It honors the query
once for each navigation, when that eligibility is first known, by selecting
the Browse tab and Side by side. A watched update or a later eligibility change
never applies it again.

When a ready classification marks only some of a screen's views changed, the
[Browse tab](./mokly-component-inspector-design.md#browse) says so rather than
leaving the reviewer to find the difference. A toggle of its
[Frames filter](./mokly-shell-canvas-stage.md#frames-filter) that hides a
changed view is marked. A click under Changes never changes the Browse tab's
selection: a row, a Variants link, or a stepper step that the reader activates
while the Changes filter is selected keeps the sticky viewport and scheme, as
an activation under All does. Only a viewport or a scheme that the link's URL
names changes them. An unmodified parent row opens the parent under
[variant navigation](./mokly-variant-navigation.md#changes-rows).
Decision by Cal on 2026-12-21: a click under Changes keeps the Browse
selection (rejected: open the destination's first changed view), because the
Frames choice is the reader's, and its marks already name a changed view that
the choice hides.
These marks apply in a static build with Changes as well as in Serve.

Diffs render in the frames of the canvas, with the catalogue and the right
panel retained. Each shown frame of a compared row compares its own view, and
a row that does not compare keeps its current frames. Snapshot frames
follow the [pane](./mokly-comparison-panes.md) and
[scrolling](./mokly-comparison-scrolling.md) contracts: script-disabled,
frame-sized documents with inert links and aligned regions. Overlay,
Difference and Swipe show both versions inside each compared frame;
Side by side shows the two versions of one chosen frame next to each other.
Missing panes stay explicit, dimensions match, and only Current offers pixel
measurements.

Loading, unavailable, and failed comparison states use plain product copy.
Failure offers a retry. All and Changes share the same comparison eligibility.
Removed screens remain discoverable in Changes without offering a comparison;
they show their [previous version](./mokly-removed-previews.md) instead of a
current preview. Dependency and ignored-region
evidence stays secondary to the screen preview. Evidence availability is
independent of comparison-mode eligibility and of the right panel's tab; Added
and Removed screens can retain factual evidence without gaining comparison
modes or a Changes section.

## Changes Section

The Changes section of the [Browse
tab](./mokly-component-inspector-design.md#browse) stands directly below the
entry's head and above Variants. It holds, in this order: the heading
`Changes`, one host slot, the compare modes, and the comparison details. It
shows only for an entry with a version before and a current version to compare,
or with a change that it can name:

- A screen or a component has the section while the canvas offers its compare
  modes under the [screen controls](#screen-controls). So a changed entry, an
  entry that only a changed component affects, a variant set while a shown row
  compares, and a moved entry with edits have it. A removed component or
  component variant has it too, because its previous version shows only in a
  comparison.
- An added screen, a removed screen, and an entry without a comparison have no
  section. A removed screen shows its [previous
  version](./mokly-removed-previews.md) on the canvas.
- A changed page has the section while its details list a changed file. The
  section then holds no compare modes.
- A use case has the section while one of its steps changed. The section then
  holds the open `Changed step:` lines, with no fold and no compare modes.
- A document, a removed page, and a removed use case have no section.

A sentence that only repeats the status, such as `Rendered content changed.`,
gives a page, a document or a use case no section.

A host fills the slot through the `changesStart` key of the
[viewer's slots](./mokly-viewer.md#rendered-features-and-slots), and Mokly
Cloud places its check there. The open-source shell leaves the slot empty, and
an empty slot takes no space. The slot shows only with the section.

The compare modes are one row of icons in the order of their keys: Current (1),
Side by side (2), Overlay (3), Difference (4) and Swipe (5). Each icon takes
the mode's name as its accessible name, and its [key
tooltip](./mokly-shell-key-sheet.md#key-hints) shows that name and its key. The
icon of the shown mode is marked current. While the Browse tab is selected and
shows the compare modes, each key selects its mode, under the [shell
keys](./mokly-shell-keys.md) rules.

While the Browse tab is selected, the compare mode decides what the canvas
shows. In Current, the page takes input as the [clicks of the Browse
tab](./mokly-viewer-selection-canvas.md#clicks-by-tab) say. In every other
mode, a comparison shows. Inspect and each host tab always show the current
versions. The chosen mode and its loaded comparison stay, so a return to the
Browse tab shows that mode without a new load.

Side by side adds a chip for each frame of a compared row, such as
Desktop · Light, and the chosen chip names the compared frame.
Every mode other than Current adds the Scroll together switch, which `s`
turns on and off. In these modes, Refresh shows while a compared row holds a
loaded comparison, and `r` acts as Refresh while it shows. So Refresh is
absent before the first comparison arrives and after every compared row
[failed](./mokly-comparison-panes.md#lifecycle). The
[comparison panes](./mokly-comparison-panes.md#layout) define what each mode
shows.

The comparison details stand last, in a fold named `Comparison details` that
starts closed. Its head counts the changed files that the details list, such as
`1 file`, and gives no count when they list none. The fold shows once the
entry's detail gave a fact, so while the detail loads, and after it failed, the
section holds the compare modes alone. The fold holds the evidence
of the [comparison details
design](./mokly-component-workspace-design.md#comparison-details). Decision by
Cal on 2026-12-24: a closed fold under the compare modes. A summary line that
opens, a last section of the Browse tab, and a row in the entry's details were
rejected.

## Change Stepper

The change stepper is a raised pill on the canvas, left of the
[zoom pill](./mokly-shell-canvas-stage.md#canvas). It reads `Change N of M`:
the entry's place among the entries that the Changes filter lists, in the
filter's order. Previous change and Next change open the entry before and after
it. The first entry has no previous change and the last entry no next change,
so those controls are disabled.

- It shows for every entry that the Changes filter lists, added and removed
  ones included, under either filter and in every tab. An affected entry
  outside Changes has none.
- It keeps its place while an entry loads and from one entry to the next, so
  that repeated presses need no move of the pointer. The zoom pill keeps its
  own place beside it.
- Where the canvas between the floating panels is too narrow for both pills,
  the stepper stands above the zoom pill.
- In the [compact layout](./mokly-shell-device-chrome.md#compact-layout), it
  stands above the dock. As the dock, it hides while a sheet is open. It gives
  its place to the pill that names the selection.
- It has no keys. Decision: `n` and Shift+N always step the rows of the
  catalogue, while the stepper also reaches the changed variants, which those
  rows do not list.

Decision by Cal on 2026-12-24: the stepper is its own control at the left of
the zoom pill, so that the zoom pill stays in place. A stepper joined to the
zoom pill, and one at its right, were rejected.

Serving and comparison-engine behavior continues in
[Changes Serving And Comparison](./mokly-changes-serving.md).
