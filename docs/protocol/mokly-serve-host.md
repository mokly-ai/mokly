# Serve Host Origin

`mokly serve --host-origin {origin}` lets one host page on another origin use
the serve. The host page reads the catalogue, follows live updates, frames
the documents, inspects them through the
[frame probe](./mokly-frame-probe.md), and calls the render route. A host
program starts Serve, reads its state from the
[JSON reporter](#json-reporter), and stops it with a signal. It can also tie
the life of Serve to its own with a [lifeline](#lifeline).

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
Mokly rule names a host or gives one origin a special case. [Local host](./mokly-local-host.md) is a command that runs Serve for a host program on the same computer.
Decision: no built-in host origin, because Mokly never depends on the cloud, as
the [repository layout](./repository-layout.md) says.

## The Option

`--host-origin {origin}` is a Serve option. The `serve` command and the
command-less form take it. `{origin}` is a valid host origin when each of
these rules holds:

- It has the form `{scheme}://{host}[:{port}]`, and it does not end with `:`.
  It has no path, no query, no fragment, and no userinfo.
- It has no whitespace and no control character.
- The [URL parser](https://url.spec.whatwg.org/#concept-url-parser) of the
  WHATWG URL Standard accepts it, and its host is not empty.
- Its scheme is not `file`, in any letter case.
- Its parsed host is not `*`, and holds no `*`, `;` or `,`.
- Its serialized origin, below, is a valid host origin with the same
  serialized origin.

The scheme can be any other scheme. The opaque origin `null` and a `file:`
origin are not host origins, as the
[host origin rule of the frame probe wire](./mokly-frame-probe-wire.md#cross-origin-mount-and-handshake)
says.

Serve admits exactly one host origin. A second `--host-origin` fails with
`cli-invalid`. A value that is not a valid host origin fails with
`cli-invalid` before Serve listens, as other invalid Serve arguments do, under
the [terminal error contract](./mokly-terminal-errors.md). Decision: Serve
refuses `*`, `;` and `,` in the host, because Serve writes the host origin into
`frame-ancestors`, where `*` is a wildcard and `;` and `,` end the source list.
Such a host would let other origins frame the pages.

Serve replaces the value with the serialized origin that the URL parser
gives, such as `https://app.example` for `HTTPS://App.Example:443`. The host
origin is that serialized form. Decision: Serve serializes the value, not
refuses a value that differs from its serialized form, so that each accepted
value names the one origin that a browser sends.

Serve compares a request's `Origin` header with the host origin byte for
byte. No case folding, default-port removal, trailing slash, or scheme
substitution applies to the request.

## Cross-Origin Access

With a host origin, every Serve response carries
`Access-Control-Allow-Origin` with exactly the host origin. Serve sends it
also when the request has no `Origin` header. This includes the catalogue
index, the entry details, the live descriptor, the event stream, the
comparison routes, the documents and their resources, and the render route.
Error answers and the refusals of the loopback `Host` check carry it too.
Serve never sends a wildcard and never names another origin.

Serve sends no `Access-Control-Allow-Credentials`. Decision: no credential
grant, because Serve uses no cookie or HTTP authentication, and a host page
that reads Serve directly sends no credentials. A session host in front of
Serve answers credentialed CORS itself.

Serve answers a CORS preflight for the render route. An `OPTIONS` request to
the render route whose `Origin` is the host origin gets status 204 with
`Access-Control-Allow-Methods: POST` and
`Access-Control-Allow-Headers: Content-Type, X-Mokly-Render-Token`. Only that
request gets this answer. Every other `OPTIONS` request gets the answer that
it gets without a host origin, plus `Access-Control-Allow-Origin`. So another
origin gets no grant.

The host page then reads the live descriptor and the event stream across
origins. These routes stay outside the
[public paths](./mokly-viewer-namespace.md#public-paths) of a publication.

## Frame Ancestors

With a host origin, every response with the media type `text/html` carries
the `Content-Security-Policy` directive `frame-ancestors 'self' {origin}`, with
the host origin as `{origin}`. The Browse shell pages carry it too. Serve's
own Browse shell keeps framing its documents, and no other origin can frame
them, except the secure forms that CSP matching adds:

- For an `http:` host origin, a browser also admits the `https:` origin of the
  same host, at the same port, or at port 443 when the host origin has none.
- For a `ws:` host origin, it also admits `wss:`, `http:`, and `https:`. For a
  `wss:` host origin, it also admits `https:`.
- For `'self'` on Serve's own origin, `http://127.0.0.1:{port}` or
  `http://localhost:{port}`, a browser also admits the `https:` origin of the
  same host and port.

Decision: Serve keeps these forms, because CSP has no source that matches one
scheme only, and the owner of a host origin also controls its secure form.

## Frame Probe

With a host origin, Serve injects the frame probe and its map into each
current document and into the HTML document of each
[render route](./mokly-component-controls.md#rendering-boundary) preview. The
probe, the map, and their limits follow the
[publication boundary](./mokly-frame-probe.md#publication-boundary) of the
static build. The host mounts each document with the cross-origin adapter of
the [frame probe wire protocol](./mokly-frame-probe-wire.md) and the host
origin as its app origin.

Decision: previews get the probe, because a host that edits props mounts the
preview through the cross-origin adapter, which waits for the probe. Serve's
own shell disables scripts in its preview frames, so the probe stays inert.

Comparison snapshots, [removed previews](./mokly-removed-previews.md),
authored files, and resources stay byte-unmodified.

Serve refuses a document that cannot take the probe, such as consumer markup
with a reserved frame probe attribute, as the static build does. A refusal
is a [failed render](./mokly-on-demand.md#foreground-documents) of its view,
in the background pass and on each request for its document or its element
map. A preview with such markup answers as a failed render of the
[render route](./mokly-component-controls.md#request-and-lifecycle-rules).
Decision: a refusal fails the render, not only the delivery, so that no usage
or build state shows a view that does not load as rendered.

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
is a third reporter mode beside plain and rich. Decision: a reporter mode, not
a writer beside the selected reporter, because one reporter owns both
terminal streams.

`MOKLY_OUTPUT=json` selects the JSON reporter when the command is Serve, under
the [output mode rules](./mokly-terminal-output.md#output-mode). Decision: an
environment value, not a Serve flag, because it follows the existing
selection model and keeps the rule that `--debug-timings` always selects plain
mode.

In the JSON reporter mode, stdout carries only the JSON lines. Stderr carries
what plain mode writes to stderr. It also carries each line that plain mode
writes to stdout, in its plain form.

Serve writes these lines, with exactly these fields:

| Line                                                   | Meaning                   |
| ------------------------------------------------------ | ------------------------- |
| `{"state":"listening","url":"http://127.0.0.1:43127"}` | Serve listens at `url`    |
| `{"state":"ready"}`                                    | Browse is available       |
| `{"state":"failed"}`                                   | Serve exits with status 1 |
| `{"state":"stopped"}`                                  | Serve exits with status 0 |

`url` is the loopback URL of the plain listening line, with the real port. So
a host that passed port 0 learns the port. `ready` means that Browse is
available, as
[startup and completeness](./mokly-on-demand.md#startup-and-completeness)
defines. A failure writes its diagnostics to stderr in the
[plain error form](./mokly-terminal-errors.md#plain-compatibility), not in the
`failed` line.

`listening` and `ready` come at most once each, in that order. The last line
is `failed` or `stopped`, unless the process crashes or a signal kills it. A
[`cli-invalid`](./mokly-terminal-errors.md) failure writes no JSON line,
because Serve refuses its options and environment values before it starts. A
host ignores a line with an unknown `state`, and it ignores an unknown field,
so that a later version can add both.

Each line is one complete JSON object followed by LF, and it is at most
1,024 bytes with its LF. A host may drop a longer line. Serve flushes stdout
after each line.

Serve keeps its `SIGINT`, `SIGTERM`, and `SIGHUP` handling in every reporter
mode, so a host program stops Serve cleanly with a signal.

### Lifeline

A host program opts in to a lifeline with `MOKLY_LIFELINE=stdin` and gives
Serve the read end of a pipe as its standard input. It keeps the write end open
while Serve should run, and it gives the write end to no other process.

When a read from standard input returns end-of-file or fails, Serve stops as on
`SIGTERM`: the same [shutdown](./mokly-runtime.md#shutdown), the `stopped` line
in the JSON reporter mode, and exit status 0. Serve ignores the bytes that it
reads. So Serve and its sidecars end with the host, also after a `SIGKILL`.

The lifeline works on Linux and macOS, in every reporter mode. Serve watches
its standard input from before it reports the listening URL. It does not pass
`MOKLY_LIFELINE` to its child processes. The `mokly` npm launcher passes its
standard input to the native binary unchanged.

An unset or empty `MOKLY_LIFELINE` gives no lifeline. When Serve cannot use the
value, it runs without a lifeline and writes one warning to stderr before the
listening line. The [Serve layout](./mokly-terminal-output.md#serve-layout) sets
its form. Plain mode and the JSON reporter mode prefix it with `[mokly/warning]`:

| Cause                                                                            | Warning                                                                               |
| -------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------- |
| A value other than `stdin`                                                       | `MOKLY_LIFELINE must be stdin. Serve runs without a lifeline.`                        |
| Standard input that is not a pipe or a socket, such as a terminal or `/dev/null` | `MOKLY_LIFELINE=stdin needs a pipe as standard input. Serve runs without a lifeline.` |
| A value that is not empty, on Windows                                            | `MOKLY_LIFELINE does not work on Windows. Serve runs without a lifeline.`             |

Decision: standard input, not an extra file descriptor, because a host program
in any language can give a child a pipe as standard input. Java's
`ProcessBuilder` and .NET's `Process` cannot pass an extra descriptor.
Decision: an environment value, not a Serve option, because a CLI without the
rule ignores an unknown variable and still serves, but refuses an unknown
option with `cli-invalid`. Decision: a warning, not a `cli-invalid` refusal,
because Serve without a lifeline still serves, as for a host that gives none.
