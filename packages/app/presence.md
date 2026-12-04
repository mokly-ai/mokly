# Presence

This is the presence guide for the [App package](./README.md). The
requirements are in [Live presence](../../docs/protocol/cloud/live-presence.md),
the viewer's props and callbacks in
[Viewer presence](../../docs/protocol/mokly-viewer-presence.md), and the
drawings in
[Product mockups: viewer presence](../../docs/protocol/cloud/product-mockups-viewer-presence.md).

A member's viewer takes part in the presence of its project. The bar shows
the other members who have the project open. The canvas draws their pointers
and selections, and the catalogue draws each of them on the row of the screen
that they read. A person's menu offers Go to and Follow. Presence rides on
the project's socket of the [live channel](../../docs/protocol/cloud/live-channel.md),
which a build card shares. A reader without member access gets no socket, so
the viewer shows no people to them.

## How It Works

- The document keeps one `ProjectPresence` for each project and reader. The
  layout route of the project's pages holds it while the reader moves
  between them, also onto a page without a viewer. When the reader leaves
  the project's pages, or the address names another project, it leaves
  after 10 seconds, so an address that passes through another route, such
  as a permalink or the settings index, keeps the same socket, the people
  and the follow, and the others see no leave and join.
- The viewer page reports its place: the publication and the selection that
  it shows, nothing while its address resolves, and no place while it shows
  no publication, such as a build or an unpublished branch. The project's
  settings on a compact surface and its setup step report no place.
- The tab sends its place on each change, its view and its pointer at most
  once for each animation frame and at most 30 times a second, and its
  selection at once. When a socket opens, it sends its place, view and
  selection again. When the tab hides, it sends a null pointer. When the tab
  shows again, it sends its place again.
- The bar shows a reconnect after a socket that had opened closes and the
  next one fails before it opens. Until a socket opens again, the people
  wait, faded and disabled, and the canvas draws no pointer and no selection.
- A person's place is the place of the tab that the client heard last of
  their place, pointer or view, else of their last tab in the list. Go to
  opens that place once. Follow opens it and each later place, and sets the
  person's view each time it changes and once the stage shows a section of
  the place. Follow stops on the reader's own view move or navigation, on
  Stop, and when the person's last tab leaves. It pauses while the socket is
  down, and the first list after the socket opens resumes it or stops it.
- A person's colour is the index of the eight people colours that the
  contract's hash of the user ID gives. The bar draws the colour by its name,
  in the viewer's order.

## Key Code

- `src/data/live-client.ts` — `send`, a client event on a project's open
  socket, and the subscription's `onPresence` and `onFailedOpen`.
  `src/api/live-messages.ts` narrows each text frame of a socket to its
  generated type and keeps only the contract's fields.
- `src/presence/store.ts` — `ProjectPresence`: the live subscription, the
  place that the page reports, the viewer's callbacks and handle, Go to and
  Follow, and the `bar` and `canvas` snapshots that React reads.
  `snapshots.ts` keeps each snapshot's identity while it draws the same.
- `src/presence/roster.ts` applies the list, joins, leaves and events, and
  `people.ts` gives each other person once with their most recently active
  tab, and the pointers, selections and readers of the reader's publication.
- `src/presence/follow.ts` — the follow state machine. `outbox.ts` holds what
  the tab sends and the send limits. `place.ts` gives the reader's place with
  the contract's bounds, a frame's anchor and the words of a place.
  `colors.ts` gives a person's colour.
- `app/[workspace]/[project]/_layout.tsx` mounts `ProjectPresenceScope`
  from `src/presence/scope.tsx` over every page of a project. Its holder,
  `holder.ts`, keeps the project's presence while the reader moves between
  the pages, and lets it go when the reader leaves them or the address names
  another project.
- `src/presence/document.ts` — the document's `registry.ts` of one presence
  for each project and reader, on the browser's clock with a 10-second
  grace. `use-presence.ts` holds the hooks of a page, and `page.tsx` the
  presence of a page that shows no publication.
- `src/screens/viewer/presence.tsx` — `useViewerPresence`: the viewer page's
  place, how it opens a person's place, the bar's people with the menu that
  is open, and that menu as the panel's bottom sheet on a touch viewport.
- `src/viewer/presence-stack.tsx` draws the people in the bar's end slot,
  `presence-control.tsx` the popover that a control of the people opens and
  the reconnect status, `presence-menu.tsx` a person's menu and the list of
  people,
  `presence-follow.tsx` whom the reader follows and Stop, and
  `presence-avatar.tsx` a person's avatar. Their look is the shared
  `docs/mockups/styles/product/viewer-canvas-presence.css`.

## Tests

`src/_tests_/presence/` drives a `ProjectPresence` on a live client double
with a test clock: `fixture.ts` opens, drops and answers its socket, keeps
what it sends with the time, and keeps each place that it opens and each
view that it sets. `store-send.test.ts`, `store-people.test.ts`,
`store-follow.test.ts` and `store-reconnect.test.ts` check the contract's
rules through it. `scope.test.ts` renders the layout's scope over the
project's pages, with `document-double.ts` in place of the document's
registry. It checks that a page without a viewer keeps the reader present,
and that a reader without member access takes no part.
`src/_tests_/data/live-presence.test.ts` checks the live
client's part, `src/_tests_/api/live-messages.test.ts` the parser, and
`src/_tests_/viewer/presence-bar.test.ts` the bar's people as Node draws
them.
