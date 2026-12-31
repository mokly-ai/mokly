# Frame Probe Wire Protocol v11

Status: Version 11 is not built yet. The start of a live screen waits for Milestone 5 of the live screens plan (`plans/live-screens.md#milestone-5-frame-probe-and-adapter`).

This continues the
[frame probe handshake and wire protocol](./mokly-frame-probe-wire.md).
Version 11 keeps the messages and rules of
[version 10](./mokly-frame-probe-wire-v10.md) and adds the start of a
[live screen](./mokly-live-screens.md). Its envelope carries `version: 11`.

## Live Start

| Type         | Direction | Additional fields            |
| ------------ | --------- | ---------------------------- |
| `live-start` | H → F     | `requestId`                  |
| `live-state` | F → H     | `state: "ready" \| "failed"` |

`live-start` returns `ack` or `error`. The probe returns `ack` when its
document holds exactly one valid [live map](./mokly-live-screens-frame.md#the-live-map)
of a version that it starts, and the session had no accepted start. It
returns `error` with `unavailable` in every other case. It answers also when
its probe map is missing or reports an error, as it answers
`measure-content`. The `ack` comes before the probe imports the live runtime,
so it meets the five-second reply limit of the
[handshake rules](./mokly-frame-probe-wire.md#cross-origin-mount-and-handshake).

After an `ack`, the probe sends one `live-state`: `ready` when the live
runtime replaced the body, or `failed`. After `ready`, it sends at most one
more `live-state`, with `failed`. It sends `live-state` without a
subscription. Decision: a start asks for its outcome, so the outcome needs no
subscription.

The host ignores a `live-state` before an accepted start, a second `ready`, a
message after `failed`, and a message with a missing or an extra field. The
[start limit](./mokly-live-screens-frame.md#the-adapter) of the adapter applies
from the `ack`. `live-start` is not a state of the
[state channel](./mokly-frame-adapter-cross-origin.md#state-channel).

## A Live Session

After the `ack`, the session is live until it ends, also after a `failed`.
A live session answers each message as this table says:

| Message                                                                                                     | In a live session          |
| ----------------------------------------------------------------------------------------------------------- | -------------------------- |
| `list`, `scroll-to`, `measure`, and `highlight` with mode `highlight` or `pick`                             | `error` with `unavailable` |
| `list-layers`, `list-elements`, `measure-element`, `scroll-to-element`, `pick-elements` with `active: true` | `error` with `unavailable` |
| `highlight` with mode `off`, `pick-elements` with `active: false`                                           | `ack`                      |
| `subscribe`, `canvas-keys`, `inspect`, `measure-content`, `scroll-by`                                       | as in a static session     |
| `hover`, `click`, `pick-end`, `layers`                                                                      | never sent                 |
| `navigation`, `external-link`, `geometry`, and the canvas events                                            | as in a static session     |

The probe sends no `error` event for a measurement in a live session. It
reports catalogue links under the
[live link rules](./mokly-live-screens-frame.md#links-in-a-live-document).

Decision: `unavailable`, not `invalid-boundary`, because the document is not
broken. A live DOM holds no region markers by design, and `invalid-boundary`
keeps its meaning: a document that disagrees with its map.

## Earlier Viewers

The probe also answers a version 10, a version 9, and a version 8 `hello`, as
[version 10 does](./mokly-frame-probe-wire-v10.md#earlier-viewers). A session
of an earlier version has every message of its own version, and it ignores
`live-start`. So the frames of an earlier viewer stay static.

Decision: the probe answers the three earlier versions, because released
desktop shells bundle an adapter of each, and a tab can stay open across a
deploy.

## Earlier Publications

A document without a live map, such as a document of an earlier release,
refuses `live-start` with `unavailable` and stays static. Mokly Cloud serves
the probe of its own deploy to stored publications, so each publication of an
earlier release keeps working as a static one. Its details carry no
[live marker](./mokly-live-screens.md#which-views-run-live), so the host does
not start its frames.

## Related Docs

- [Frame probe wire protocol v10](./mokly-frame-probe-wire-v10.md)
- [Frame probes of earlier releases](./mokly-frame-probe-wire-earlier.md)
- [Live screen frames](./mokly-live-screens-frame.md)
- [Live screens](./mokly-live-screens.md)
