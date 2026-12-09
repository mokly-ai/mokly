# Standalone Appearance Control

This continues the [viewer appearance contract](./mokly-viewer-appearance.md):
the one appearance control of Serve and the static build.

## Control

Serve and the static build expose one compact native selector labelled
**Appearance**, with **Auto**, **Light** and **Dark** options, in the global
top bar, restyled in Canvas. Decision: the standalone shell keeps this control
in its top bar, not in an account menu as the cloud does, because the
standalone shell has no account menu. It is the only appearance control in the
standalone shell: there is no top-bar or head-band `Light | Dark` preview
switch and no Dark mode button in the component workspace, and the Frames
filter's scheme toggles choose frames, not the appearance. The control is
present even when the catalogue has no dark views. It stays reachable on home,
pages, documents, flows, empty and unavailable routes, and at narrow widths,
and preserves catalogue search.

## Choosing A Value

Choosing a value applies the interface appearance and the effective preview
scheme together: the shell root's appearance mark and the reading frame of a
Markdown document. A system change under Auto does the same. The frames on the
canvas keep their own schemes.

Only the reader's choice and, under Auto, the system set the interface
appearance. No address, navigation, Back, Forward or Changes landing changes
it. A `scheme` of `light` or `dark` in an address, and the first changed view
that a Changes landing opens, set the preview scheme alone; a destination
without one keeps the current preview scheme, until a choice or a system
change sets it to the effective appearance. Decision: a destination without a
scheme keeps the current preview scheme, as another entry keeps the canvas
zoom (rejected: return to the effective appearance on each navigation),
because a scheme that a link shows stays in view as the reader moves on.
Decision: an address names the
preview scheme, not the whole appearance (rejected: a `scheme` pin that also
switched the interface), because the interface must depend only on the
reader's choice, as the cloud Theme does. A standalone appearance change swaps
only document sources and keeps the navigation, the Frames filter, the
canvas's pan and zoom, the right panel, scroll and search state.

## Load Order And Storage

On a full page load the effective appearance is a valid stored override, or
otherwise Auto. A user selection applies for the lifetime of the current
document even if storage is unavailable. The preview scheme starts as the
`scheme` of the address, or otherwise as the effective appearance. A link
without `scheme` follows each reader's own appearance, so two readers can see
different views; a link with `scheme` shows the same preview scheme to
everyone, each in their own interface appearance.

Standalone preferences use the origin-local key `mokly:theme`. Store only
explicit `light` or `dark`; selecting Auto removes the override. Invalid
stored values are ignored. Read, write and remove failures do not break
navigation or show a catalogue error. No credentials or cookies are involved.

## First Render

The shell bundle resolves the effective appearance before its first render,
as the [shell delivery contract](./mokly-shell-delivery.md) requires: the
shell root carries the appearance mark from its first render, and every frame
mounts with the document of its scheme, its own on the canvas and the
effective preview scheme outside it. No frame loads a light document and
swaps to dark at startup, and no pre-paint script exists. Under Auto the
appearance follows system changes while the document is open. Later choices
and system changes update the shell root and the preview selection together,
and only the frame adapters navigate preview documents. Appearance changes
never add iframe history entries or consume catalogue Back/Forward actions. A
second installation of the appearance behaviour duplicates no callback or
storage write. A page that the browser's back-forward cache restores refreshes
its appearance. In-shell navigation, detail updates and Serve publications
carry the current appearance and the current preview scheme forward.

Before the bundle runs, and without JavaScript, the stub shows only its
`<noscript>` sentence. The shell stylesheet gives the stub's `mbk-document` class
the Auto interface appearance through `prefers-color-scheme`. The selector
exists only once the bundle installs its behaviour, so no control without a
change handler is ever shown. Persisted overrides need the bundle.

## Related Docs

- [Viewer appearance](./mokly-viewer-appearance.md)
- [Shell delivery](./mokly-shell-delivery.md)
- [Shell canvas frames, preview scheme and compact layout](./mokly-shell-device-chrome.md)
