# Render Store Entries And Faults

Continuation of [Render Store](./mokly-render-store.md).

## Entry Format

An entry holds a bounded batch of complete documents. It names the entry
format version 1, the Mokly version that wrote it, the SHA-256 digest of its
payload, and the SHA-256 digest of each document. A reader rejects another
format or Mokly version before it reads the payload. Before the store indexes
an entry that this process did not write, it checks the size of the entry and
the digest of its whole payload. Before it serves a document, it checks the
digest of that document and that the entry is still the one that it indexed.
A replaced entry is checked as a whole again. The payload is lossless: a read restores the exact bytes and
every record of the document.

One durable receipt publishes the whole entry, after all of its data is
durable, under the common rules. So a reader finds every document of an entry
or none of them.
Decision: an entry holds a batch of documents. One entry for each document was
rejected, because one durable publication for each document stores too few
documents of a render pass. Entries without durable flushes were rejected,
because they break the common durability rule. A read refreshes the whole
entry, and eviction removes the whole entry, so eviction is coarser than one
document.

## Faults

Every rejected entry is a miss, and Mokly then renders the document as it
would without the store. No store fault fails a render, a publication, or a
command. The fault classes and their output are those of the
[bundle cache](./mokly-base-cache.md#bundle-entries). Each store event other
than a hit or a stored write falls into one class:

| Class        | Cases                                                                                                                                                                                                                          | Output                         | Store afterwards                |
| ------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------ | ------------------------------- |
| Entry fault  | A damaged, unreadable, or foreign entry                                                                                                                                                                                        | The entry warning at each read | Stays on                        |
| Store fault  | A filesystem or platform error outside one entry, or an invalid cache location                                                                                                                                                 | The directory warning, once    | Off for the rest of the process |
| Normal event | A held entry lock at a read, a held lock at a write or at an index or access-order update, a full set of pending writes, no room or no free lease for a write, a document that left the render cache, or a cancelled operation | None                           | Stays on                        |

A damaged entry has a damaged receipt or header, a wrong size or digest, or a
document that does not decode or does not match its key. A foreign entry has another
format or Mokly version. An unreadable entry has a file that Mokly cannot
read. After an entry fault, Mokly tries once, without waiting, to remove the
rejected entry, under the removal rule of the bundle cache. The
[cache warnings](./mokly-terminal-cache.md#cache-warnings) give the text of
both warnings.

When a store fault turns off the store, a `build` or `publish` immediately
releases all its command leases.
