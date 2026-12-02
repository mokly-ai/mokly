# Render Store

Status: The sidecar release thread and finite file response bodies do not pause the writer yet. The [remaining writer activity owners item](../../plans/follow-ups/render-store-idle-work-owners.md) adds them. Serve still skips [offers of views that render again](../../plans/follow-ups/serve-skips-offers-of-rerendered-views.md) and has a [store index limit](../../plans/follow-ups/serve-store-index-limit.md).

The render store keeps the complete documents that `mokly serve`, `mokly build`,
and `mokly publish` render, so that a later command reuses them instead of
rendering them again. It is the render kind of the
[Mokly cache](./mokly-base-cache.md). The
[common cache rules](./mokly-base-cache.md#cache-location-and-ownership) give
its location, ownership, leases, receipts, durability, damaged-entry rule, and
eviction order. The [render cache](./mokly-runtime.md#render-graph-and-cache)
of each process keeps its own bound and its own rules.

## Stored Documents

Serve, `build`, and `publish` read and write the store for the head side and
the base side of Changes. The three commands share the versioned render
directory of the repository's cache. A later Serve reuses the documents of a
`build`, and the reverse. The store has no setting.
Decision: the commands share one render kind. A separate namespace for `build`
and `publish` was rejected, because the store key already separates builds, so
a second namespace would only lose reuse.

A stored document keeps its exact bytes and every record that a fresh render
keeps with it: the ownership tree, usage, resource evidence, instance
identities, links, build warnings, and content type. The store keeps no
description, fragment, live prop render, catalogue state, or Changes result.
Decision: the store keeps complete documents only. Stored descriptions were
rejected, because a description depends on peers, the environment, and the
time, so a stored one can be stale. Stored sidecar fragments were rejected,
because a restart would still compose every document. A stored Serve state
with the index, the details, and Changes was rejected, because it would store
descriptions too.
Decision: the store serves `build` and `publish` too. A view that a capture
drops is then read back instead of rendered again, and a later command reuses
the stored documents. A store for Serve only was rejected, because a large
build then renders again each view that its captures drop, and no build reuses
an earlier render. The cost is accepted: a render with unsupported inputs, such
as the clock or environment variables, can reuse an earlier result in static
output and in a publication, as it already can in Serve.

## Identity

Each stored document has a key that covers its
[document key](./mokly-rendering.md#document-assembly) and its build identity.
A command reuses a stored document only when both are equal to those of the
document that it would render, so the documents of another build are absent.
The build identity covers:

- the platform: the operating system and the architecture;
- the build of the native core, so two builds at one Mokly version never share
  a document;
- for a document with a sidecar render, the
  [toolchain identity](./mokly-sidecar-recipes.md#reuse-and-identity) of its
  generation and the compilation inputs that the document key does not cover,
  such as `jsconfig.json` candidates, `extends` targets, peer manifests, and
  the `tsconfig.json` and `package.json` candidates above the source root.

A document without a sidecar render has no sidecar part. JavaScript source
bytes are not part of the build identity, because the document key covers
them, so an edit misses only the documents whose keys moved. The sidecar part
is unknown when the compilation lacks the complete and stable reuse evidence
that the [bundle cache](./mokly-base-cache.md#stable-capture) needs. The
command then neither reads nor writes the documents that need that part. When
the command cannot read the native build identity, the store is off for the
process, as after a store fault. The head side and the base side share a stored
document when both keys are equal.
Decision: the build identity reuses the toolchain identity and the compilation
evidence of the recipe rules, and adds the native core build. A short list of
the Node version, the Mokly version, and the `jsconfig.json` chain was
rejected, because a local rebuild at one version, an `extends` file, or a peer
manifest could then serve an older document. The whole bundle as the identity
was rejected, because one source edit would then miss every unchanged view.

## Reads

Each command opens and prepares the store outside the render path: it reads
the native build identity and indexes the stored documents. Serve does this
while it starts. A lookup before that preparation ends is a miss. Opening the
store announces the cache directory, also when the store holds no entry. The
[cache output rule](./mokly-terminal-cache.md#cache-directory) decides when
that line prints: a line from Serve's startup waits for its ready output. The
preparation never waits for the line.
In `build` and `publish`, rendering starts after the writer first waits for
work or exits.

Each command reads the store after a render cache miss and before it renders
the document, on both sides. So in `build` and `publish`, a view that the head
capture or the base capture drops is read back from the store when the store
holds it, and it does not render again. A stored read and a fresh render of the
same side give equal results: the same bytes, public closure, link check
results, build warnings, usage, and resource evidence. A read updates the
access order of the entry that holds the document.

A read takes no index lock to look up its document. No read waits for the entry
reads, the store writes, or the index updates of another operation. A held
entry lock turns a read into a miss, also when the holder works on another
entry that shares the lock. After preparation ends, another operation that
reads or updates the index never turns a read of an indexed document into a
miss.
Decision: each index update publishes a complete snapshot of the index, and a
lookup uses the last published snapshot. This keeps renders from waiting for
the entry reads and store writes of an update, and adds no miss while other
operations use the index. A miss while another operation holds the index was
rejected, because it loses hits on stored documents. A wait for the index was
rejected, because a render would then wait for those entry reads and store
writes, or for one paused update.

A head hit can also feed the
[return warm-up record](./mokly-sidecar-return-warmup.md#recorded-renders),
which owns the feed rules. The store keeps no data for the warm-up. The feed
changes neither which documents the store keeps nor the entry format.

## Writes

Each command offers each document that it renders to the store, after the
document passes the closure walk and the link checks of its side. A render and
a Serve publication never wait for a store write.

When `build` or `publish` renders a view again outside a capture, the new
composition passes its own closure walk and link checks before it enters the
render cache. Its successful checks add the files it reaches to the public
closure. A failed closure walk returns the composition for the current read
and skips cache insertion and the offer.

In Serve, the writer may write only after Serve completes its first Changes
result, ready or unavailable. After that, it starts a new encoding or save only
while Serve is idle. Serve is idle when the `changesStatus` of the current
revision is `ready` or `unavailable`, under
[Changes in Serve](./mokly-changes.md#changes-in-serve), and no other Serve
work is in flight. That work includes a foreground request, a watch action,
also one that the `r` shortcut starts, a base ref refresh, a render worker job,
a comparison capture, and any sidecar pool work, calls and maintenance
included. An encoding or a save that already started may finish.

In `build` and `publish`, the writer starts each write at once. It waits
neither for Changes nor for idle work. Before a successful `build` or
`publish` ends, the writer finishes the writes that it holds.
Decision: `build` and `publish` write at once. Serve's wait for Changes and
for idle work was rejected there, because the render cache drops most
documents of a large build before the build ends, and a write needs its
document in the render cache.
Decision: a successful `build` or `publish` finishes its held writes before it
ends. Dropping them, as Serve's shutdown does, was rejected, because the
command would then lose the documents of its last views, and the
[render cache exchange](./mokly-render-cache-exchange.md) uploads from the
store.

Offers wait in the pending set until the writer takes them. The pending writes
have a fixed count and a fixed byte bound, and an offer that finds no room is
dropped. No write waits for a lock, so a held lock drops the write. Serve's
shutdown drops the pending writes, and so does the end of a failed or
cancelled `build` or `publish`. A later command renders a dropped document
again.

A pending write holds no copy of its document. The writer takes each document
from the render cache when it writes, and a document that has left the render
cache is not written. The writer encodes one document at a time. Its batch
and its segment buffer together stay within the
[writer budget](./mokly-timings.md#budgets). The writer's work, its segment
buffer included, uses the transit reserve of the render cache. The writer takes
an encoder lease only to encode a document that is not compact yet. A document
that finds no room or no free lease is dropped. A write never promotes,
refreshes, or counts a lookup of the render cache. So the store adds no
document memory outside the render cache bound.
Decision: pending writes name documents that the render cache keeps, so the
render cache stays the one owner of document memory. A queue of documents with
its own byte bound was rejected, because it keeps documents alive after the
render cache evicts them. A write during the render was rejected, because it
delays the render. An unbounded queue was rejected, because it breaks the
memory bound. In Serve, writes wait for the first Changes result and for idle
Serve work. Writes during other Serve work were rejected, because they compete
with it for the encoder leases, the transit reserve, and the disk. A pause around
sidecar calls alone was rejected, because render worker jobs and Changes would
then still compete.

Each [`render.store` record](./mokly-timings.md#core-spans) also reports the
writer's memory in bytes of capacity. `memory_queue_peak` is the highest
capacity of the pending set and the active batch. `memory_segment_peak` is the
highest capacity of the segment buffer with its fixed owner.
`memory_export_peak` is the highest simultaneous capacity of the temporary
encoding buffers, the encoder's known buffers included, and
`memory_codec_peak` is the highest capacity of those encoder buffers.
`memory_known` is the current simultaneous total of all of them, and
`memory_known_peak` is its highest value, not a sum of the separate peaks.
These fields leave out allocator rounding, free pages, the nodes of tree maps,
and the opaque workspace of the compressor. `queue_bookkeeping_charge` allows
for the tree map nodes of the pending set, and `codec_charge_peak` is the
highest encoder reservation, its opaque workspace included. Both are charges,
not measured memory.

## Entries And Faults

[Render Store Entries And Faults](./mokly-render-store-entries.md) gives the
entry format, the checks of a reader, the fault classes, and their output.

## Bound And Eviction

The render kind has its own fixed [byte bound](./mokly-timings.md#budgets).
The bound counts complete entries, the staged writes of every process, and
replaced or evicted data that is not yet deleted. Before a write, Mokly makes
room for the whole new entry: it evicts the least recently used entries first,
under the common eviction rule. When it cannot make room, Serve drops the
write.

A `build` or `publish` holds each entry that it reads or adds until the command
ends or a [store fault](./mokly-render-store-entries.md#faults) turns off the
store. Eviction never removes a held entry. When the held entries leave no room, a `build` or
`publish` still adds its entry, and the store passes its bound. When the
command ends, eviction brings the store back within the bound. This eviction
does not wait for a lock. When another process holds a lock that the eviction
needs, the command skips that part of the eviction, and the next open of the
store or the next write evicts instead. A crash leaves the store above its
bound until a later command opens the store and evicts.
Decision: the bound is 2 GiB, as for the source and dependency kinds, and
`build` and `publish` hold their entries above it when needed. So a command
reads back each document that it stored, at every catalogue size, and the store
returns to its bound after each command. A fixed bound without the hold was
rejected, because a command whose documents pass the bound evicts each entry
before it reads the entry again. A setting that raises the bound was rejected,
because no other cache bound has one, and CI users would have to find it. A
fixed count of entries was rejected, because document sizes vary.
Decision: the eviction at the end of a command skips the work that a lock of
another process blocks. A wait for that lock was rejected, because no cache
operation waits for a lock.

## Restarts And Deletion

A later command for the same repository and the same build reads each stored
document whose keys are equal. It renders only the documents that are new,
changed, evicted, or dropped, and the documents that it needs before the store
is prepared.

For supported inputs, a stored document equals a fresh render, so deleting the
cache changes time only. A render that reads files, environment variables, the
clock, or random values is
[unsupported](./mokly-watch.md#invalidation-through-the-render-graph). It keeps
its stored result across restarts and commands, in static output and in
publications too, until its key moves, its entry leaves the store, or the cache
is deleted. Deleting the cache can then change its result.
Decision: a restart reuses the stored result of a render with unsupported
inputs. Keying these inputs was rejected, because Mokly does not observe them.
Rendering every document again after a restart was rejected, because the first
Changes then waits for the whole render pass.
