# Frame Access Renewal

This continues the [frame access contract](./mokly-frame-access.md). It
defines how `postMessageAdapter` gives new access tokens to the frames after
their handshake, and the access relay of the frame probe that passes them to
the access worker. The terms, the
[access channel](./mokly-frame-access.md#access-channel) and the `access`
callback are those of the frame access contract.

## Renewal

The relay of a document that the access worker controls asks for a token
after `ready`, as the [access relay](#access-relay) says. The adapter answers
the first `request` after `ready` in each mount: it calls `access` and sends
the answer as a `token` message. It ignores a later `request` after `ready` in
that mount, and that `request` is no access failure.

A mount joins the renewal clock when its frame is ready and has sent a
`request` in that mount, before or after `ready`. While the adapter holds a
token and the clock has a mount, it renews the token. A renewal calls `access`
and sends the answer as a `token` message to each mount on the clock, and to
no other frame. A renewal starts when 60 seconds remain
before `expiresAt`, but no sooner than 10 seconds after the previous `access`
call. Only one renewal runs at a time. A failed renewal sends nothing and runs
again at the next renewal time. On each `visibilitychange` to a visible page
and on each `pageshow`, a renewal whose time has passed runs at once.

Decision: renewal also on `visibilitychange`, because iOS pauses the timers of
background tabs, and on `pageshow`, because the timers of a page in the
back-forward cache stop. A loaded page gets `pageshow` only when the browser
restores it from that cache.

Decision: renewals go only to frames that asked, not to every ready frame and
not with each `ready`, because a frame that opens with the cookie needs no
token, and a frame that loads through an existing worker or during a remount
still asks for one.

## Access Relay

The [frame probe](./mokly-frame-probe.md) holds the relay. After the first
handshake of its document, the relay sends one `request` with
`controlled: true` when the access worker of its own origin controls the
document. It sends no other access message. After its handshake, the frame
probe accepts a `token` message as the access channel defines. It forwards
the message to the access worker of its own origin when that worker controls
its document, and otherwise it drops the token.

Decision: the relay lives in the frame probe, not in a second script in every
screen, because it uses the trust check of the frame probe and adds no script
to the documents.

## Related Docs

- [Frame access](./mokly-frame-access.md)
- [Frame probe](./mokly-frame-probe.md)
- [Frame probe handshake and wire protocol](./mokly-frame-probe-wire.md)
