# Catalogue Hosting: Storage Boundary

This is the storage sub-contract of
[Catalogue hosting](./catalogue-hosting.md#storage-boundary): the blob
identity, the stream reads and the storage adapters behind the catalogue
origins.

## Storage Boundary

Blob identity is per project, and an object key carries the content hash and
an incarnation that fences its lifetime, so a later reincarnation uses a new
key and a delayed deletion cannot remove fresh content.
[Publication storage](./persistence-publication-storage.md)
defines the identity and the exact maintenance lookup. Object keys are
storage names, never product URLs.

A stream open returns the total length of the object and the selected range,
or the complete object when no range was requested. A range is a pair of
inclusive offsets validated against the total length, so an adapter never
receives an unsatisfiable selection, and an adapter rejects an object whose
actual length differs from the indexed length. Viewer artifact reads use the
bounded whole-object read and verify every byte before use.

A full response follows the body integrity rule of
[catalogue delivery](./catalogue-delivery.md#headers-and-cache).
The origin streams every stored body from storage and never buffers a whole
representation. The [frame probe](./catalogue-hosting.md#frame-probe) body comes from memory. A
storage read error is logged once and ends the response body without a second
HTTP status.

Streamed GCS media uses a ten-second connect timeout, a 60-second limit on
header receipt and a 60-second provider idle limit that counts only time
spent waiting on the provider; time during which the client leaves the body
unpolled never counts, so a slow reader cannot lose a healthy response by
pausing. No deadline spans the complete response body. Buffered JSON
operations keep finite whole-operation timeouts.

The GCS bucket is private. An optional `MKC_GCS_PREFIX` scopes the physical
name to `<prefix>/sha256/<hash>/<incarnation>` without changing logical keys
or public URLs; see
[object prefixes](./persistence-publication-storage.md#object-prefixes). The local
adapter uses an exclusively owned directory and publishes immutable files
atomically. Both verify supplied bytes before a write.
[Retention](./retention.md) owns reference accounting, failed-attempt
recovery and orphan cleanup.
