# Live Presence

Presence shows a reader the other people who have the same project open: the
place of each person, which is the publication and the screen that the person
reads, and their pointer, view and selection. It runs on the
[live channel](./live-channel.md) as four client event kinds and three server
messages. Only a member gets a socket, so an anonymous reader neither shows
nor sees presence.

Nothing that presence sends is stored. Each replica keeps the last place, view
and selection of each connection in memory, and drops them when the connection
leaves. The server still stores no client event: a socket that opens later
gets that state in `presence`, not the events. Decision: memory only, not a
table, because the state changes many times a second and matters only while
its socket is open.

## Connections

Each socket is one connection. When a socket registers, the server gives it a
random version 4 UUID, its connection ID. A reconnect makes a new connection.
A participant is one connection of the project, with these fields:

| Field        | Value                                                                    |
| ------------ | ------------------------------------------------------------------------ |
| `connection` | The connection ID                                                        |
| `user`       | The user ID of the socket's session                                      |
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

| Kind        | The object                                                                      | Null                          | Kept | Coalesce key |
| ----------- | ------------------------------------------------------------------------------- | ----------------------------- | ---- | ------------ |
| `location`  | `publication`, `branch`, `pullRequest`, `screenPath`, `viewport`, `colorScheme` | The page shows no publication | Yes  | None         |
| `cursor`    | `frame`, `x`, `y`, `dx`, `dy`                                                   | The pointer is off the stage  | No   | `cursor`     |
| `view`      | `zoom`, `frame`, `x`, `y`                                                       | The canvas holds no section   | Yes  | `view`       |
| `selection` | `frame`, and `key` for an instance                                              | Nothing is selected           | Yes  | None         |

The objects of `cursor`, `view` and `selection` follow the viewer's
[stage pointer](../mokly-viewer-presence.md#stage-pointer),
[stage view](../mokly-viewer-presence.md#stage-view) and
[stage selection](../mokly-viewer-presence.md#stage-selection). Their `frame`
is a frame anchor: the viewer's frame reference with the `publication` added.
So a reader of another publication sees the person, but not the person's
cursor or selection. In `location`, `pullRequest` names the pull request that
the bar of the sender shows, or is null when that bar shows the branch.

The server keeps the last `location`, `view` and `selection` of each
connection. It keeps no `cursor`, so a newcomer sees a cursor at its next
move. When the server delivers an event of these kinds, it adds `connection`,
the connection ID of the sender. It forwards only the fields of this page, so
a reader cannot pose as another socket. The server ignores an event of these
kinds whose fields break the rules below, as it ignores an unknown message,
with the one warning for that socket.

| Field                | Rule                                                                                                                         |
| -------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| `publication`        | A UUID                                                                                                                       |
| `branch`             | 1 to 255 UTF-8 bytes, with no control character                                                                              |
| `pullRequest`        | A positive integer, or null                                                                                                  |
| `screenPath`         | An entry path under the [path grammar](../mokly-paths.md), of at most 256 characters; in `location`, null for catalogue home |
| `viewport`           | `mobile`, `desktop` or, in `location` only, `both`; absent for a reading frame                                               |
| `colorScheme`        | `light` or `dark`                                                                                                            |
| `stepIndex`          | An integer from 0 to 1,000,000; absent outside a use case                                                                    |
| `key`                | An instance key: 64 lowercase hexadecimal characters                                                                         |
| `zoom`               | From 0.08 to 4, the zoom range of the canvas                                                                                 |
| `x`, `y`, `dx`, `dy` | Finite numbers from -1,000,000 to 1,000,000                                                                                  |

A frame anchor holds `publication`, `screenPath` and `colorScheme`, and
`viewport` and `stepIndex` where the frame has them. A path longer than 256
characters goes as a null `screenPath` in `location`, and as a null object in
the other kinds. Under these rules, each event stays far below the 4 KiB limit
of the live channel, as the client sends it and as the server delivers it.

## Server Messages

| `type`          | Fields                                 | Meaning                                                                    |
| --------------- | -------------------------------------- | -------------------------------------------------------------------------- |
| `presence`      | `participants`                         | Every other participant, in the order in which the replica learned of them |
| `join`          | `participant`                          | A participant joined, or its kept state changed                            |
| `leave`         | `connection`                           | A participant left                                                         |
| A presence kind | `connection` and the field of the kind | The event of a participant                                                 |

The server sends `presence` when a socket opens and after each `resync` that
it sends to the socket. It can also send `presence` in place of several `join`
and `leave` messages. The client replaces its list with each `presence`. A
`join` adds its participant, or replaces the entry of the same connection. A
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

The list of a socket holds the connections of every replica. When its replica
had no socket of the project, the first list can miss those of other
replicas, which join within 10 seconds. Replicas exchange presence in relay
messages on the relay channel of the live channel, each under its payload
limit. Beside its events and its gap mark, a relay message can carry:

- `present`: heartbeat entries. An entry is a participant of the sending
  replica, with its kept state.
- `left`: the connection IDs of the sending replica that left.
- `sync`: true, to ask every other replica for a heartbeat of the project.

A replica applies the parts of one relay message in this order: the gap mark,
the heartbeat entries, the events, the leaves, and then the sync request. A
relayed event of a presence kind already carries its `connection`.

- The heartbeat entry of a new connection goes out before its first event.
- Every 10 seconds, each replica relays a heartbeat entry for each of its
  connections, in one transaction, as it sends a tick. A large project splits
  its heartbeat between relay messages. Each field has a limit, so one entry
  always fits one message.
- A heartbeat entry adds an unknown connection, and replaces the kept state of
  a known one. When it adds a connection or changes its state, the replica
  sends `join` to its sockets of the project.
- A connection that closes leaves at once. Its replica sends `leave` to its
  own sockets of the project and relays the leave. A full send queue keeps
  the departure until the sender can send it.
- On graceful shutdown, the replica stops taking new relay work. The relay
  sends the final departures after its pending work. The replica waits up to
  five seconds from the start of shutdown for the relay.
- A remote connection without a heartbeat entry for 30 seconds leaves, and the
  replica sends `leave` to its sockets of the project.
- A replica relays a sync request for a project when it registers its first
  socket of that project. It also relays one when the relay makes it send
  `resync` to its sockets of the project: after a gap mark, after a lost
  subscription, or after its receiver falls behind. Every other replica that
  has a socket of the project answers at once with a heartbeat.

Decision: heartbeats and expiry, not leaves alone, because a replica that
stops without its leaves would otherwise keep its people present forever.

## Resync

On `resync`, the client sends nothing again, because its own replica keeps
its state and relays it in each heartbeat. The `presence` that follows the
`resync` replaces the list of the reader. The new list holds no cursor, so
each remote cursor shows again at its next move.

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
live channel. It adds its publication to each frame anchor.

When a tab shows again, it sends its `location` again, so the tab that the
reader looks at becomes their most recently active tab. A hidden tab keeps
each new place, also one that Follow opens, until it shows, and after a
socket opens while it is hidden, its `location` and `view` wait until it
shows. After the reader leaves the pages of the project, the tab sends no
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
  while that place names the publication of the reader.
- The canvas shows the cursor and the selection of each other connection whose
  frame anchor names the publication of the reader.

### Go To And Follow

- Go to opens the publication, the screen, the viewport and the colour scheme
  of the place of the person once, and keeps the zoom and the pan of the
  reader: when the reader's stage shows the frame of the reader's last stage
  view at the place, the stage takes that view as it first shows a section
  there, unless the reader moves the view first. Otherwise the canvas opens
  the entry as for any navigation. Decision: the frame, not the layout of the
  section, because a view on a frame lands exactly wherever that frame shows.
  A person whose place names no publication offers no Go to and no Follow.
- Follow goes to the person, and then keeps the reader in step. It goes to
  each new place of the person. It sets the view of the person on the stage of
  the reader each time that view changes, and each time the stage of the
  reader shows a section after Follow opens a place. The reader keeps their
  own scroll inside each frame.
- Follow stops when the reader moves: a change of the stage view that the
  viewer reports as the reader's own, or a navigation of the reader's own,
  such as a click on another screen, Back, or a move off the pages of the
  project. The Stop control of the bar also stops it.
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
