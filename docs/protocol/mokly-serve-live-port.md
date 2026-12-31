# Serve Live Port

The live port is a second loopback port of Serve. Serve's own Browse tab
mounts the frames of [live screens](./mokly-live-screens.md) from it, so the
team's code runs on another origin than the shell.

Decision by Cal on 2026-12-31: live code runs on a second loopback port, and
only when live screens are on. The rejected options are in the
[live screens contract](./mokly-live-screens.md#where-a-live-screen-runs).

## When Serve Opens It

Serve opens the live port when its configuration has a part with `live` on,
and Serve has no [host origin](./mokly-serve-host.md). It opens the port after
the main port and before it reports the listening URL. A reloaded
configuration that turns `live` on in a part opens the port then. The port
stays open for the life of the process. With `live` off in every part, Serve
opens one port.

Decision: the setting alone decides the live port, and Serve has no option of
its own for it, so one setting answers both questions.

With a host origin, Serve opens no live port. The documents of its main port
then hold the [live nodes](./mokly-live-screens-frame.md#the-live-map) of each
live view, and the host page can start their frames. Serve's own shell shows
static frames. Decision: the frames of the host page already have another
origin than the page that shows them.

## How Serve Chooses The Port

Serve binds the live port on `127.0.0.1` only. It tries the port after the
main port first, then each next port, with the search of the
[main port](./mokly-runtime.md#serve), and it keeps the port for the life of
the process. When the main port is port 0, the operating system chooses the
live port too. Decision: the port next to the main port, because a reader
of a remote machine can then forward two ports that are easy to find. A port
that the operating system always chooses was rejected for that reason.

The [live descriptor](./mokly-shell-delivery.md#live-descriptor) names the
live port, and Serve's shell reads it there. A live frame of Serve's shell loads
nothing until the first descriptor installs, so it loads one document. A
failed load of the descriptor ends the wait: the frame loads its static
document, and it opens live when a later descriptor names the port. The plain output and the
[JSON reporter](./mokly-serve-reporter.md#json-reporter) add no line for it,
because no reader opens the port directly. The shell frames the live port
with the host name of its own page, `127.0.0.1` or `localhost`. A shell page
on another host name, or on `https`, shows static frames, because the live
port refuses that `Host` and that frame ancestor. A browser can
run both ports in one process, because a site ignores the port, so a live
screen that blocks its thread can also stop the shell.

## What It Serves

The live port answers `GET` and `HEAD` for these paths only:

| Path                                    | Content                                                                                                     |
| --------------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| `/static/mokly-generated/<route>`       | the current documents and their styles and assets, as the main port serves them                             |
| `/static/mokly-generated/mokly.live/**` | the [browser output](./mokly-live-screens-build.md#the-output) of each live part and the shared link tables |
| `/static/<closure path>`                | the authored resources that the documents reference                                                         |
| `/mokly-viewer/client/frame-probe.js`   | the [frame probe](./mokly-frame-probe.md)                                                                   |

A document of the live port is the render of the same document key as on the
main port. It holds the frame probe and its map under the
[publication boundary](./mokly-frame-probe.md#publication-boundary), and for a
live view the live nodes. A document that cannot take the probe is a failed
render of its view, as the [host origin rule](./mokly-serve-host.md#frame-probe)
says.

Every response of the live port carries `X-Content-Type-Options: nosniff` and
the `Content-Security-Policy`
`frame-ancestors 'self' http://127.0.0.1:{port} http://localhost:{port}; form-action 'none'`,
with the main port as `{port}`. Decision: Serve sets only these two
directives, because Serve's frames load other resources today, and the
decision on forms names only the form rule. Decision: `'self'` lets a live
document frame its own resources, such as a local nested page, because such
a frame gets no access that the live document does not already have.

## What It Refuses

- Every other path answers 404: `/`, `/view/**`, `404.html`, the catalogue
  index, the entry details, the deployment file, the live descriptor, the
  build state, the event stream, the comparison routes, the render route and
  its previews, the removed previews, and the shell bundle.
- Every method other than `GET` and `HEAD` answers 405.
- A request whose `Host` is not `127.0.0.1:{live port}` or
  `localhost:{live port}` gets the refusal of the loopback `Host` check of the
  [control requests contract](./mokly-component-control-requests.md).
- No response carries `Access-Control-Allow-Origin` or the render token.

The main port refuses a render call from the live port's origin, as it
refuses every [other origin](./mokly-serve-host.md#other-origins). So a live
frame cannot read the render token, call the render route, or read a viewer
endpoint.

## Updates

A live file of a part compiles at its first request, under the
[Serve compile rule](./mokly-live-screens-build.md#serve). When an edit changes
the document key of a live view, the shell loads its live frame again and
starts it, so its state resets.

## When It Cannot Open

When Serve cannot bind a live port, it writes one warning to stderr before the
listening line and serves every view static. The live descriptor then names no
live port, and the shell starts no frame. The
[Serve layout](./mokly-terminal-output.md#serve-layout) sets the form of the
warning, and plain mode and the JSON reporter mode prefix it with
`[mokly/warning]`:

```text
Serve could not open a port for live screens, so every screen stays static: {cause}
```

Decision: a warning, not a failure, because the static render is still
correct.

## Related Docs

- [Live screens](./mokly-live-screens.md)
- [Serve host origin](./mokly-serve-host.md)
- [Mokly build and browse runtime](./mokly-runtime.md)
- [Component control requests](./mokly-component-control-requests.md)
