# Render Cache Exchange

Status: `mokly publish` does not use a render cache exchange yet. The [stage 2 cache exchange milestone](../../plans/remote-render-cache.md#milestone-5-stage-2-the-cache-exchange-in-mokly-publish) adds it.

The render cache exchange is an open HTTP protocol between `mokly publish` and
a cache receiver. It moves documents of the
[render store](./mokly-render-store.md) between the local store and the
receiver. Before a side renders, the CLI fetches the documents that the
receiver holds for that side. After the publication completes, the CLI uploads
the documents that it rendered and that the receiver lacked. A receiver needs
only the published `@mokly/mokly` package and its protocol documents. Mokly
Cloud is one receiver. The
[exchange messages](./mokly-render-cache-exchange-messages.md) give the wire
form of each request and answer.

## Configuration

Only `publish` uses the exchange, and only when `--cache-endpoint` or
`MOKLY_CACHE_ENDPOINT` names a receiver. An explicit `--cache-endpoint`
overrides `MOKLY_CACHE_ENDPOINT`. An empty `MOKLY_CACHE_ENDPOINT` counts as not
set. An empty assigned `--cache-endpoint=` fails as `cli-invalid`, as every
empty assigned value does. `build` never uses the exchange, also when
`MOKLY_CACHE_ENDPOINT` is set.

The endpoint must be an absolute `http:` or `https:` URL without userinfo or a
fragment. An endpoint that breaks these rules gives the fetch warning, and
`publish` continues without the exchange. The endpoint identifies the
receiver's lookup route. Each lookup goes to the exact endpoint, with nothing
appended. The answers of the receiver give every other URL, because receiver
paths are opaque to the CLI.

When the local render store is off, `publish` sends no cache request and gives
no second warning, because the store warning already names the fault.

The bearer token is the token of the [upload CLI](./mokly-upload.md#cli):
`--token` or `MOKLY_TOKEN`, with its grammar. Its
[redaction rule](./mokly-upload.md#token-exposure) covers every line that the
exchange writes.

Decision: the CLI takes the cache endpoint from its own option or variable. A
cache URL that the publication receiver advertises was rejected, because the
Plan request comes after the build, and receiver paths stay opaque to the CLI.
Decision: an invalid endpoint warns, and `publish` continues. A `cli-invalid`
failure, as for `--endpoint`, was rejected, because no cache fault fails a
command.

## Lookup

Each side has one lookup. The lookup of a side comes after the graph
preparation of that side knows its store keys, and before the first render of
that side. It lists the store keys of that side. A store key is the key of a
stored document under the [identity rule](./mokly-render-store.md#identity):
its document key and its build identity.

The receiver answers with the listed keys that it holds and that the caller
may read, grouped by pack. Each pack gives its fetch URL and the byte range of
each of its keys. The answer also names the format version of each pack, and
the URL of the upload request.

The lookup, the upload request, and the commit each name the `branch` and the
`pullRequest` of the [upload manifest](./mokly-upload.md#upload-manifest).

## Fetch

The CLI fetches the documents of the lookup answer into the local render store
before the first render of that side. It merges the byte ranges of one pack
into as few requests as it can. The base side fetches only the keys that the
head fetch did not bring. The renders of a side then read the fetched documents
as store hits, so the render graph makes no remote read.

The fetch writes the documents to the store in batches through a fixed buffer,
so it adds no document memory. The command holds each entry that the fetch
adds until the command ends or its store turns off, under the
[bound rule](./mokly-render-store.md#bound-and-eviction). A fetched entry that
the store drops is a normal event, and its view renders.

The CLI rejects a lookup answer that names another pack format version before
it fetches a range. It checks each fetched entry before it stores the entry. The
entry must name format version 1 and the running Mokly version. Its store key
must be the key that the answer gives for its range. Its payload must match the
length and the SHA-256 digest in its header, and the entry must fill its range.
A rejected entry is a miss, and its view renders locally. A rejected entry
affects only its own key. The remote entry warning appears at most once in the
command.

A fetch that answers 404 is a miss for each key in its range. The views of
those keys render, with no warning. The exchange stays on for the other packs,
the other side, and the upload.

Decision: a 404 fetch is a miss, because a receiver can remove a pack after
its lookup answer, through eviction or an age limit. A fetch fault was
rejected, because a routine removal would then turn the exchange off for the
rest of the command and print the fetch warning.

For supported inputs, a fetched document equals a fresh render, so the
exchange changes time only. A render with unsupported inputs can reuse an
earlier result, as in the
[render store](./mokly-render-store.md#restarts-and-deletion).

Decision: the CLI checks the form of each entry, and it trusts the receiver
for the content under a key. A check of the content was rejected, because a
store key names the inputs of a render, not its output, and only a new render
can check an output. The scope rules of the receiver protect that content.

## Upload

`publish` prints the lines of its Complete answer, the summary and the viewer
URL, before the cache upload starts. After a successful
[Complete](./mokly-upload-exchange.md#complete) answer, the CLI uploads the
documents that this command rendered and that no lookup found. A key whose
fetch answered 404 counts as a key that no lookup found. The CLI reads the
documents from the local store, so it does not upload a document that the
store did not keep. It does not upload a document whose entry does not fit in
one pack. When more than 100,000 documents qualify, it uploads those of the
first 100,000 store keys in ascending order. The upload has these steps:

1. The upload request names the pack format version, and the size and the
   SHA-256 digest of each pack.
2. Its answer gives a URL and headers for each pack, and the commit URL.
3. The CLI writes each pack to its URL, with those headers.
4. After every pack write succeeds, one commit request gives the pack and the
   byte range of each uploaded key. It names each key once.

A cache upload never delays or changes the publication result, and it never
changes the exit status. A cancellation during the cache upload stops it with
the upload warning, and the exit status stays 0. A
[commit](./mokly-render-cache-exchange-messages.md#commit) keeps the first
write of a key, so an upload never replaces a remote entry that the CLI
rejected. That entry stays until the receiver drops it, and each command
renders its view meanwhile.

Decision: the result lines print at the Complete answer. Lines after the cache
upload were rejected, because the upload could then delay the result by 300
seconds.

## Entries And Packs

A remote entry holds one document with the lossless content of a render store
document: its exact bytes and every record that the store keeps with it. Its
header names the entry format version 1, the Mokly version that wrote it, the
store key, the length of its payload, and the SHA-256 digest of its payload.

A pack is a sequence of complete remote entries, at most 16 MiB (16,777,216
bytes) in total. A pack has no header of its own. The lookup answer and the
upload request name its format version 1. The
[format inventory](./mokly-format-versions.md) lists both formats.

Decision: the exchange moves entries in packs, with byte ranges for the fetch
and a commit after the pack writes. One request for each document was
rejected, because a large catalogue has thousands of views on each side. One
stored object for each document was rejected, because each object write has a
fee, and packs cut it in every store. This form also lets a receiver serve its
packs from signed storage URLs later, with no new CLI release.
Decision: a pack holds at most 16 MiB. This keeps a pack far below the 64 MiB
object cap of the Mokly Cloud file store and the memory that its API gives one
upload. A large catalogue then needs tens of packs, not thousands of objects.
Decision: each entry names its payload length, and the lookup answer gives the
range of each key, so a damaged entry never spreads past its own range. One
range for each pack was rejected, because one damaged header could then hide
every later entry of that range.
Decision: the messages name the pack format version, so the pack keeps the
rule that every exchanged format carries a version number. A pack header was
rejected, because the fetch of a range would then also need the start of the
pack.

## URLs And Credentials

Each URL of an answer must be an absolute `http:` or `https:` URL without
userinfo. It can name an origin other than that of the endpoint. The CLI keeps
the query of each URL, and it adds no query of its own. The CLI sends
the bearer token only to the origin of the endpoint: the same scheme, hostname,
and effective port. It sends no credential to any other origin. The exchange
follows no redirect. HTTPS uses the certificate trust of the
[upload exchange](./mokly-upload-exchange.md#upload-exchange).

Decision: a URL of an answer can name another origin, and that origin gets no
credential. The same-origin rule of the upload exchange was rejected here,
because a receiver could then not serve its packs from signed storage URLs
without a new CLI release. The upload exchange keeps its rule.

## Limits

Each request times out after 120 seconds, including the read of its response
body, as in the upload exchange. Each request follows the attempts, the
retried statuses, and the waits of the
[upload retries](./mokly-upload-exchange.md#retries-and-expiry). The lookup and
the fetch of one side stop after 300 seconds in total, retries included. At
that limit, a fetch fault turns the exchange off. The whole upload, from the
upload request to the end of the commit, stops after 300 seconds.

At most 8 fetch or pack write requests run at once. This bound is fixed, and
`--upload-concurrency` keeps its meaning. The
[exchange messages](./mokly-render-cache-exchange-messages.md#bounds) give the
bounds of each message.

Decision: the lookup and the fetch of a side have a total limit. Limits for
each request alone were rejected, because a receiver that never answers could
then hold the renders of a side for about ten minutes for each request.
Decision: the exchange has its own fixed bound of 8 requests. The bound of
`--upload-concurrency` was rejected, because that option would then control
more than the Blob requests of the upload exchange.

## Faults And Output

A fetch fault or an upload fault turns the exchange off for the rest of the
command. The command then renders as it would without the exchange. An entry
fault rejects only its entry. No fault of the exchange fails the command or
changes its exit status. Each fault class has one warning line, which the
command writes at most once:

| Class        | Cases                                                                                                                                                                                | Output                   | Exchange afterwards             |
| ------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------ | ------------------------------- |
| Entry fault  | A fetched entry fails a check                                                                                                                                                        | The remote entry warning | Stays on                        |
| Fetch fault  | An invalid endpoint, a lookup or a fetch that fails, times out, or gets a redirect, an invalid answer or URL, or a side that passes 300 seconds                                      | The fetch warning        | Off for the rest of the command |
| Upload fault | An upload request, a pack write, or a commit that fails, times out, or gets a redirect, an invalid answer or URL, an upload that passes 300 seconds, or a cancellation of the upload | The upload warning       | Off for the rest of the command |

A request fails when it ends with an error status after its retries, or with a
transport failure. A fetch that answers 404 does not fail, as [Fetch](#fetch)
says. The
[statuses](./mokly-render-cache-exchange-messages.md#statuses) give the meaning
of each status. The [cache warnings](./mokly-terminal-cache.md#cache-warnings)
give the text of each warning. Apart from the warnings, the exchange adds no
output line. Under `--debug-timings`, it adds the `cache.lookup`,
`cache.fetch`, and `cache.upload` spans of the
[core spans](./mokly-timings.md#core-spans), with their key, document, and byte
counts.

## Receivers

A receiver decides which keys a caller may read, and where the writes of the
caller go. It can decide from the bearer token, and from the branch and the
pull request that each lookup, upload request, and commit names. A fetch and a
pack write name neither, so a receiver that limits them can put a capability
in the URLs of its answers. The
[Mokly Cloud render cache rules](./cloud/render-cache.md) give the scopes, the
authorization, the storage, and the retention of Mokly Cloud.
