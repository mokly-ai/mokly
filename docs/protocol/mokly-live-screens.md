# Live Screens

Status: The `live` setting waits for a naming decision in Milestone 3 of the live screens plan (`plans/live-screens.md#milestone-3-browser-compile`). Try again for a frame that did not start waits for a decision on its place and its words in Milestone 8 (`plans/live-screens.md#milestone-8-viewer-and-frames`): until then, such a frame shows its static render with no note.

A live screen is a frame of the Browse tab that runs the team's own code for
its view. Its state, its effects, and its event handlers run, so a reader can
open a menu, fill in a form, and switch a tab. The static render stays the
only input of Changes, the comparisons, Inspect, the usage, and every other
evidence.

Decision by Cal on 2026-12-31: Mokly compiles the modules that it already
renders a second time, for the browser, after a test of the build time. These
options were rejected:

- The team's own Storybook build in the frame, because it covers stories only
  and holds no frame probe.
- Live code only where Serve runs, because a reader of a publication then
  waits for a sandbox.

## Terms

- **Live view:** a view that has a live version, under
  [which views run live](#which-views-run-live).
- **Live document:** the current document of a live view. It holds the static
  render and an inert live map.
- **Live map:** the inert data of a live document that names its live runtime,
  under the [live screen frames contract](./mokly-live-screens-frame.md#the-live-map).
- **Live runtime:** the browser module that renders the view with the team's
  code.
- **Start:** the request of the host that makes a frame run its live runtime.
- **Live port:** the second loopback port of Serve, under the
  [Serve live port contract](./mokly-serve-live-port.md).

These terms are not the [live sources](./mokly-viewer-live.md) of an embedded
viewer, the [live descriptor](./mokly-shell-delivery.md#live-descriptor) of
Serve, or the live page of a [standby](./mokly-shell-standby.md). A live screen
can show in each of those.

## Which Views Run Live

A view is a live view when each of these holds:

- Its entry is a screen or a component that an entry module defines with
  `defineScreen` or `defineComponent`, a variant of one, or an included
  Storybook story.
- The [part](./mokly-configuration-parts.md#part-fields) of its source file
  has `live` on. `live` is on by default.
- It is a view of a current entry of the head side.
- Its document holds the static render, not a
  [Storybook error document](./mokly-storybook-failures.md#the-error-document).
- The browser compile of its part produced a module for its definition, under the
  [live screen builds contract](./mokly-live-screens-build.md).
- Its live map fits the [map limit](./mokly-live-screens-frame.md#the-live-map).

HTML screens, also with JavaScript components, YAML screens, pages, Markdown
documents, and use cases have no live version of their own. A use case step
that shows the view of a live screen shows a live screen.

Decision by Cal on 2026-12-31: a setting for each part, on by default. A part
turns it off with `live: false`. An opt-in that is off by default was rejected,
and so was a cloud setting for public projects. Decision: only the head side
compiles a browser bundle, because a comparison reads static renders only.

The [catalogue index](./mokly-catalogue.md#index-records) carries `live: true`
on each view that can run live. Serve marks an eligible view before the first
render and browser compile. It removes the marker if the saved render or the
browser compile rules out live delivery. A view without the marker stays
static. No view of a removed entry carries the marker.

Decision: the marker belongs in the index, not in the entry detail. The
frame needs it to choose its origin and sandbox before the first load. A
[standby](./mokly-shell-standby.md) loads from the index alone.

## Where A Live Screen Runs

A live screen runs only in a frame whose origin differs from the origin of the
page that shows the frame, and only in the Browse tab. Inspect, Changes, every
comparison pane, the removed entries and their previews, and the previews of a
props edit stay static. Its frames take the
[cross-origin adapter](./mokly-frame-adapter-cross-origin.md).

| Delivery                                                    | Live screens                                                         |
| ----------------------------------------------------------- | -------------------------------------------------------------------- |
| Serve without a host origin                                 | On the [live port](./mokly-serve-live-port.md), in Serve's own shell |
| Serve with a [host origin](./mokly-serve-host.md)           | In the host page only; Serve's own shell stays static                |
| A static build on a host with one origin                    | None                                                                 |
| A static build on a dedicated catalogue origin              | In a viewer on another origin that mounts its frames across origins  |
| An embedded viewer with the same-origin adapter             | None                                                                 |
| Mokly Cloud publications, view sandboxes and agent branches | In the Browse tab of the cloud viewer                                |

Decision by Cal on 2026-12-31: Serve runs live code on a second loopback port,
and only when a part has live screens on. These options were rejected:

- No live screens in Serve, because authors then see them only after a
  publish.
- Frames with an opaque origin, because storage fails there and the frame
  probe stops.
- Scripts on the viewer's origin, because a screen can then change the viewer.

Decision: a static host with one origin stays static, because a frame with
scripts on the viewer's origin can change the viewer.

## The Static First Paint

A live view has one document, its current document. That document holds the
static render, the [frame probe](./mokly-frame-probe.md) and its map, and the
live map. Before the start, the frame paints the static render as a static
view does. It runs no live code and requests no live file. In a frame with
scripts, an inline script of the static render runs once, when the document
loads. A frame without scripts, and a frame that the host never starts, shows
only the static render.

Decision: a live frame runs the inline scripts of the static render, because a
live frame runs the team's own code and a hosted frame already runs the scripts
of its document. The live runtime renders such a script again, and the browser
does not run a script that React creates.

Decision: the current document carries the live map, not a separate live
document for each view, because separate documents add 3,982 files and about
179 MB to the tested catalogue. The frame probe already joins its map to these
documents.

## The Start

The host starts a frame of a live view when the frame's session is ready and
the canvas shows the frame. Each frame starts on its own. The host mounts such
a frame with the live sandbox of the
[live frame opening](./mokly-live-screens-frame.md#the-adapter) and starts it
with the [`live-start` request](./mokly-frame-probe-wire-v11.md#live-start).

At the start, the frame loads its live runtime. The runtime renders the view
with the inputs of its static render: the saved props of the entry or the
variant, the viewport, the colour scheme, the entry context, the saved slot
content, and the renderer module when its static render uses one. A story
composes as the [live stories rule](./mokly-storybook.md#live-stories) says.
Then the frame reports `ready` or `failed`.

## The Replacement Of The Body

The live runtime replaces the content of `body` with its own render and does
not hydrate the static render. Top-level elements of the live render are
direct children of `body`. The static content stays in place until the first
render commits, including while that render suspends. The replacement does
not paint an empty frame. The head stays as it is, with the collected styles
and the configured stylesheets.

Decision: a replacement, not hydration, because React cannot hydrate the
output of `renderToStaticMarkup`.

A render that differs from the static render, such as one that reads the date
or the window size, moves the layout once. After `ready`, the frame scrolls to
the fragment of its address again. The host then measures the
[content box](./mokly-frame-content-box.md) once more, and a component frame
takes that size. A later change of the live content does not change the size
of the frame. The frame's document scrolls instead. Decision: one measurement
after `ready`, because a frame that resizes at each state change moves the
canvas under the pointer.

The live document holds no region markers, so the probe offers no instance or
element inspection in it, under the
[live session rules](./mokly-frame-probe-wire-v11.md#a-live-session).

## State

The state of a live screen lives in its document only. Each new load of the
frame resets it, such as:

- a change of the tab, the viewport, or the colour scheme;
- a navigation to another entry and back;
- an edit in Serve that changes the document key of the view, after which the
  host loads the frame again and starts it;
- a new revision of Serve or a new deployment of the catalogue;
- Try again after a failure.

Mokly writes no live state to a source, a URL, local storage, a comparison, or
the catalogue model. The team's own code can use the storage of the frame's
origin.

## Failures

- A browser compile that fails gives the
  [`live-unavailable` warning](./mokly-live-screens-build.md#the-warning), and
  each view of that part stays static. A Node built-in import gives the same
  warning, but only the views of definitions that reach it stay static.
  Decision: a warning, because the static render is still correct.
- A live runtime that does not load, or a render that fails before `ready`,
  keeps the static render, and the frame reports `failed`.
- A failure that ends the live render after `ready` removes the live content,
  including any portals. It restores the same static nodes before the frame
  paints or reports `failed`.
- A frame that reports no outcome within the
  [start limit](./mokly-live-screens-frame.md#the-adapter) counts as failed.
  The host then loads the document again without a start.

A frame of a live screen that did not start keeps its static render and
offers Try again. The Browse shell loads that document again without a start,
in a new element with the sandbox of a static frame. The frame stays static
until the view gets a new document key or until Try again. Try again loads
the document again and starts it again.

## Limits And Exclusions

- The [live frame opening](./mokly-live-screens-frame.md#the-adapter) adds
  `allow-forms` and no other sandbox token. `alert`, `confirm`, and `print`
  do nothing, and a new window, a download, and a top navigation fail.
- A form submit fires the `submit` event, and no request leaves the frame.
  Each live document carries `form-action 'none'`, under the
  [live map rules](./mokly-live-screens-frame.md#the-live-map).
- A live screen offers no props edit, and Inspect keeps the
  [component controls](./mokly-component-controls.md#rendering-boundary).
- No `play` function and no `afterEach` hook runs.
- Readers receive the compiled code of each part with `live` on and the public
  environment values that the code reads. No source map, absolute path, or
  source inventory ships, under the
  [live screen builds contract](./mokly-live-screens-build.md).
- Links follow the
  [live link rules](./mokly-live-screens-frame.md#links-in-a-live-document).

## Related Docs

- [Live screen frames](./mokly-live-screens-frame.md)
- [Live screen builds](./mokly-live-screens-build.md)
- [Frame probe wire protocol v11](./mokly-frame-probe-wire-v11.md)
- [Serve live port](./mokly-serve-live-port.md)
- [Configuration parts](./mokly-configuration-parts.md)
