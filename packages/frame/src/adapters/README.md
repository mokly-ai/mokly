# Frame adapters

The built-in frame adapters of `@mokly/frame`: `sameOriginAdapter` for
script-disabled frames on the viewer's origin, and `postMessageAdapter` for
documents on a separate origin. The [package README](../../README.md) says
what each adapter does, and the
[frame adapter contract](../../../../docs/protocol/mokly-frame-adapter.md)
gives their requirements.

## Key Code

- [`same_origin_adapter.ts`](./same_origin_adapter.ts)
  — `sameOriginAdapter`, the default adapter for script-disabled frames,
  `temporaryPreviewAdapter` for control previews, and `localFramePath` for
  preview expiration checks. Both adapters measure instance box models and
  document content boxes, and both give a mount's Inspect state to each
  runtime that the mount starts. A same-origin mount keeps one element state
  for each document, so its session ids outlive a usage update, and one id
  counter for the mount, so the ids of a later document, such as a reload,
  follow the ids of the documents before it. The first runtime of a later
  document starts with a `layers` event.
- [`same_origin_mount.ts`](./same_origin_mount.ts) —
  `mountLocalDocument`, which owns the load and the session of one same-origin
  mount. Before acceptance, an unaccepted load waits while `src` names the
  assignment. After acceptance, an unaccepted load disposes the mount without
  an event. Later calls reject with `disposed`, even after the assigned
  resource returns. A mount that is not accepted navigates again when a kept
  host page returns. An accepted reload keeps the mount, its key list and its
  Inspect state.
- [`same_origin_identity.ts`](./same_origin_identity.ts)
  — `createMountAuthentication`, the single document-authentication boundary
  for same-origin mounts
- [`same_origin_load.ts`](./same_origin_load.ts) —
  `initialFrameLoad`, which decides whether a mount adopts, waits for, or
  replaces the visible document
- [`same_origin_access.ts`](./same_origin_access.ts)
  — `localFrameAccess`, the only same-origin adapter code that reads a frame's
  document or window
- [`same_origin_navigation.ts`](./same_origin_navigation.ts)
  — classifies served logical links and owns their activation until the
  shared core starts
- [`post_message_adapter.ts`](./post_message_adapter.ts)
  — `postMessageAdapter`, the opt-in adapter for documents on a separate
  origin. It runs the handshake and the session of a mount, and it joins the
  inspection methods, the element methods, `inspect`, and the state channel.
- [`message_live.ts`](./message_live.ts) sends one start, tracks the outcomes
  of a live mount, and disposes the mount if the first outcome does not arrive.
- [`frame_navigation.ts`](./frame_navigation.ts) — `hostedFrameUrl`, the
  address of a cross-origin document with its `mokly-host` parameter,
  `frameOpening`, the opening with that address, `trackFrameLoads`, which
  records when a frame has loaded, and `loadFrame`, which navigates a frame
  unless it still loads that address, from its opening or from an earlier
  mount. After the browser stopped a load, `loadFrame` always navigates.
- [`temporary_post_message_adapter.ts`](./temporary_post_message_adapter.ts)
  — `temporaryPostMessageAdapter` mounts a control preview on a separate
  origin.
- [`message_inspection.ts`](./message_inspection.ts)
  — `messageInspection`, the instance methods of a cross-origin mount: the
  boundary list, the highlight, the scroll, the box model, and the content
  box, and `messageInspect`, the `inspect` method in wire version 6 and later.
  The highlight and the Inspect state change through the state channel.
- [`message_handshake.ts`](./message_handshake.ts) — `sessionNonce`, the
  random name of a session, and `messageHandshake`, which greets a loaded
  document and gives its probe five seconds to answer
- [`message_return.ts`](./message_return.ts) — `messageReturn`, which greets
  the frame of a ready mount again after a kept host page returns. When the
  frame does not answer, or lost a request, the mount ends and asks for a new
  one.
- [`message_state_channel.ts`](./message_state_channel.ts)
  — `messageStateChannel`, which sends at most one request of each state
  kind, resolves a replaced call with no request, keeps the place of a
  replaced call of a usage update, and gives a waiting state the next free
  request slot
- [`message_canvas_keys.ts`](./message_canvas_keys.ts) keeps the host's newest
  key list and sends it through the state channel in wire version 10 and later.
  The postMessage mount also offers `scrollBy` from version 9 on. In an
  earlier session, the adapter uses the earlier key reports and sends no list.
- [`earlier_probe.ts`](./earlier_probe.ts) — the
  earlier handshakes and the check of their replies. `postMessageAdapter`
  runs earlier sessions back to version 4 and rejects a version 3 page with
  `version`.
- [`message_elements.ts`](./message_elements.ts) —
  the element methods in wire version 7 and later and the check that a boundary
  reply matches its request. The element pick changes through the state
  channel.
- [`element_layers.ts`](./element_layers.ts) —
  `validLayers`, the check of a joined layer list against the usage, and
  `layerObjects`, the object form that both adapters return
- [`probe_events.ts`](./probe_events.ts) —
  `deliveredFrameEvent` checks whether a ready mount can give an event to
  its listeners. `probeFrameEvent` turns the message into a frame event.
- [`message_transport.ts`](./message_transport.ts)
  — `messageTransport`, the bounded request and reply state of one
  cross-origin session. A list request stays pending until its last part. It
  tells the state channel when a request settles and when a slot is free.
- [`list_reply_parts.ts`](./list_reply_parts.ts) —
  `listReplyParts`, which joins list parts in wire version 6 and later and
  stops at the first part that breaks the order or a bound of the list
- [`frame_usage.ts`](./frame_usage.ts) —
  `frameUsage`, `frameEvents` and `wireEvents`, which turn validated usage
  into frame probe metadata and the allowed events of a wire version
- [`frame_mount.ts`](./frame_mount.ts) — `ownFrame`,
  which keeps one owner for each frame across adapter kinds, and
  `cancelFrameMount`. Each mount releases its ownership from its `dispose` with
  the code of the end. `watchSameOriginRemount` watches a session's frame
  only when a built-in mount owns the frame at registration. It reports the
  end of that mount at the release. When the mount asks for a new one, it
  empties the frame and reports its load as a remount. It reports the next load too after a
  timeout, and only that load when the browser dropped the host page. It then
  reports a later load
  whose readable document matches the assigned resource. When the browser keeps
  the host page, `ownFrame` keeps the mount and tells it of the leave and the
  return. It reads through
  `localFrameAccess` and compares the URL with `sameFrameResource`. Custom
  mounts get no watch. Inaccessible documents trigger no return callback. The
  effect's abort signal removes the listener after recovery.
- [`frame_session.ts`](./frame_session.ts) — the
  frame session registry, which shares private shell metadata with the
  same-origin adapter outside the public adapter contract
