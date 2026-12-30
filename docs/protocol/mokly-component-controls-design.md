# Component Controls Design

## Controls Panel

The Props and controls artboards on Inspect, except the one of a screen
without props, show the Action's variant set on the canvas with a saved
variant chosen: its Light frame is selected, and the
[Props tab](./mokly-component-inspector-sections.md#props-tab) of Selection
holds the controls of that variant. Their Inspect holds the Layers tree at its
top, with a row for each frame of the set and the selected frame's row open,
then the Selection section on Props. The Action renders no registered
component, so its Layers tree lists elements alone under the frame. A desktop
render draws the right panel beside the canvas, and a mobile render opens the
panel sheet at Props over the chosen frame. The two states of the static build
on the Browse tab show the same chosen frame, as the
[owning catalogue](#owning-catalogue) says. The
[workspace design](./mokly-component-workspace-design.md#frames-filter-and-highlighting)
gives the Frames filter and highlighting.

The Action fixture demonstrates text (label), boolean (disabled), numeric
(corner radius), select (emphasis), and optional text (hint). Its typed saved
variants and state fixtures supply both control values and preview props. Default
and Disabled each declare their complete values. Action's own entry holds the
keys that every saved variant sets, with Default's values; Secondary sets no
hint, so the parent's hint is unset. These extended design props are
illustrative consumer metadata, not a new package API.

Each control is one compact row: its name in a label column, 92px wide in the
right panel and in its bottom sheet, its value, and a narrow column for Undo.
The help and the error follow under the value. Controls are 26px high, and 32px
high in the compact layout. Numeric controls show their supported range. An
invalid field keeps the entered value and shows its error. A prop without a
control is a row of the same form below the fields, with its value as code. The
heading `Edit props` is only for assistive technology, because the tab already
names the section.

An optional prop without a value shows a dashed line with `Not set` and the
action `Set`. A set optional prop has a × after its control, which unsets it.
Unset differs from an empty string. Both are the one check box `Set label` for
assistive technology. A required prop has no `Set`, so without a value it shows
its empty control. An edit without that value has the field's error, which names
what the field takes, such as `Enter up to 80 characters.`

- Decision by Cal on 2026-12-23: compact rows, an amber mark and an Undo on
  each edited prop, and the same amber dot in Layers. This form serves a page,
  a variant, and a component on a page, so that the product keeps one form.

A component page edits props in place: Props shows the controls of the entry
that it edits, which on a variant set is the variant of the selected frame.
Decision: no separate Edit props link, because Props already holds the
controls. `app/viewer/props/editing` depicts Default chosen on the Action's
variant set, on Inspect. Its Browse tab opens
`app/viewer/stage/component-set/default`, the same choice on the Browse
tab, whose Variants list opens Default and Disabled.

An edited prop has an amber name, an amber control edge, and an Undo button,
which takes back that prop alone. The Undo button and the count in the foot say
the same without colour. The foot shows `2 props edited` and Reset, and neither
of them while no prop is edited. The [Layers tree](./mokly-viewer-layers.md#rows)
marks what the reader edited with an amber dot, whose name is `Edited`. Reset
restores the saved props of the entry that Props edits: a component's own
props, or the full saved variant. Navigating to a different variant entry
replaces temporary edits with that entry's complete values. Controls do not
create a saved variant or change source files. Viewport and theme selection
keep edits in the target runtime; navigating to another entry or entering a
comparison discards them.

Pending state keeps the last valid preview visible and shows Updating preview.
In the compact layout that status is a pill at the top of the shown frame,
above the open panel sheet.
Rendering failure also retains that preview, with Try again and Reset actions.
The alert of a failed render or an invalid value names the props that the
preview shows. It names the last valid props while at least one shown frame
of the edited entry shows an
[accepted render](./mokly-component-controls.md#rendering-boundary) of an
edit. Otherwise, it names the saved props. `app/viewer/props/states/error`
depicts a failed first render. `app/viewer/props/states/later-edit`
depicts a later edit that failed after an earlier edit rendered. Its fields
keep the later edit, and its frames keep the earlier one.
Try again returns to the pending design state of the same edit.
`app/viewer/props/states/later-pending` keeps the later edit in the fields
and the earlier edit in the frames. A comparison shows the
saved variant, and Props edits the current frames that Inspect shows. Published
saved-variant designs keep values readable and variant links usable; their
secondary guidance is Open this catalogue locally to edit props. Switching
between the published Default and Disabled examples keeps both views read-only.
While no live descriptor is installed, the fields are read-only under
`Preparing to edit props…`; a refetch keeps the installed capability, so the
fields stay editable. When editing cannot start, `Editing could not start.`
offers Try again, which fetches the live descriptor again. Until all route
details arrive, Props shows `Loading props…` and no fields. A current
component variant waits for its family file, which holds its parent too. A failed
load shows `Props couldn’t be loaded.` with Try again after all route details
settle. A removed entry, a
component without declared controls, and an entry without props show read-only
text, not fields. Merged props that fail as a whole highlight no field; the
alert names the failure, and Reset in the foot is the one action. An expired
temporary preview keeps the edits, shows the saved props, and offers Update
preview. A
number field's help and error name its bounds and its step. After Undo, focus
moves to the control of that prop, or to its Set check box while it has no
value. After Reset, the Try again of a failed render, or Update preview, focus moves to the
Props heading; after a start retry, to the status
that replaces the button, and to the heading when that status leaves; after
the Try again of a failed load, to `Loading props…` and then to the panel
heading, as the [viewer's recovery focus rule](./mokly-viewer.md#package-and-props)
says. The rendered UI shows no
environment badge and no implementation detail.

Mockup inputs keep native semantics. Authored links connect edited, reset,
variant, pending, failure, preparation, comparison, read-only, and recovery
examples. Those links and
native input editing demonstrate the design; they do not render edited props
through Serve or make a static preview reactive.

## Owning Catalogue

The `Props and controls` folder of the Canvas family, `app/viewer/props`,
owns the states of the Props tab. The
[component design inventory](./mokly-component-design-inventory.md#owning-catalogue)
lists its five screens and fifteen saved variants. Each screen holds one kind
of state: `editing` the edits of Default and their reset, `states` a render in
flight and its failures, `preparing` the start of editing, `read-only` the
static build and an entry without props, and `loading` the route's details.
The static build also has two states on the Browse tab,
`app/viewer/props/read-only/browse` and
`app/viewer/props/read-only/disabled-browse`. Each shows Default or
Disabled chosen in Variants, with its frame selected. Its Inspect tab opens
the read-only Props of the same variant, and its Variants rows of Default and
Disabled open these two states, so a reader who switches variants in a static
build never reaches an editable form. Every entry renders in both viewports
and both schemes, and its files derive from its path under the
[artifact path contract](./mokly-artifact-paths.md).
The catalogue provides state navigation without adding a footer to the
rendered artboard.

Other Canvas artboards show the Props tab too: `app/viewer/inspect/props`, a
screen's own props with its frame selected,
`app/viewer/inspect/selection/props`, the form of a selected instance, and
the states of `app/viewer/instances`, where that form holds
[edits](./mokly-component-instance-edits.md). The other artboards of Inspect
with a selection show Detail.

No artboard draws a component without declared controls, because every
component of the example declares controls.
