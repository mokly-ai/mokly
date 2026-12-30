# Component Instance Edits

This continues the
[component controls contract](./mokly-component-controls.md). In Serve, a
reader changes the props of a component inside a page or a component, in
place. The edit is temporary, and no source file changes. For example, a
reader selects the Action on Welcome, types another label, and the page shows
that Action with the new label.

- Decision by Cal on 2026-12-23: the reader changes the props of a component
  in place, inside the page. A link to the component's own page, and props that
  stay read-only inside a page, were rejected.

## Form

The [Props tab](./mokly-component-inspector-sections.md#props-tab) of a
selected instance holds the same form as the Props tab of an entry, under the
rules of the [controls design](./mokly-component-controls-design.md). The form
follows the [rendering boundary](./mokly-component-controls.md#rendering-boundary).
When it is read-only, Props lists the instance's props and slots.

The fields come from the prop schema, the controls, and the control order of
the component. Its [detail file](./mokly-entry-details.md#files) holds them,
and the page's own route does not load that file. The viewer requests it when
the reader selects the instance. Until it arrives, Props shows
`Loading props…`. After a failed load, it shows `Props couldn’t be loaded.`
with `Try again`, whose focus follows the
[controls design](./mokly-component-controls-design.md). The load of this file
never holds back the page or the entry's own Props. When a publication replaces
the details, an open form keeps its fields until the new file arrives.

The fields start from the props that the shown view gives the instance. Below
the fields, a list named `Read-only props` holds the props that no control
edits, and the names of the supplied slots. Reset names the instance id, such
as `Reset to details`, and restores the props that the view gave it.

## Several Edits

An edit belongs to the entry or to one instance. The edits of the entry and of
its instances add up, and each render shows them all. A selection of another
item keeps every edit. Undo takes back one prop. Reset takes back the edits of
the selected item only, and the edits of the others stay. All edits of a page
go when an edit of the entry goes: at a navigation to another entry, at a
reload, and when a comparison shows.

An edit names its instance by its [key](./mokly-instances.md). The key covers
no viewport, no colour scheme, and no props. So one edit reaches each shown
frame, and it reaches each place where a component renders the same slot content
again. An edit of one instance can change which instances the page
renders, because a component can render others from its props. An edit whose
instance the page no longer renders has no effect, and it applies again when
the instance returns.

A value that is not valid shows its error at its field. The instance then
keeps its last rendered props, and the edits of the other items still render. A
failed render keeps the last valid preview, and the form of each edited item
shows the alert of that render.

A publication can change the prop schema of an edited component. The viewer
then checks each edit of that component against its new detail file, also when
the instance is not selected:

- After a publication, an instance keeps its last rendered props only when they
  fit the new schema. The check covers each prop on its own. A value that does
  not fit stays in its field with its error, and the render uses the last
  rendered value of that prop when it still fits. The other edits of the
  instance still render.
- A prop without a control leaves the edit.
- A prop that the reader unset can become required. Its field then shows its
  empty control with an error, and the prop stays out of each render. The edit
  stays until the reader enters a value or takes it back with Undo.
- A select keeps the edited value at its new position in the list. A value that
  the list no longer has shows its error, and it applies again when a later
  list has it.
- When the kind of a control changes, the prop leaves the edit unless the new
  control takes the same value.
- Until the new file arrives, and after a failed load, the edit stays out of
  each render. The edits of the other items still render. A Reset or an Undo of
  another item takes effect at once. After a failed load, a later publication
  with another file loads that file, as the
  [fetch rules](./mokly-shell-fences.md#fetch-and-fences) say.
- When the catalogue no longer lists the component, its edits go, also while the
  file of the page loads.

In the [Layers tree](./mokly-viewer-layers.md#rows), an amber dot marks the
row of each instance with an edit. When the entry's own props hold an edit,
the row of each frame that shows that entry has the dot too.

## Request

The [render request](./mokly-component-controls.md#rendering-boundary) carries
the edits of instances in `instances`, by instance key. Each edit names the
path of its component and its overrides, in the form of the entry's own
overrides. An absent `instances` means none.

Serve rejects the whole request as invalid input when an edit breaks one of
these rules:

- The key is 64 hexadecimal digits.
- `componentPath` names a current component, not one of its variants.
- A control of that component edits each named prop.
- A `set` value fits the control and the prop's schema.
- `unset` names an optional prop.

The viewer checks only the props of an instance that the reader changed. The
page gives the other props, so their values add no error and no override.

The render capability of the
[live descriptor](./mokly-shell-delivery.md#live-descriptor) carries
`instances: true`. An embedded viewer can be newer than the Serve that it
follows, and an earlier Serve rejects a request with `instances`. Decision: an optional
field, not a new version of the descriptor, because an earlier viewer ignores
the field and still edits the entry's own props.

The entry's own `overrides` can be empty, also when the entry declares no
props. Serve does not check that the view renders an instance with the key,
because only the render finds the instances.

## Render

The edit applies where the render makes the instance: in the core for an
[HTML component](./mokly-html-components.md), and in the
[sidecar](./mokly-sidecar.md#methods) for a component of a JavaScript entry
and for a [story component use](./mokly-story-component-uses.md). The instance
takes the props that its owner passes to it, then the edited values in place of
its own, and without the unset props. It keeps its slots, its id, and its key.
An edit applies only to an instance of the component that the edit names. The
usage of the response reports the edited props. The viewer keeps the value of
each edited prop from before the edit, for Undo and Reset.

The render follows the rules of the
[control requests contract](./mokly-component-control-requests.md), and a
render with an instance edit never enters a cache of saved views.

## Mockups

`app/viewer/instances/editing` depicts an edited Action on Welcome. Its
variants depict two edited components and a component after its Reset. The
[component design inventory](./mokly-component-design-inventory.md) lists them.

## Related Docs

- [Component controls](./mokly-component-controls.md)
- [Component controls design](./mokly-component-controls-design.md)
- [Component control requests](./mokly-component-control-requests.md)
- [Component instance identity](./mokly-instances.md)
- [Layers tree](./mokly-viewer-layers.md)
