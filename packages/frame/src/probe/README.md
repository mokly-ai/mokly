# Frame probe

The frame probe is a dependency-free browser IIFE for the optional cross-origin
frame adapter. The [package README](../../README.md#frame-probe) says how
Serve and the static build deliver it.
[`probe_budget.test.ts`](../../tests/probe_budget.test.ts) checks the
built script against the script budget of the
[frame probe contract](../../../../docs/protocol/mokly-frame-probe.md).

The build uses esbuild, then [`scripts/probe-pool.mjs`](../../scripts/probe-pool.mjs) shares repeated strings
and native references before Terser minification. The output is ordinary
JavaScript with no runtime imports, decoder or evaluator. Terser mangles each
private member whose name is `__` and a camelCase word, such as
`__flush`. Every other property name, also a `__` name with a digit or
an inner underscore, keeps its full length. The pool rejects native-name
shadowing and generated name collisions; semantic regression tests cover its
transformations.

## Validation

Requests and responses have separate validators, so the frame probe bundle
includes only the host-message decoder. Exact field counts reject unknown
fields. Outgoing fields are validated ASCII identities, control states,
numeric geometry and input values, and the bounded strings of the element
layers, which can hold any character. So the probe measures each message in
UTF-8 bytes, and a list reply by the sizes of its entries. A list reply that
passes the message cap goes out in parts, under the
[list parts rules](../../../../docs/protocol/mokly-frame-probe-wire-v6.md#list-parts).
Incoming messages and metadata receive the full
UTF-8 check before parsing. The
[frame probe handshake and wire protocol](../../../../docs/protocol/mokly-frame-probe-wire.md)
define the handshake, the messages, and their limits.

## Keyboard input

`canvas_keys.ts` reads keydowns during capture and after the document's
handlers. It uses the shared matcher in `../keyboard.ts` and sends matching
events to the runtime. A key list can change while instance usage is missing.
The [canvas input rules](../../../../docs/protocol/mokly-frame-canvas-input.md#keys)
define the forwarded keys and when the page keeps its input.

## Published map and markers

`metadata.ts` reads the inert map that the static build writes into each
current document, and `ranges.ts` reads the `mokly-instance` and `mokly-slot`
markers of that document. The Publication Boundary and Range Markers sections
of the
[frame probe contract](../../../../docs/protocol/mokly-frame-probe.md)
define the map format and the markers.

## Geometry and picking

The frame probe draws nothing in the preview document. It reports instance
boundaries and geometry changes so the shell can draw masks, outlines, and
labels with `@mokly/ui` components above the frame. Highlight requests set the
keys and mode of the pick listeners. A failed measurement keeps the mode and
stops only the measurement of an idle frame until the next good list, so its
error does not repeat at each change. The press and click listeners are on the
window, in the capture phase, under the frame's
[input listeners](../../../../docs/protocol/mokly-frame-canvas-input.md#input-listeners).
Hover and click carry the session id of the innermost element with a layer
under the pointer, from the browser's own hit test. An element pick stops a
click on any element with a layer. A change of the tree, of a text, or of an
`id` or `class` in `body` raises the `layers` event on the same
animation-frame tick as geometry. While the Inspect state is on, the runtime
stops the default action and the propagation of each unmodified primary press
and click, under the
[press and click rules](../../../../docs/protocol/mokly-frame-inspect-state.md#presses-and-clicks).
The [frame elements contract](../../../../docs/protocol/mokly-frame-elements.md)
defines the element layers, session ids, element events, measurements,
scrolling, and picks.
Text-only ranges scroll their real rectangles through inner containers and the
document viewport.

## Canvas input

The shared runtime installs its focus listeners when it starts. They do
nothing until the subscription names `canvas-focus`. Wheel and gesture
listeners exist only while subscribed. One wheel listener on the window, in
the capture phase, serves both the zoom wheel and, while the subscription
names `canvas-scroll`, the plain wheel. The gesture listeners are on the
document. The press listener reports only while the subscription names
`canvas-press`. A `scroll-by` message scrolls the document's viewport and gets
no reply. The first `hello` sets the session to wire version 10, 9 or 8. The runtime batches pointer and focus reports on the same
animation-frame tick as geometry. The pointer report includes the document's
scroll position, also when there is no pointer over the document. The runtime
flushes wheel, pinch and scroll on every animation frame. It sends canvas
key events immediately for the key list that the shell gives it. A version 9
or 8 session uses the six fixed values and ignores `canvas-keys`. A version 8
session also ignores `scroll-by`.
See the
[canvas input contract](../../../../docs/protocol/mokly-frame-canvas-input.md)
and its
[pointer and focus rules](../../../../docs/protocol/mokly-frame-canvas-pointer-focus.md)
for the events, default actions and rate limits.

## Development

The [package README](../../README.md#development) gives the build and check
commands and the path of the built script.

### Key Code

- [`index.ts`](./index.ts) is the IIFE entry, which installs only the bounded
  handshake listener, removes its own script element, and starts the runtime
  after the first valid `hello`.
  It wraps direct core calls with ordered requests, replies, and wire errors.
- [`list_reply_parts.ts`](./list_reply_parts.ts) holds `sendList`, which
  `index.ts` calls for every list reply. It sizes each entry once, in the
  UTF-8 bytes of its JSON, and never encodes the whole list. It sends one
  message when the reply fits the message cap without `more`, and else
  parts of whole boundaries and whole ranges, or of whole layers and then
  whole places, which the entry sizes measure.
- [`runtime.ts`](./runtime.ts) holds `probeRuntime`, which owns the
  observers and input handling of one document. Its direct methods list,
  highlight, scroll, measure instance box models and the document's content
  box, set the Inspect state, subscribe, and dispose without wire messages.
  The runtime ends when the browser drops the page, and stays with a page that
  the browser keeps in its cache.
  The probe and the same-origin adapter pass element inspection to this
  runtime. Mutation records raise the `layers` event when the element layers
  of the document change, and the runtime of a mount's later document starts
  with that event.
- [`runtime_elements.ts`](./runtime_elements.ts) holds the element requests
  of the runtime, which check the usage and the markers before each request.
- [`canvas_input.ts`](./canvas_input.ts) holds the wheel, scroll and pinch
  input handlers.
- [`canvas_focus.ts`](./canvas_focus.ts) reports the document's focus and
  its visibility while a subscription names `canvas-focus`.
- [`canvas_pointer.ts`](./canvas_pointer.ts) reports the latest pointer and
  document scroll position while a subscription names `canvas-pointer`.
- [`runtime_types.ts`](./runtime_types.ts) defines the core's event callback,
  link classifier, and observer and timer environment. The caller supplies
  the callback realm separately from the measured window.
- [`schema.ts`](./schema.ts) and [`values.ts`](./values.ts) validate the wire
  envelope and the host's messages. [`frame_messages.ts`](./frame_messages.ts)
  validates the frame's messages under the session's wire version, with the
  layer and place checks of [`layer_messages.ts`](./layer_messages.ts), and
  `validMessage` validates either.
- [`metadata.ts`](./metadata.ts) holds `readMetadata`, which reads the inert
  frame probe map of a published document into `ProbeMetadata`.
- [`ranges.ts`](./ranges.ts) holds `documentRanges`, which authenticates the
  marker ranges of the map through the shared pattern in
  [`markers.ts`](./markers.ts). The light tree gives the markers of each
  region that it holds. Only for a region whose markers it lacks does the
  check read the content of a `template`, where a parsed template keeps its
  markers, and the region then gets an empty range at the template. So a copy
  that a script stamps from a template holds its regions.
- [`inspection.ts`](./inspection.ts) and [`geometry.ts`](./geometry.ts) list
  the instance boundaries, measure their clipped boxes and an instance's
  unclipped box model, and scroll to an instance. One `geometry` call
  serves one list: it measures each node and hit-tests each cut once for
  all nested ranges, and a grid over the viewport finds the elements that
  can cover a box.
- [`elements.ts`](./elements.ts) holds `elementInspection`, the element state
  of one document. It binds a session id to each element that it reports,
  with the id counter that a mount shares between its documents, keeps the
  ids across the runtimes of a same-origin mount, finds the element of an id
  for a request, and gives the id of the element under the pointer to pointer
  events. Its lookup from an id to an element holds only the elements that it
  met since the tree last changed, so a removed element stays unreachable,
  and the first request after a change finds its elements in the live tree.
- [`layer_walk.ts`](./layer_walk.ts) lists the element layers and the region
  places of the document in one walk of its tree, with the own-text digest,
  and finds the innermost element with a layer that holds a pointer target.
  A region whose markers only the content of a `template` holds has the
  place of the template.
- [`element_requests.ts`](./element_requests.ts) lists the boundaries of
  elements, measures the box model of one, and scrolls to one, by session
  id.
- [`element_geometry.ts`](./element_geometry.ts) measures the unclipped box
  model and scrolls a first box into view for instances and elements.
- [`pieces.ts`](./pieces.ts) cuts a covered box into its visible parts and
  keeps only the outermost boxes of a range.
- [`content_box.ts`](./content_box.ts) measures the document's content box
  from the body children and the document origin.
- [`clipping.ts`](./clipping.ts) holds the clipping rules that the same-origin
  and cross-origin adapters share through the core, and the paint rule for
  targets and covers. The shell also uses these rules to clip the frame to its
  host ancestors.
- [`containing_blocks.ts`](./containing_blocks.ts) holds the CSS containing-block
  chain. It decides which ancestors clip a box and which ones scroll to it.
- [`scrollports.ts`](./scrollports.ts) gives the client area of a box for
  clips and scrolls, and the clip of its overflow. It also tells whether a box
  is a scroll container.
- [`clip_shapes.ts`](./clip_shapes.ts) gives the clip of a `clip-path` and of
  the legacy `clip`, from the bounds of each shape in the own pixels of its
  box. [`reference_boxes.ts`](./reference_boxes.ts) gives the CSS boxes that
  these shapes and clip margins start from, also in own pixels.
- [`box_maps.ts`](./box_maps.ts) maps the own pixels of a box to the viewport
  and back. The transforms of the box and its ancestors give the turn, and the
  bounds of the box give the scale and the place. A chain with a perspective, a
  motion path, or a transform in space has no such map. For such a chain, each
  axis only scales the border box to its bounds.
- [`clip_areas.ts`](./clip_areas.ts) holds the part of the viewport that clips
  leave. It is a rectangle, and for an oblique clip also the turned shape
  inside that rectangle. The shape cuts before the bounds are read, so a
  target outside a turned edge has no box.
- [`edges.ts`](./edges.ts) holds the viewport rectangle that these files share.
- [`dom_methods.ts`](../dom_methods.ts) gives the DOM methods and properties
  that the frame code uses on the nodes of a page. It reads them from the
  prototype, because a form control named after a member hides that member on
  its form, and a named image, form or frame hides a member of its document.
  `pageDocument` gives one object that the frame code uses in place of the
  document. The functions after `isElement` hold the plain reads, each with the
  reason that no name can change its result.
- [`page_types.ts`](../page_types.ts) gives the types of the nodes, the window,
  the ranges and the document of a page. They leave out each member that a name
  can hide, so a new plain read does not compile. Only the constant
  `ELEMENT_NODE` stays, as `unknown`, so that each DOM node has the type. The
  frame code takes these types in place of `Document`, `Element` and `Node`.
- [`links.ts`](./links.ts) holds `probeNavigation`, which turns a marked
  link activation into a logical navigation.
- [`../../scripts/probe-bundle.mjs`](../../scripts/probe-bundle.mjs)
  holds `bundleProbe`, which runs esbuild, the string pool, and Terser.

See the [normative frame protocol](../../../../docs/protocol/mokly-frame-adapter.md),
[frame probe contract](../../../../docs/protocol/mokly-frame-probe.md),
[frame probe wire protocol](../../../../docs/protocol/mokly-frame-probe-wire.md),
[frame adapters](../../README.md), and [publication boundary](../../../../docs/protocol/mokly-export-delivery.md).
