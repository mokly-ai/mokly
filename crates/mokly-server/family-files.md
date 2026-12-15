# mokly-server family files

This page is part of the [`mokly-server` README](./README.md). It holds the
family file guidance of the crate: the reuse rule of each family file, the
typed revision of a shared family, and the encoding of a new family.

Rebuild, usage completion, and Changes publish family files through one reuse
rule. Each snapshot keeps at most four recent records for each current family,
by the path of its parent, one for each publication kind: rebuild, usage
completion, a Changes status update, and ready Changes evidence. A record
shares the typed entries of a family, the file's `detailId`, and its encoded
payload. A new family takes that id and payload only when it has the same
entries in the same order, and each entry equals the record's entry apart from
`detailId` and `revision`, with both entries having or both lacking
`revision`. Serve decides this before it encodes a file, so an edit to one
variant encodes only the file of its own family. A supplied id alone never
proves equality.

A family that a publication builds or changes takes the revision of that
publication in each of its typed entries. A family that a publication shares
keeps the typed `revision` of the publication that built it, so this value can
be older than the revision of the snapshot. No response serves the older
value, because every served file takes the current revision from
`RevisionFile`. The `detailId` and the payload do not depend on the typed
value, because the detail identity preimage sets `revision` to `0`. Three
readers use the typed value, and each stays correct:

- [`detail_validation.rs`](../mokly-model/src/detail_validation.rs) in
  `mokly-model` checks only that a current entry has a revision and a removed
  entry has none, and that the revision is at most 9,007,199,254,740,991. An
  older revision meets both rules.
- The rebuild path in [`src/replacement.rs`](./src/replacement.rs) gives
  `RecentDetails::publish` the family of the previous snapshot. When the
  rebuilt family equals it, the snapshot shares the previous typed entries
  with their revision. No response serves that revision.
- The current detail fence of
  [`detail_context.rs`](../mokly-model/src/detail_context.rs) in `mokly-model`
  requires the revision of the index. Give it a served file or the result of
  `Snapshot::detail`, not a stored entry.

A family that matches no record serializes its
[detail identity](../../docs/protocol/mokly-catalogue-serialization.md#detail-identity)
preimage once, through the detail encoder of `mokly-model`. The hash fills only
the top-level `detailId` slot, and the family replaces only the record of its
own kind. A family file above 32 MiB sends a `detail-size` warning through
`Documents::report`, and Serve still delivers the file. `RevisionFile` stores
the bytes around the top-level `revision`, and each response inserts the
current publication's revision. The records drop the families that leave the
catalogue. They hold no snapshot, generation, render backend, or history. A
candidate copies them, so a rejected candidate leaves the live records
unchanged.
