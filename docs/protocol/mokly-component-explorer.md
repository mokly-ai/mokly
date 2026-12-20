# Component Pages And Screen Inspection

Status: A use case offers no Highlight components yet, so its labels, which only draw, do not show. The use case highlight item (`plans/follow-ups/use-case-highlight-unavailable.md`) adds it.

## Catalogue And Component Pages

Components are a distinct entry kind in a dedicated collapsible Components
section, with a component icon and the same All/Changes filter, count, search,
tags, breadcrumbs, path chip, and responsive navigation. Screens, whole-document
pages, documents, and use cases stay in the sibling Specs section. Both sections
are views of the one path-derived [catalogue tree](./mokly-catalogue.md#tree)
filtered by kind, so a folder holding both kinds appears in each with its own
children, and folder rows only expand or collapse under the
[folder row rules](./mokly-folders.md#rows-and-clicks). No separate explorer
application or invented Components folder exists; a component library is
conventionally a root with `path: "components"` under the
[configuration contract](./mokly-configuration.md).

A component page shows the component on the
[canvas](./mokly-shell-canvas-stage.md#section) and in the
[right panel](./mokly-component-inspector-design.md#right-panel). Every
component is a render over props under the
[entry props contract](./mokly-entry-props.md): the parent entry has its own
views, rendered from its own props, and each saved variant is an entry at the
parent's path plus its slug. A component opens as its variant set, and the
Variants section of the
[Browse tab](./mokly-component-inspector-design.md#browse) lists its saved
variants. A saved variant's page
opens its parent's variant set with that variant's Light frame selected. The
heading uses the parent component's title on the parent page and on every
variant page. The path chip, status beside the heading, Details, and URL
describe the shown entry. A screen variant keeps its own title as the heading.
A component's frame shows its desktop view, sized to its content, so a small
component takes the space that it needs without implying that it is a whole
phone screen. Controls never modify consumer props to fit a frame. Long or
full-width components stay inspectable through pan and zoom.

The [Frames filter](./mokly-shell-canvas-stage.md#frames-filter) in the Browse
tab chooses the shown frames. The
[preview scheme rules](./mokly-shell-device-chrome.md#color-scheme) give the
standalone Appearance selector and the Dark preview control of an embedded
host. In the [compact layout](./mokly-shell-device-chrome.md#compact-layout),
the right panel opens as the panel sheet: a rounded, non-modal sheet with
compact and expanded snap heights, safe-area spacing, pan gestures, and an
accessible size toggle. Its tab strip and close control stay outside the
scrolling body. Closing the sheet keeps edits, and reopening shows them. The
mockups draw each sheet at the height that its state gives; gesture handling
belongs to the runtime.

Each component variant is an entry, nav, search and Changes row, and `mock:`
target under the [variant contract](./mokly-variants.md). A variant's page is
addressed by its own path, so URLs and Back/Forward need no query parameter.

The [component page comparisons](./mokly-component-page-comparisons.md) fix
when a component page offers its compare modes, the status beside its title,
and the links to a component parent or a variant.

The [Browse tab](./mokly-component-inspector-design.md#browse) and
[Inspect](./mokly-component-inspector-design.md#inspect) hold the sections of
the inspector design. Comparison evidence, such as rendered-resource evidence,
follows the
[Changes and evidence](./mokly-component-inspector-design.md#changes-and-evidence)
rule. Comparison details use validated reasons, paired prop values, and
related changed components; they never infer visual explanations from pixels
or add a banner above the canvas. Usage contains Used by screens and
components. These lists come from the
[entry details](./mokly-entry-details.md#usage-lists): the usage lists
`usedBy` and `affected` of the family file, and the `relatedComponents` and
`inputChanges` of the entry. A changed component also exposes Affected
screens. A current component variant shows its parent's Used by and Affected
lists, which its family file holds. Its related changed components and input
changes stay specific to its own views. A removed variant shows its own
lists. Removed consumers link to their Removed state, which keeps their
comparison evidence. Lists distinguish direct and transitive use and show
actual instance and view counts without counting reused flow frames as
additional screen uses. Empty lists have explicit empty states. The
[inspector design contract](./mokly-component-inspector-design.md) defines the
shared layout and native mockup behaviour; runtime keyboard focus and Escape
handling belong to the shell.

The index carries no usage, so no cross-route list is derived from it. Until
all route details arrive, Usage shows `Loading usage…` with no counts, list
headings, rows, or empty state. A current component variant waits for its
family file, which holds its parent too. A detail that fails to load or is rejected
leaves the entry unavailable with a retry control under the shell delivery
contract. Retry preserves the state of the inspector and local edits. Only a
ready detail with a complete workspace may show the zero-consumer state.

## Components In The Screen Inspector

The [Layers tree](./mokly-viewer-layers.md) at the top of Inspect shows the
registered component instances of one frame's view, from the view's `usage` in
the entry detail, where they sit among the page's elements. Its
[head](./mokly-viewer-layers.md#head) holds the count of the instances and
their components, and the waiting, empty, and unavailable states of that
usage. A component row of the tree selects its instance on the tree's frame,
as a click does under the
[canvas selection](./mokly-viewer-selection-canvas.md#clicks-by-tab).
Inspect's Selection section then shows the data and the slot references that
the instance's owner supplies, with a link to its component page. Decision:
Selection has no Highlight action of its own, because the canvas outlines the
selected instance and the Highlight components switch highlights every
registered instance. Unrendered conditional branches do not appear.

Pending usage is neither empty nor unavailable. The Highlight components
switch uses `Waiting for the component preview.` until ready usage is adopted
into the mounted frame, as the head of the Layers tree does. Usage adopted
during mounting reaches the frame before it is ready, so Highlight cannot use
older usage. A detail that fails to load keeps inspection unavailable and
offers recovery through the entry's retry control, never the empty-view copy.

Repeated instances stay individually selectable. Selecting an instance reveals
its props and allows opening the canonical component page without losing the
screen's navigation history. Raw source paths and identifiers stay secondary
metadata; visible labels use the component title and instance label.

Selecting a component-page Used by link opens the owning screen in Current
with its instance selected. A current consumer's link names the screen and the
instance only, so the destination keeps the reader's viewport and preview
scheme. It is selected on the shown frame of that view, Mobile for Both, else
on another shown frame. When no shown frame holds it, the canvas shows the
viewport of a hidden frame of a shown scheme that holds it, Both on the wide
canvas, and selects it there. Decision: the link names no view (rejected: the
first recorded view, almost always Mobile and Light), because one row stands
for every view of its consumer. An Affected or a removed consumer's link names
its recorded view, because it opens that view's comparison. The link selects
Inspect, which shows the instance in its Selection section, under the
[right-panel rules](./mokly-component-inspector-design.md#right-panel).
Multiple matching occurrences stay selectable. Route query values reference
validated instance keys of the [instance contract](./mokly-instances.md) and
cannot introduce arbitrary DOM selectors or file paths.

## Highlight Components

The Frames filter of each screen and component page holds a keyboard-operable
Highlight components switch with an accessible checked state. The filter sits
in the [Browse tab](./mokly-component-inspector-design.md#browse), and the
switch keeps one state in every tab. It starts off. A component page
highlights the registered components that its frames render; when they render
none, the switch stays disabled and states that reason. While no
[comparison shows](./mokly-changes-controls.md#changes-tab), turning it on dims
each shown frame, and its registered component regions keep their original
appearance. Outlines and labels identify visible regions. The
[inspection boundary](./mokly-component-inspection-boundary.md) fixes how the
shell draws the masks, where their bounds come from, and which frames it
inspects. Below 60% zoom the labels hide, under
[tags at a small zoom](./mokly-viewer-selection-presentation.md#tags-at-a-small-zoom),
so a fitted canvas can offer no label.

Initially highlight outermost visible component boundaries. The Browse tab
shows no Layers tree, so its highlight draws the outermost components. In
Inspect, selecting a nested component focuses the highlight on its instance,
so a large shared container does not make every nested control
indistinguishable. A row of the [Layers tree](./mokly-viewer-layers.md) or a
highlight label can make that selection. A selected element focuses the
highlight on its
[holding component](./mokly-viewer-element-selection.md#terms) when that
component is nested, as a selection of that component does. An element of an
outermost component, or of the entry, leaves the highlight on the outermost
components. Opening or closing a Layers row selects nothing, so it does not
focus the highlight.

At the nested depth, the highlight draws the component that it focuses on and
its siblings, the other components that the same component holds, with their
labels, and the rest dims again. Each label stands where the
[label rule](./mokly-component-workspace-design.md#frames-filter-and-highlighting)
puts it. The
[canvas selection](./mokly-viewer-selection-presentation.md#selected-instance)
says where the selection's tags stand, and when a label gives way to them.
Sibling or repeated instances stay independently selectable through outlines
and the Layers tree.

Decision of the element inspection orchestrator on 2026-12-03: only a selection
focuses the highlight, and the opening of a Layers row does not. The focus
selects its instance, and the tree's Right key opens a row, so a focus on
opening would select each row that a keyboard reader opens.

While the switch is on, the selected tab sets what a click on a frame does,
under the [canvas selection](./mokly-viewer-selection-canvas.md#clicks-by-tab):

- In the Browse tab, every highlight only draws its masks and its labels.
  Every click outside the labels reaches the page, so its links follow. The
  frames stay in mode `off`, so hover and click report any component under the
  [highlight rule](./mokly-viewer-selection.md#selection-events-and-imperative-use)
  of the selection contract, which records this decision of Cal.
- In Inspect, a click selects highlighted components only. A click on an
  outlined region selects its instance, and Selection shows the instance. A
  component row of the Layers tree selects its instance too.
- In Changes, a click on an outlined region does not follow its product link,
  and it selects nothing. Normal frame navigation returns when the switch is
  off.

A highlight label is a shell control over the frame, except in
[an entry without an Inspect tab](./mokly-component-inspector-design.md#right-panel),
such as a use case. There a label only draws, and the clicks over it reach the
page. A label that is a control takes the clicks over its own area, also where
it covers a page link. In Inspect, it selects its component. In the Browse tab
and in Changes, it selects its component and selects Inspect. Decision of the
element inspection orchestrator on 2026-12-02: a label in the Browse tab also
selects Inspect, because the selected component shows in Selection, which
Inspect holds.

Decision of the element inspection orchestrator on 2026-12-08: a label in
Changes also selects its component and selects Inspect, for the same reason,
and because Changes draws no component selection. A selection that Changes
neither draws nor shows, and a label that only draws in Changes, were
rejected.

Escape ends the highlight in every tab. In the Browse tab, it returns focus to
the switch. In Inspect and in Changes, where the switch does not show, focus
stays where it is. When one of the highlight's labels has focus there, focus
moves to the selected tab of the right panel, because the label goes with the
highlight. Decision of the element inspection orchestrator on 2026-12-08: the
selected tab takes that focus, because it names the mode that the label press
opened. Focus that falls to the page body, and a label press that moves focus
to Selection, were rejected.

When a press on a focused label selects its instance in Inspect, the label
gives way to the selection's name tag, so focus moves to the selected tab of
the right panel too. Decision of the element inspection orchestrator on
2026-12-09: the selected tab takes that focus, because it names the tab that
the press opened, as after an Escape. Focus that falls to the page body, a
focused label that keeps its chip, and focus to Selection were rejected.

Selection is exposed through the Layers tree so neither
hover nor pointer precision is required. Labels must not rely on colour alone.

Turning off highlighting removes all masks and listeners and returns the
unmodified screen. Route changes and a full page load turn it off and clear
stale instance selection. A viewport or theme change rebinds usage to the new
document; preserve a selection only if its identity still exists. When a
[comparison shows](./mokly-changes-controls.md#changes-tab), highlighting
turns off. The switch is unavailable while it shows, and its snapshots stay
unmodified. Removed screens also disable it because there is no current
preview to inspect.

## Mockups

The [Canvas design inventory](./mokly-shell-canvas-inventory.md) depicts the
variant set, the Browse tab with Highlight components, Inspect with the Layers
tree and the highlight's nested depth, and the selection. The
[component design](./mokly-component-design.md) depicts these pages in mobile
and desktop artboards under `viewer-design/canvas/components`: a changed component's
comparison on its variant set, its Usage and Affected screens, a removed
variant, screen inspection while usage waits or is unavailable, and Usage that
loads or failed. The
[controls designs](./mokly-component-controls-design.md) under
`viewer-design/canvas/props` belong to the inspector. Local Serve implements those
controls. The [shell design](./mokly-shell-design.md#design-mockups) names the
states that the Canvas screens do not draw.
