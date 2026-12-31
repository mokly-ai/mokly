# Runtime Browse Shell

Status: Live screens on the live port of Serve wait for Milestone 7 (`plans/live-screens.md#milestone-7-serve`) and Milestone 8 (`plans/live-screens.md#milestone-8-viewer-and-frames`) of the live screens plan.

This page continues the [runtime contract](./mokly-runtime.md) with the
Browse shell that Serve and `build` deliver.

## Browse Shell

The Browse shell is the viewer package's React tree, rendered only in the
browser from the catalogue index and the current route's details under the
[shell delivery contract](./mokly-shell-delivery.md). Serve and `build`
deliver one identical stub page per shell route and never render shell HTML.
The [viewer contract](./mokly-viewer-shell-state.md#shell-tree-and-state) owns
the tree, and the [shell design contract](./mokly-shell-design.md#layout) owns
its layout. The [navigation contract](./mokly-navigation.md) owns routes, links,
history, and the active-tree rule; the
[variant navigation](./mokly-variant-navigation.md),
[disclosure persistence](./mokly-disclosure-persistence.md), and
[appearance](./mokly-viewer-appearance.md) contracts own their own rules.

A screen embeds its rendered views inside package-owned frames; a use case
renders ordered steps that reference those views; a page or document embeds
its complete document. Frames on the shell's origin are sandboxed without
script permission, so a document cannot alter the shell; the explicit
cross-origin exception is confined to the [frame adapter](./mokly-frame-adapter.md).
In Serve, that exception covers the frames of
[live screens](./mokly-live-screens.md) in the Browse tab, which Serve's shell
mounts from its [live port](./mokly-serve-live-port.md). The All/Changes
filter, the per-view status beside the title, and the marks on the
[Frames filter](./mokly-shell-canvas-stage.md#frames-filter) toggles derive
from the Changes evidence of the index and the detail under
the [Changes contract](./mokly-changes.md#changes-membership); a pending
calculation shows a spinner, an unavailable one keeps All browsable, and a
removed entry opens its base render under
[removed previews](./mokly-removed-previews.md). The
[Serve update rules](./mokly-shell-delivery.md#updates-in-serve) decide when
the shell replaces the index and the details in place, which frames reload,
and when the page reloads. The [live evidence contract](./mokly-live-evidence.md)
decides which usage completions publish.
