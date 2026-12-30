# Live Presence

Status: When the reader's socket closes while a place that Follow opened waits for the next page, that page still opens the place during the pause. The queued place item (`plans/follow-ups/queued-follow-place-opens-on-an-old-list.md`) makes Follow wait for the first list after the reconnect.

Presence shows a reader the other people who have the same project open: the
place of each person, which is the branch or the pull request, the commit and
the screen that the person reads, and their pointer, view and selection. It runs on the
[live channel](./live-channel.md) as four client event kinds and three server
messages. Only a member's socket takes part, so an anonymous reader neither
shows nor sees presence.

Nothing that presence sends is stored. The server keeps the last place, view
and selection of each connection only while the connection is open. The
server still stores no client event: a socket that opens later
gets that state in `presence`, not the events.

## Connections

Each member socket is one connection. When it registers, the server gives it a
random version 4 UUID, its connection ID. A reconnect makes a new connection.
A participant is one connection of the project, with these fields:

| Field        | Value                                                                    |
| ------------ | ------------------------------------------------------------------------ |
| `connection` | The connection ID                                                        |
| `user`       | The user ID of the socket's member                                       |
| `kind`       | `person` for the socket of a member; `agent` is for later agent sessions |
| `name`       | The user's display name, read once when the socket opens; see below      |
| `location`   | The last `location` of the connection, or null                           |
| `view`       | The last `view` of the connection, or null                               |
| `selection`  | The last `selection` of the connection, or null                          |

A participant has no email field. While the display name equals the account
email, `name` holds only the part before the `@`, because only workspace
owners and admins read emails, as the [platform model](./platform-model.md)
says. A rename shows on the user's next socket. A socket never hears of its
own connection: no list holds it, and no `join`, `leave` or event names it.
The reader's other tabs are participants with the reader's `user`.

## Client Event Kinds

Each kind carries one field with the name of the kind, an object or null.

| Kind        | The object                                                                 | Null                                                                                       | Kept | Coalesce key |
| ----------- | -------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------ | ---- | ------------ |
| `location`  | `branch`, `pullRequest`, `commit`, `screenPath`, `viewport`, `colorScheme` | The page shows no screens, or the live screens of a view sandbox whose commit is not known | Yes  | None         |
| `cursor`    | `frame`, `x`, `y`, `dx`, `dy`                                              | The pointer is off the stage                                                               | No   | `cursor`     |
| `view`      | `zoom`, `frame`, `x`, `y`                                                  | The canvas holds no section                                                                | Yes  | `view`       |
| `selection` | `frame`, and `key` for an instance                                         | Nothing is selected                                                                        | Yes  | None         |

The objects of `cursor`, `view` and `selection` follow the viewer's
[stage pointer](../mokly-viewer-presence.md#stage-pointer),
[stage view](../mokly-viewer-presence.md#stage-view) and
[stage selection](../mokly-viewer-presence.md#stage-selection). Their `frame`
is a frame anchor: the viewer's frame reference with the `branch` and the
`commit` of the place added. So a reader of other screens sees the person, but
not the person's cursor or selection. In `location`, `pullRequest` names the
pull request that the bar of the sender shows, or is null when that bar shows
the branch. `commit` names the commit of the stored or the live screens that
the stage shows. It is null on the live screens of an agent branch, because
they have no commit of their own.

Two places, or two frame anchors, show the **same screens** when they name
the same commit, or when both name no commit and the same branch.

The server keeps the last `location`, `view` and `selection` of each
connection. It keeps no `cursor`, so a newcomer sees a cursor at its next
move. When the server delivers an event of these kinds, it adds `connection`,
the connection ID of the sender. It forwards only the fields of this page, so
a reader cannot pose as another socket. The server ignores an event of these
kinds whose fields break the rules below, as it ignores an unknown message.

| Field                | Rule                                                                                                                         |
| -------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| `commit`             | A full lowercase SHA of 40 or 64 hexadecimal characters, or null                                                             |
| `branch`             | 1 to 255 UTF-8 bytes, with no control character                                                                              |
| `pullRequest`        | A positive integer, or null                                                                                                  |
| `screenPath`         | An entry path under the [path grammar](../mokly-paths.md), of at most 256 characters; in `location`, null for catalogue home |
| `viewport`           | `mobile`, `desktop` or, in `location` only, `both`; absent for a reading frame                                               |
| `colorScheme`        | `light` or `dark`                                                                                                            |
| `stepIndex`          | An integer from 0 to 1,000,000; absent outside a use case                                                                    |
| `key`                | An instance key: 64 lowercase hexadecimal characters                                                                         |
| `zoom`               | From 0.08 to 4, the zoom range of the canvas                                                                                 |
| `x`, `y`, `dx`, `dy` | Finite numbers from -1,000,000 to 1,000,000                                                                                  |

A frame anchor holds `branch`, `commit`, `screenPath` and `colorScheme`, and
`viewport` and `stepIndex` where the frame has them. A path longer than 256
characters goes as a null `screenPath` in `location`, and as a null object in
the other kinds. Under these rules, each event stays far below the 4 KiB limit
of the live channel, as the client sends it and as the server delivers it.

## Server Messages

| `type`          | Fields                                 | Meaning                                                                   |
| --------------- | -------------------------------------- | ------------------------------------------------------------------------- |
| `presence`      | `participants`                         | Every other participant, in the order in which the server learned of them |
| `join`          | `participant`                          | A participant joined, or its kept state changed                           |
| `leave`         | `connection`                           | A participant left                                                        |
| A presence kind | `connection` and the field of the kind | The event of a participant                                                |

The server sends `presence` when a member socket opens and after each
`resync` that it sends to the socket. It can also send `presence` in place of
several `join` and `leave` messages. The client replaces its list with each
`presence`. A `join` adds its participant, or replaces the entry of the same connection. A
`leave` removes the entry. An event replaces the value of its kind for its
connection. The client ignores an event or a `leave` of a connection that its
list does not hold. Clients send no `presence`, `join` or `leave`.

Decision: the whole list when a socket opens, then one entry for each change,
not the whole list on each change, because tabs open and close often, and
each change would then send every entry to every socket.

A `presence` message holds every participant, so it can pass 4 KiB. Decision:
the 4 KiB limit applies to client events, not to `presence`, because the limit
guards the server against its clients, and a list in parts would need its own
end mark.

## Across Replicas

The list of a socket holds the connections of every server. When its server
had no member socket of the project, the first list can miss connections on
other servers. Those connections join within 10 seconds. A connection that
closes leaves at once. If the server stops without sending a `leave`, the
connection leaves within 30 seconds. Live relay
(`docs/protocol/cloud/live-relay.md#presence-across-replicas`) holds how the
replicas exchange presence.

## Resync

On `resync`, the client sends nothing again, because the server keeps its
state. The `presence` that follows the `resync` replaces the list of the
reader. The new list holds no cursor, so each remote cursor shows again at
its next move.

## In The App

The app takes part on each page of a project. When its socket opens, it sends
its `location`, `view` and `selection`, and it sends its `cursor` at the next
move of the pointer. Presence asks for no background delivery, so a tab that
stays hidden for 30 seconds closes its socket, and its connection leaves.

The app sends `location` when the place of the reader changes, and `view` and
`selection` when the viewer reports a change of the stage view or of the
canvas selection. It sends `cursor` when the viewer reports the stage pointer,
and a null `cursor` when the tab hides. A touch screen sends no cursor. The app
sends at most one `cursor` and one `view` for each animation frame, and at
most 30 of each in a second, so the socket stays under the rate limit of the
live channel. It adds its branch and its commit to each frame anchor.

When a tab shows again, it sends its `location` again, so the tab that the
reader looks at becomes their most recently active tab. A hidden tab keeps
each new place, also one that Follow opens, until it shows, and after a
socket opens while it is hidden, its `location` and `view` wait until it
shows. After the reader leaves the pages of the project or signs out, the tab sends no
`location` again until a page of the project shows a place. Decision: a
repeated `location`, not a visibility field on each participant, because the
others already take the tab whose `location` arrived last, and a new field
would change the hub and the wire format.

### People

- The bar shows each other user once, in the order in which they arrived. A
  person keeps their place while the list holds a connection of theirs, and
  for 30 seconds after it holds none, so a reconnect or the close of one tab
  does not reorder the bar. The app shows nothing of the reader's own other
  tabs: no avatar, reader, cursor or selection.
- The colour of a person is one of the palette's eight
  [people colours](../mokly-viewer-palette.md#canvas-palette), so a person has
  one colour in every tab and for every reader. Its index is the top three
  bits of a 32-bit hash of the user ID: the 32-bit FNV-1a hash of the UTF-16
  code units of the ID, then the 32-bit finalizer of MurmurHash3. Decision:
  eight colours, not the four of the Canvas palette, because with four, every
  colour repeats among seven people. Decision: the finalizer after FNV-1a,
  because the top bits of FNV-1a alone change little between IDs that differ
  only at their end.
- The place of a person is the place of their most recently active tab: the
  connection whose `location`, `view` or non-null `cursor` the app received
  last, or, before any, the connection that comes last in the list. The menu
  of the person, Go to and Follow use that tab. A null `cursor` does not
  count, because a tab sends one as it hides.
- The catalogue shows each person on the row of the screen of their place,
  while that place shows the same screens as the reader's.
- The canvas shows the cursor and the selection of each other connection whose
  frame anchor shows the same screens as the reader's.

### Go To And Follow

- Go to opens the reference of the place at its commit, with the screen, the
  viewport and the colour scheme of the place, once. A place with no commit
  opens its branch. Decision: Go to pins the commit, as History does, because
  the address of the reference alone can show another commit. The exception:
  when the stage of the reader already shows the same screens on the same
  branch or pull request, Go to opens the screen, the viewport and the colour
  scheme there and keeps the address, so a later load of that address can
  show a newer commit. Decision: in place, not pinned, because the stage
  already shows that commit and stays, so the reader keeps the view, the prop
  edits and the scroll. Go to keeps the zoom and the pan of the reader: when
  the reader's stage shows the frame of the reader's last stage view at the
  place, the stage takes that view as it first shows a section there, unless
  the reader moves the view first. Otherwise the canvas opens the entry as for
  any navigation. Decision: the frame, not the
  layout of the section, because a view on a frame lands exactly wherever that
  frame shows. Go to keeps that view while the live screens of the place
  start. A person whose place shows no screens offers no Go to and no Follow.
- Follow goes to the person, and then keeps the reader in step. It goes to
  each new place of the person, as Go to opens a place. It sets the view of
  the person on the stage of the reader each time that view changes, and each
  time the stage of the reader shows a section after Follow opens a place. The
  reader keeps their own scroll inside each frame.
- Go to and Follow cancel a pending in-place
  [View latest](./viewer-chrome-live-stage.md#the-newest-commit), even when
  the person's place already matches the installed screens.
- Follow stops when the reader moves: a change of the stage view that the
  viewer reports as the reader's own, or a navigation of the reader's own,
  such as a click on another screen, Back, or a move off the pages of the
  project. The Stop control of the bar also stops it. The navigation that
  opened a page says whose page it is, not the place that the page shows: a
  page that the reader opens stops Follow, also when it shows the place that
  Follow opens at the same moment, and a page that Follow opened does not, also
  while it starts the live screens of its place. While a page of the reader's
  own loads, Follow opens nothing. Decision: the navigation, not the place,
  because the reader and Follow can open the same place. A step that closes or
  opens a panel or a thread at the place of the page opens no page, so it does
  not stop Follow. Back that also shows another place stops it.
- While the list of the reader holds no connection of the person, Follow
  pauses, and the bar still shows whom the reader follows, with Stop. It
  resumes when a connection of the person appears, and it stops when none
  appears within 30 seconds, the expiry of a connection. While the socket of
  the reader reconnects, Follow pauses, and the 30 seconds start when it
  opens again. Decision: a pause, not a stop, because each reconnect makes a
  new connection, and a first list can miss the person.

### Reconnect

The bar shows a reconnect only after the first retry of the live channel
fails. It then keeps the people that it last knew, faded and disabled, until
the socket opens again. Meanwhile, the canvas shows no remote cursor and no
remote selection. Decision: after the first failed retry, not at once, so that
a short network drop does not make the people flash.

Related: [Live channel](./live-channel.md),
[Viewer presence](../mokly-viewer-presence.md) and
[Product mockups: viewer presence](./product-mockups-viewer-presence.md).
