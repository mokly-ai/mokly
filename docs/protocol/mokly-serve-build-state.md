# Serve Build State

`mokly serve` answers its build state at `/mokly-viewer/build.json`. The state
gives the newest rebuild, the failure of the newest finished rebuild, the views
of the current catalogue that wait for their first render, and the views whose
newest render failed. A program that cannot read the terminal of Serve, such
as the [Mokly MCP server](./mokly-connect-agents.md#mokly-mcp-server), reads it
to learn whether Serve has taken the newest edit, and why not.

Serve keeps serving the last good catalogue after a failed rebuild, as the
[watch runtime](./mokly-watch-runtime.md#rebuilds) says. The state is how a
reader learns that the catalogue it reads is not the newest edit.

## Route

Serve answers GET and HEAD at `/mokly-viewer/build.json` with status 200 and
the state as canonical JSON. The answer has the headers of every JSON route of
the [shell delivery contract](./mokly-shell-delivery.md#routes), and
`Cache-Control: no-store`. Serve answers each request from its current state.
Decision: `no-store`, as the other live routes of Serve, because the state
changes with each render. A validator such as an `ETag` was rejected, because
each read must still build the state to compare it.

Another method gets 405 with `Allow: GET, HEAD`. A request with a `Host` that
is not a loopback name gets 403, as every request does. When Serve cannot
encode the state, it answers 500 with the error envelope and the code
`state-failed`.

The route belongs to Serve only. The static output never holds it, and no
publication serves it. A Serve without the route answers 404, so a reader can
tell a Serve that cannot report its build state from a Serve that reports no
error.

Decision: a route of its own. A field of the catalogue index was rejected,
because a failed rebuild publishes nothing, so each failure would need a
publication. The live descriptor and the event stream were rejected, because
the shell reads them for other work and a failed rebuild changes neither.

## Format

The
[generated `BuildStateV1` type](../../packages/model/src/generated/catalogue/BuildStateV1.ts)
defines the fields. The state has the format version 1 of the
[format inventory](./mokly-format-versions.md#version-inventory). A reader
checks `schemaVersion` first and ignores a field that it does not know, so a
later Mokly can add an optional field under the same number.

| Field           | Meaning                                                                                |
| --------------- | -------------------------------------------------------------------------------------- |
| `schemaVersion` | 1                                                                                      |
| `revision`      | The revision of the publication whose views the two lists name                         |
| `rebuild`       | The newest rebuild, with its `number` and its `state`; absent before the first rebuild |
| `failedRebuild` | The `number` and the `diagnostics` of the newest finished rebuild, while it failed     |
| `pendingViews`  | Each view of the current catalogue whose first render has not ended                    |
| `failedViews`   | Each view of the current catalogue whose newest render failed, with its `diagnostics`  |

A view has the entry `path`, the `viewport` of a screen or component view,
and the `colorScheme`. A page has the light scheme only. Both lists keep
catalogue order, the order of the
[background pass](./mokly-on-demand-background.md#window-and-lookup). Both
lists are present and can be empty.

## Rebuilds

A rebuild is one action of the
[watch queue](./mokly-watch-runtime.md#actions-and-coalescing): a reload, a
rebuild, or a configuration change after a watched change, or a rebuild after
the `r` shortcut or after a render that found a changed source. The build of
Serve's start is not a rebuild. `number` counts the rebuilds of one Serve
process from 1.

| State       | Meaning                                                                   |
| ----------- | ------------------------------------------------------------------------- |
| `waiting`   | Serve accepted a change or a request, and the rebuild waits for its delay |
| `running`   | Serve prepares, validates, and publishes the candidate catalogue          |
| `succeeded` | Serve adopted the candidate                                               |
| `failed`    | Serve kept the last good catalogue                                        |

A change or a request that arrives while a rebuild waits joins that rebuild.
A change or a request that arrives while a rebuild runs starts the next
rebuild, which waits from the end of the running rebuild. While the running
rebuild runs, the state names it, and a reader keeps waiting. Serve writes the
end of the running rebuild and the next waiting rebuild in one step, so no
reader sees a moment with no rebuild between them.

A rebuild publishes its catalogue before its state becomes `succeeded`. A
reader that reads `succeeded` therefore reads the views of that catalogue or of
a later publication. Each answer takes the rebuild and the catalogue from one
moment: no rebuild starts to wait, starts to run, or ends between the two
reads.

`failedRebuild` names the newest finished rebuild while it failed. It stays
while the next rebuild waits or runs, and it goes when a later rebuild
succeeds.

A change counts from the moment that Serve accepts it as an input of the
catalogue, after its watcher reports the change. A read right after an edit can
show the state before that edit. A request counts from the moment that the `r`
shortcut or the render queues it. Decision: a request counts at its sender. A
count from the moment that the rebuild queue takes the request was rejected,
because a request that arrives as a rebuild ends could then show a finished
rebuild while the request waits.

## Views

A view of the current catalogue is pending until one render of it ends, in the
background pass or on request. After a rebuild, a screen or component view
whose document key did not change and whose published usage is `ready` is not
pending. With a host origin, the exception is a view whose newest probe verdict
is a refusal at one of two moments. The first moment is when Serve prepares the
new catalogue. The second moment is when the new catalogue replaces the old
one. That view is pending, also when Serve has not published its `unavailable`
usage yet. It stays pending when a later render passes the probe before the
replacement. Its next render in the new catalogue ends that state, in the next
background pass or on request. Each other
view of the new catalogue is pending until its next render ends. A view with
published `unavailable` usage is therefore pending after a rebuild. With a
host origin, a view that Serve refused for the frame probe has `unavailable`
usage, also when an earlier render gave it `ready` usage. A render that passes
the probe after a refusal gives it the usage of its document again, under the
[on-demand usage rules](./mokly-on-demand.md#startup-and-completeness).

A render of the replaced catalogue can end after the new catalogue replaces it.
With a host origin, its probe verdict also counts for the new catalogue, for
each view whose `ready` usage the new catalogue kept. A refusal then makes that
view failed, and Serve publishes `unavailable` usage for it. A later render of
the replaced catalogue that passes the probe ends only a refusal. It does not
end another failure of the current catalogue. Any other failure of the replaced
catalogue does not count for the new one.

Apart from that late refusal, a view is failed while its newest render in the
current catalogue failed: in the background pass or on a request for its
document. A render whose document Serve refuses under the
[frame probe rules](./mokly-serve-host.md#frame-probe) of a host origin is a
failed render. A later successful render of the view removes it from
`failedViews`.

A reader can treat Serve as settled when no rebuild waits or runs and
`pendingViews` is empty. After that point, Serve can still publish the usage of
the rendered views and the Changes status. Each such publication raises
`revision` and keeps the catalogue and its documents.

## Diagnostics

Each diagnostic is one error that Serve prints for the failure. `code` is its
category of the [terminal errors contract](./mokly-terminal-errors.md), such
as `build-invalid`. `text` is its plain error, `[mokly/{code}] {message}`
with each following line of the error, without the last line feed.

The state gives the plain form in every reporter mode. Rich mode prints the
same errors in its own layout. The text has the redaction of the terminal, so
a secret that the terminal hides is hidden in the state too.

Decision: the plain form, because it is the automation form of the terminal
and it does not depend on the terminal width. A second wording was rejected,
because it would drift from the terminal.

The state holds no build warnings. Decision: errors only, because a warning
never keeps Serve on the last good catalogue. The terminal still prints each
warning, and a later version can add warnings as an optional field.

## Readers

The route is outside the
[public paths](./mokly-viewer-namespace.md#public-paths), as the live
descriptor is. Without a host origin, Serve grants no other origin access to
it. With a [host origin](./mokly-serve-host.md#cross-origin-access), the host
page can read it, as every response of Serve.

Under [`mokly connect`](./mokly-connect-agents.md#local-serve-origin), the
local serve origin forwards each request to Serve, so the MCP server reads the
state. The link forwards each screen request, so the host can read it too. The
diagnostics hold only text that the terminal prints, so they can name local
paths, absolute paths included. Decision: no other guard, because the host
already runs agents in the checkout and reads its screens through the link.

Serve keeps the state in process memory only. It writes the state to no file
and to no publication. A new Serve process starts with no rebuild. Decision:
process memory only, because the state belongs to one Serve process. A file
was rejected, because a reader could then read the failure of a process that
has ended.
