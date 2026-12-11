# Live Channel Client Events

This is the client event sub-contract of [Live channel](./live-channel.md):
how the server passes client events between the sockets of a project and
relays them between the replicas.

## Client Events

A client event comes from one socket. The server sends it to other sockets
of its project on a best-effort basis. A client event kind can name a
coalesce key. The server collects client events in ticks of 50 ms. In each
tick, it keeps only the last event of each socket and coalesce key, and every
event of a kind without a key. At the end of the tick, it sends the kept
events to its own sockets of the project, except the socket that sent each
event, and to the relay. The server stores no client event, so a socket that
is not open when a tick goes out never gets the events of that tick.

The replicas relay client events through the Postgres channel
`mkc_live_relay`. A relay message holds the ID of the sending replica, the
project and the events. It stays under 7,900 bytes, because Postgres refuses
a payload of 8,000 bytes or more. A larger tick splits into more messages. A
replica sends all relay messages of one tick in one transaction, because each
notifying commit takes a lock that serializes every notifying commit of the
database. A replica ignores the relay messages with its own ID, because it
already sent those events to its own sockets.

The relay drops events if the send queue is full, a send fails, the sender
is waiting to reconnect, or an event cannot fit in a relay payload. The
sender records the project of each dropped event. The next relay transaction
includes a gap mark for each recorded project. The optional `gap` field is
`true` when a relay message carries a mark.
