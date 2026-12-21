# Mokly Connect Link Closes And Retries

This page gives the closes of [the socket](./mokly-connect-link.md#the-socket)
of a connect link, and when the machine opens a new socket.

## Close Codes

| Close code | Sent when                                   | The machine |
| ---------- | ------------------------------------------- | ----------- |
| 1000       | The machine ends the link after its goodbye | Has ended   |
| 1001       | The host shuts down                         | Reconnects  |
| 1003       | A side got a text message                   | Reconnects  |
| 1009       | A side got a message above the limit        | Reconnects  |
| 4403       | The host ended the link                     | Ends        |
| 4408       | No answer to a ping came for 60 seconds     | Reconnects  |
| 4409       | A newer exchange replaced the link          | Ends        |

The machine reconnects after any other close and after a lost connection. The
host can give a close reason of at most 123 bytes with codes 4403 and 4409. The
machine prints it with control characters escaped.

## Close Handshake

After the host sends a close frame, it reads the socket until the first of
these events. Then it ends the connection.

- The close frame of the machine arrives.
- The machine ends the connection.
- The host has had no answer to its pings for 60 seconds. An answer that comes
  after the close frame does not count.

The host ignores each other message that it reads in this time. After code
1009, the host can end the connection at once, because it does not read the
rest of a message above the limit.

Decision: the host waits for the close frame of the machine. An end of the
connection directly after the close frame was rejected. Unread data then
resets the connection, and the machine can lose the close code.

## Retries

The first delay before a retry is 1 second. Each failed attempt doubles the
delay, up to 30 seconds. The machine waits a random time between half the
delay and the whole delay, so that many machines do not retry together. An
open socket sets the delay back to 1 second. After a 429 or 503 answer with
`Retry-After`, the machine waits at least that number of seconds.
