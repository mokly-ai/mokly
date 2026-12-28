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
  the project's pages, or the address names another project, Follow ends at
  once, the tab does not send its old place again, and the presence leaves
  after 10 seconds. So an address that passes through another route, such as
  a permalink or the settings index, keeps the same socket and the people,
  and the others see no leave and join.
- The viewer page reports its place as
  [Live presence](../../docs/protocol/cloud/live-presence.md#client-event-kinds)
  gives it: the bar's reference, the commit of the screens that the stage
  shows, stored or live, and the selection. The page sends nothing while its
  address resolves. While a view sandbox starts, the page sends no place, and
  it tells Follow and Go to the place that it opens. An agent branch sends
  the name of the agent branch, on its stored and its live screens. The
  project's settings on a compact surface and its setup step report no place.
- The tab sends its place on each change, its view and its pointer at most
  once for each animation frame and at most 30 times a second, and its
  selection at once. When a socket opens, it sends its place, view and
  selection again. When the tab hides, it sends a null pointer, on a timer,
  because a hidden tab gets no animation frame. A hidden tab keeps each new
  place, and the place and the view of a socket that opened while it was
  hidden, until it shows. When the tab shows again, it sends its place again.
- The bar shows a reconnect after a socket that had opened closes and the
  next one fails before it opens. Until a socket opens again, the people
  wait, faded and disabled, and the canvas draws no pointer and no selection.
- The bar keeps the order in which the people arrived. A person keeps their
  place while the list holds a tab of theirs, and for 30 seconds after it
  holds none, so a reconnect, the close of one of their tabs or a list in
  another order does not move them. A person who comes back later, and a
  person new to the list, arrive at the end.
- A person's place is the place of the tab that the client heard last of
  their place, view or pointer on the stage, else of their last tab in the
  list. Go to opens that place once, in place when the stage shows the same
  screens on the same reference, as
  [Go to and Follow](../../docs/protocol/cloud/live-presence.md#go-to-and-follow)
  says. As the stage first shows a section there, Go to gives it the
  reader's last view, which the stage takes only where it shows that view's
  frame, and Follow sets the person's views without that condition. Follow
  opens the place and each later place, and sets the person's view each time
  it changes and once the stage shows a section of the place. Follow stops on
  the reader's own view move or navigation, on Stop, and when the reader
  leaves the project's pages. It pauses while the socket is down or the list
  holds no tab of the person, and it stops after 30 seconds of an open socket
  without one. A press on Follow before the first list of an open socket starts
  it paused. While it pauses, the bar keeps whom the reader follows, by the
  name that Follow kept, with Stop.
- Each entry of the tab's history names its navigation. Follow gives an ID to
  each place that it opens. The change carries the ID through the draft
  question to the page's address, and the page reports its place with the ID of
  its entry. While a page loads that Follow did not open, a move of the person
  opens nothing. When that page then shows another place, or the reader left a
  page that Follow opened, the reader moved, and Follow stops. A panel or a
  thread has an entry of its own over the page's entry, and Follow writes its
  moves into the entry on top. When a step between the two keeps the place, the
  entry that it lands on takes the ID of the entry that it left, so closing a
  panel or a thread does not stop Follow. A page that Follow opened and that
  shows another place than the one it opened also stops Follow.
- The people's menus, Account and More are the bar's menus, and one of them
  is open at most: opening one closes the one that is open. A menu's first
  row takes focus as it opens and as a row shows another menu in its place.
  A person with no place offers no row, so their popover's body, named by
  them, takes it. When a menu closes, focus goes back to its own trigger,
  unless another menu opened in its place.
- A menu of the people shows the current people of the control that opened
  it, and closes when that control goes. When the count of the full bar goes
  while it or its list holds focus, the last avatar takes the focus. A row of
  the list draws the place at its end while the name and the place fit on
  one line, and else below the name.
- A person's colour is the index of the eight people colours that the
  contract's hash of the user ID gives. The bar draws the colour by its name,
  in the viewer's order.

## Key Code

- `src/viewer/member-access.ts` — the shared membership proof for presence,
  build cards and the Agent tab.
- `src/data/live-client.ts` — `send`, a client event on a project's open
  socket, and the subscription's `onPresence` and `onFailedOpen`.
  `src/api/live-messages.ts` narrows each text frame of a socket to its
  generated type and keeps only the contract's fields.
- `src/presence/store.ts` — `ProjectPresence`: the live subscription, the
  place that the page reports, the viewer's callbacks, Go to and Follow, and
  the `bar` and `canvas` snapshots that React reads. `snapshots.ts` holds
  the snapshots and keeps each one's identity while it draws the same.
  `idle` ends Follow when no page of the project holds the presence.
- `src/presence/roster.ts` applies the list, joins, leaves and events, and
  `people.ts` gives each other person once with their most recently active
  tab, and the pointers, selections and readers on the same screens.
  `arrivals.ts` keeps the bar's order of the people through a short absence.
- `src/presence/follow.ts` — the follow state machine, and
  `follow-reader.ts`, what the reader's own page does to it. `follow-session.ts`
  runs it: its wait for an absent person, the move that it keeps for the
  next page, and the page and the stage that take its places and views.
  `go-to.ts` keeps the reader's view across one Go to. `outbox.ts` holds
  what the tab sends, the send limits and what a hidden tab keeps.
  `place.ts` gives the reader's place with the contract's bounds, ready,
  pending while a view sandbox starts, or absent, a frame's anchor and the
  words of a place. `colors.ts` gives a person's colour.
- `app/[workspace]/[project]/_layout.tsx` mounts `ProjectPresenceScope`
  from `src/presence/scope.tsx` over every page of a project. Its holder,
  `holder.ts`, keeps the project's presence while the reader moves between
  the pages, and lets it go when the reader leaves them or the address names
  another project.
- `src/presence/document.ts` — the document's `registry.ts` of one presence
  for each project and reader, on the browser's clock with a 10-second
  grace, which tells the presence when its last holder lets it go.
  `use-presence.ts` holds the hooks of a page, and `page.tsx` the presence
  of a page that shows no publication.
- `src/viewer/shown-commit.ts` — `shownCommit`, the reference and the commit
  of the screens that the stage shows, which presence and comments take as
  their scope, and `startingCommit`, those of a view sandbox that starts.
- `src/screens/viewer/presence.tsx` — `useViewerPresence`: the viewer page's
  place, how it opens a person's place, the bar's people with the menu that
  is open, and that menu as the panel's bottom sheet on a touch viewport.
  `src/navigation/navigation-id.ts` holds the navigation of each history entry,
  and the claim that the draft guard makes for the entry that the router
  writes. `src/navigation/overlay-step.ts` finds the steps that only close or
  open a panel or a thread.
  `src/viewer/presence-controls.ts` gives the controls of the people and
  what the open menu shows of its control's current people, from the bar's
  one open menu in `src/viewer/menus.ts`.
- `src/viewer/presence-stack.tsx` draws the people in the bar's end slot,
  `presence-control.tsx` the popover that a control of the people opens and
  the reconnect status, `presence-menu.tsx` a person's menu and the list of
  people, `presence-follow.tsx` whom the reader follows and Stop, and
  `presence-avatar.tsx` a person's avatar. `src/viewer/menu-popover.tsx` is
  the popover of each menu of the bar, which owns its focus. Their look is
  the shared `docs/mockups/styles/product/viewer-canvas-presence.css`.

## Tests

`src/_tests_/presence/` drives a `ProjectPresence` on a live client double
with a test clock: `fixture.ts` opens, drops and answers its socket, keeps
what it sends with the time, and keeps each place that it opens and each
view that it sets, with whether it asked for the view's frame.
`reader-tab.ts` is the history of the reader's tab and what its page reports.
`store-send.test.ts`, `store-people.test.ts`, `store-order.test.ts`,
`store-follow.test.ts`, `store-follow-waits.test.ts`,
`store-follow-loads.test.ts`, `store-go-to.test.ts`,
`store-start.test.ts` and `store-reconnect.test.ts` check the contract's
rules through it.
`scope.test.ts` renders the layout's scope over the project's pages, with
`document-double.ts` in place of the document's registry. It checks that a
page without a viewer keeps the reader present, that a reader without member
access takes no part, and that leaving the pages ends Follow.
`scope-open.test.ts` checks, on the viewer page, that Go to opens the same
screens in place, that Follow keeps going while a view sandbox starts, and
that it opens nothing while a page of the reader's own loads, and that a page
of the reader's own at the address that Follow opened stops it.
`follow-overlays.test.ts` steps through the panels and the threads of a page
over the tab history of `src/_tests_/tab-history.ts`, which keeps the entries
after a replaced one as a browser does.
`src/_tests_/navigation/navigation-id.test.ts` checks the navigation of each
entry and its claim, and `overlay-step.test.ts` which steps join the entry
that they left.
`src/_tests_/data/live-presence.test.ts` checks the live client's part,
`src/_tests_/api/live-messages.test.ts` the parser, and
`src/_tests_/viewer/presence-bar.test.ts` the bar's people as Node draws
them. `src/_tests_/viewer/bar-menus.ts` draws the people and the
account menu over the bar's one open menu in a DOM, where
`presence-stack.test.ts` checks their menus and focus, and
`bar-menus.test.ts` the hand-over between two menus. The browser specs
`presence.spec.ts` and `presence-places.spec.ts` in `apps/app-browser-tests`
run two or three members
on the real API, with the helpers of `presence-readers.ts`.
