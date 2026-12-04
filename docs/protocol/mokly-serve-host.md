# Serve Host Origin

Status: The host origin of Serve and the JSON reporter mode are not built yet. [Milestone 14](../../plans/mokly-connect.md#milestone-14-serve-admits-a-host-origin) of the Mokly Connect plan builds them. That milestone also names the option that selects the JSON reporter and the fields of its lines.

`mokly serve --host-origin {origin}` lets one host page on another origin use
the serve. The host page reads the catalogue, follows live updates, frames
the documents, inspects them through the
[frame probe](./mokly-frame-probe.md), and calls the render route. A host
program starts Serve, reads its state from the
[JSON reporter](#json-reporter), and stops it with a signal.

Without `--host-origin`, Serve behaves as the
[on-demand contract](./mokly-on-demand.md), the
[shell delivery contract](./mokly-shell-delivery.md), and the
[component controls contract](./mokly-component-controls.md) say.

Decision: Serve itself admits the host origin. A proxy in front of Serve that
adds the headers and the probe was rejected, because Serve's render check
would then live in header rewrites, and a proxy has no data for the probe's
map. Decision: the host origin is a command-line option, not an in-process
setting, because a command-line contract serves a host program in any
language.

## Hosts

Mokly stays host-neutral. Serve takes the host origin as an argument, and no
Mokly rule names a host or gives one origin a special case. Decision: no
built-in host origin, because Mokly never depends on the cloud, as the
[repository layout](./repository-layout.md) says.

Two hosts use the option:

- A desktop shell passes its own app origin, such as `mokly-app://desktop`,
  so that its viewer shows the live screens of a local checkout.
- [`mokly connect`](./mokly-connect.md#serve) passes the `hostOrigin` of its
  exchange.

## The Option

`--host-origin` is an option of `serve`. It takes one value: a serialized
origin of the form `{scheme}://{host}[:{port}]`. The value has no path, no
query, no fragment, and no userinfo. It is not `"null"`. The scheme can be any
scheme, but a `file:` origin is not a host origin, as the
[host origin rule of the frame probe wire](./mokly-frame-probe-wire.md#cross-origin-mount-and-handshake)
says.

Serve admits exactly one host origin. A second `--host-origin` fails with
`cli-invalid`. A value that is not a valid host origin fails with
`cli-invalid` before Serve listens, as other invalid Serve arguments do, under
the [terminal error contract](./mokly-terminal-errors.md).

Serve compares a request's `Origin` header with the host origin byte for
byte. No case folding, default-port removal, trailing slash, or scheme
substitution applies.

## Cross-Origin Access

With a host origin, every Serve response carries
`Access-Control-Allow-Origin` with exactly the host origin. This includes the
catalogue index, the entry details, the live descriptor, the event stream,
the comparison routes, the documents and their resources, and the render
route, error answers included. Serve never sends a wildcard and never names
another origin.

Serve answers a CORS preflight from the host origin for the render route. The
answer allows `POST` and the `Content-Type` and `X-Mokly-Render-Token`
request headers.

The host page then reads the live descriptor and the event stream across
origins. These routes stay outside the
[public paths](./mokly-viewer-namespace.md#public-paths) of a publication.

## Frame Ancestors

With a host origin, every HTML document response carries the
`Content-Security-Policy` directive `frame-ancestors 'self' {origin}`, with
the host origin as `{origin}`. Serve's own Browse shell keeps framing its
documents, and no other origin can frame them.

## Frame Probe

With a host origin, Serve injects the frame probe and its map into each
current document that it serves. The probe, the map, and their limits follow
the [publication boundary](./mokly-frame-probe.md#publication-boundary) of the
static build. Comparison snapshots stay byte-unmodified. The host mounts each
document with the cross-origin adapter of the
[frame probe wire protocol](./mokly-frame-probe-wire.md), with the host origin
as its app origin.

Without a host origin, served documents stay byte-unmodified, as the
[delivery constraints](./mokly-frame-probe.md#delivery-constraints) say.

## Render Calls

With a host origin, Serve accepts a render call whose `Origin` is the host
origin. The call still needs the `X-Mokly-Render-Token` of the
[render route](./mokly-component-controls.md), which the host reads from the
live descriptor. A render call whose `Origin` is `http://` plus the accepted
`Host` stays accepted, so Serve's own Browse shell keeps its controls.

## Other Origins

A request from any other origin gets no CORS grant: its response names only
the host origin, so a browser does not give that page the body. Serve's
existing refusals stay:

- The loopback `Host` check of the
  [component controls contract](./mokly-component-controls.md) stays. It
  applies to the requests of the host origin too.
- A render call from any other origin, or with a missing or wrong token,
  answers 403.
- Forwarded headers grant nothing and never repair `Host` or `Origin`.

Decision: Serve refuses every other origin, because the host that started
Serve names the one page that it trusts.

## JSON Reporter

Serve has a JSON reporter mode for a host program that supervises Serve. It
is a third reporter mode beside plain and rich, under the
[output mode rules](./mokly-terminal-output.md#output-mode). Decision: a
reporter mode, not a writer beside the selected reporter, because one reporter
owns both terminal streams.

In the JSON reporter mode, Serve writes one JSON line for each of these
states:

- **listening**: Serve listens. The line gives the loopback URL that Serve
  answers on, so that a host that passed port 0 learns the port.
- **ready**: Serve is ready, as
  [startup and completeness](./mokly-on-demand.md#startup-and-completeness)
  defines.
- **failed**: Serve fails.
- **stopped**: Serve stops.

Each line is one complete JSON object followed by LF.

Serve keeps its `SIGINT`, `SIGTERM`, and `SIGHUP` handling in every reporter
mode, so a host program stops Serve cleanly with a signal.
