# Pack bytes can reveal entries beyond a lookup

- **Severity:** High. **Effort:** Medium. **Confidence:** Medium. **Harder later:** Yes.
- **Kind:** Needs decision.
- **Added:** 2026-12-02, from round 1 of the review of the branch
  `calummoore/remote-cache-feature-jkjb`, finding 101: option D of its check,
  which waits for the user. The branch applied option A to the protocol pages
  in commit `a9d4a58b2`.
- **Location:**
  - `docs/protocol/mokly-render-cache-exchange.md`, sections "Fetch",
    "Entries And Packs", and "URLs And Credentials".
  - [`docs/protocol/cloud/render-cache.md`, "Routes"](../../docs/protocol/cloud/render-cache.md#routes):
    the read capability of each pack URL with the order of its checks, and
    the decision that a cache read reveals nothing that the sources do not
    give.
  - `docs/protocol/cloud/render-cache-storage.md`, section "Storage".
  - `plans/remote-render-cache.md`: user decisions 1 E and 5 E of 2026-12-02,
    the design call of 2026-12-02 under "Stage 2: Mokly Cloud as a receiver"
    that the receiver has no route that lists keys or entries, the note
    "Reads reveal nothing new" under decision 1, Milestone 5, which builds
    the remote entry codec, and the capability task of Milestone 6.
  - `crates/mkc-publications/src/capability.rs:38`, `HmacCapabilityFactory`,
    the signer of the catalogue capabilities.
- **Reason:** Option D adds two dependencies and a new entry format to the
  open exchange, and no recorded user decision covers that change.

- **Source:** Review.
- **Category:** Security.
- **Terms:**
  - **Store key:** the key of one stored document: its document key and the
    build identity of the Mokly build that rendered it. Only a caller with the
    sources and the same Mokly build can compute it.
  - **Remote entry:** one document in the format of the open render cache
    exchange. Its header names the format version, the Mokly version, the
    store key, the length of the payload, and the digest of the payload.
  - **Pack:** one stored object of at most 16 MiB that holds a sequence of
    complete remote entries. A fetch reads a byte range of it.
  - **Lookup:** the request in which `mokly publish` names the store keys of
    one side. The receiver answers the keys that the caller may read, with a
    fetch URL for each pack and a byte range for each key.
  - **Signed storage URL:** a short-lived URL of a storage provider that
    grants a whole object by itself, with no bearer token and no receiver
    code at the read.
- **Background:**
  - A scope is the part of the cache of a project that one branch or pull
    request writes. A lookup answers only the keys of the scopes that its
    caller may read. User decision 1 E of 2026-12-02 set the scopes of
    project tokens: their uploads get CI scopes of their own, which cloud
    builds never read. Only a token with a writer right writes the CI scope
    of the default branch.
  - The Mokly Cloud receiver has no route that lists keys. A lookup must name
    each key. The cloud page records the decision: a cache read reveals
    nothing that the sources do not give. The plan of stage 2 says the same
    in a design call of 2026-12-02. It also says "Reads reveal nothing new"
    in the context of decision 1, the decision on which uploads may write
    documents that builds reuse.
  - A pack holds many entries, and the header of each entry names its store
    key in plain text.
  - User decision 5 E of 2026-12-02: the API stores and serves packs from
    Google Cloud Storage for now, in a form that any store can serve. A later
    move to signed storage URLs, options B or C of decision 5, then changes
    only the receiver, with no new CLI release. The decision keeps that move
    open, but it did not choose it. The storage page says that signed storage
    URLs and Cloudflare R2 were not chosen yet.
  - The review of 2026-12-02 found that a pack read checked only the bearer
    and the scope of the pack. A caller could then read every entry of a pack
    that its lookup touched, also the entries whose keys it never named.
  - The branch applied option A to the protocol pages. The URL of each pack in
    a lookup answer carries an expiring read capability, which the API signs
    as it signs the catalogue capabilities. It binds the bearer identity, the
    project, the scope of the lookup, the pack, and the set of granted
    entries. It expires no earlier than 300 seconds after the answer.
  - A pack read checks the signature, the expiry, and the bearer of its
    capability first. A read that fails one of these checks answers
    `upload-forbidden`, also for a pack that does not exist. When they pass,
    a removed pack answers `not-found` for any range. A range outside the
    granted entries of a stored pack answers `upload-forbidden`.
  - No code implements the capability yet. Mokly Cloud has no render cache,
    and the capability task of Milestone 6, which builds the receiver, is
    open.
  - That limit lives in receiver code. With a signed storage URL, which grants
    a whole object with no receiver code at the read, a holder reads the
    whole pack, with the store keys of its headers. A project token can name
    any pull request number at lookup, so those keys can lead to more packs in
    the scopes that it may read.
  - Normal readers already have the sources. Cloud builds never build fork
    pull requests, and anyone who can push a branch can use a project token.
    So the key limit guards against a leaked or shared credential whose
    holder lacks some sources.
  - The remote entry codec belongs to Mokly alone. A reader accepts only
    entries of the running Mokly version, and the receiver parses no entry.
    So a change of the codec needs no cloud change and no second
    implementation. Milestone 5 of the plan builds the codec, with the
    exchange in `mokly publish`. Its tasks are open, so no build implements
    the codec yet.
- **Problem:** The read capability limits a pack read to its granted entries
  only while the API serves the pack. A signed storage URL gives every entry
  of the pack, with its store key.
- **Impact if no action:** After a move to signed storage URLs, which decision
  5 E keeps open, a holder of a leaked or shared credential can read entries
  whose keys it cannot compute. The decision that a cache read reveals
  nothing beyond the sources then fails. The fix also gets harder after the
  first release of the codec: D then needs a second entry format, and the
  entries of the earlier releases keep their store keys in plain text until
  they expire.
- **Root question:** Which entries of a pack can a caller with read access
  learn, and what keeps that limit on every path that serves pack bytes?
- **Options:** The letters are those of finding 101 of the review of
  2026-12-02. The branch applied its option A, the read capability that the
  Background describes, so the options here start at B.
  - **B.** Store the range grants of each lookup on the server, and give out
    opaque grant ids. The server can revoke a grant directly, with a new
    cleanup path. A grant still needs receiver code at each read. Effort:
    Medium.
  - **C.** Deliver a pack that holds only the documents of the lookup. A
    whole-object signed URL then reveals no other entry. It adds reads,
    writes, and temporary objects. Effort: Large.
  - **D.** Encrypt each remote entry with a key derived from its store key:
    HKDF-SHA-256 with a fixed label, and an authenticated cipher such as
    AES-256-GCM. Put a random nonce in the header, and use the header as
    associated data. Put a digest of the store key, under a second label, in
    the header in place of the key. Details:
    - A caller opens only the entries whose keys it can compute, whatever
      serves the pack, and a pack lists no keys.
    - The bearer check, the scope check, and the capability of A stay, so a
      key is never the only capability, as
      `docs/protocol/cloud/catalogue-hosting.md` requires for hashes.
    - The nonce must be random, because one key can hold different bytes when
      a render has unsupported inputs, such as the clock.
    - Cost: two new dependencies in the Mokly entry codec, a new entry
      format, and a careful review of the construction.
    - Effort: Medium.
  - **E.** State the read limit at the scope level: a caller that may read a
    scope may read every entry of each pack that it finds there. Remove the
    decision that a cache read reveals nothing that the sources do not give,
    from `docs/protocol/cloud/render-cache.md`, "Routes". While the plan
    exists, remove its design call with the same claim, and correct its note
    "Reads reveal nothing new". Cost: a leaked or shared credential plus one
    key that its holder can compute opens that pack, and its headers lead to
    more packs. Effort: Small.
- **Left out:**
  - A branch query parameter on the pack URL, because it names the scope but
    allows reads of ranges that the lookup never gave.
  - A fetch that names its keys, because it needs receiver code at each read,
    which a later move to signed storage URLs removes.
  - One entry for each pack, because it gives up the packs that decision 5 E
    chose to cut the write fee.
- **Wider fix:** D. An entry whose key the reader cannot compute stays closed
  on every path that serves the pack, a signed storage URL included. A is a
  direct fix, because its verifier must know the serving path.
- **Previous examples:**
  - Private catalogues are an earlier case of a read limit that lives only in
    server code. The catalogue server checks the private access capability
    at each read, and object keys are storage names, never product URLs
    (`docs/protocol/cloud/catalogue-hosting.md`, "Private Access" and
    "Storage Boundary"). A signed storage URL for a publication file would
    skip that check in the same way.
  - A model for a binding to the caller: build uploads already bind access to
    the attempt that owns them, also when another attempt belongs to the same
    project (`docs/protocol/cloud/publication-ingest-lifecycle.md`).
- **Related:**
  - `plans/follow-ups/render-cache-downloads-cost-egress.md`: work that waits
    for the answer. Its options B and C serve packs from signed storage URLs.
    Without D, those routes also need packs of the requested documents only,
    or a server that checks each range.
  - `plans/follow-ups/render-cache-default-branch-writes.md`: the same page.
    The capability binds the scope that the lookup resolved, so it follows
    the scope rule that item picks.
  - `plans/follow-ups/render-cache-ended-reference-scopes.md`: the same pack
    read route. Under its option A, the capability check must also refuse a
    scope whose reference has ended.
  - `plans/follow-ups/render-cache-answered-pack-window.md`: the same pack
    read route. The capability must live at least as long as the read window
    of its option C.
  - `plans/follow-ups/render-store-key-checkout-paths.md`: under its option B,
    an entry carries an exchange key, so D derives the entry key from that
    key.
  - `plans/follow-ups/render-cache-waits-and-build-deadline.md`: work that
    depends on this item. That item relies on the read capability here,
    which expires no earlier than 300 seconds after the lookup answer. Its
    options C and D keep each fetch inside that time, so option B here must
    keep that lifetime.
- **Recommendation:** D. It keeps the key limit on every path that serves pack
  bytes, also after a later move to signed storage URLs, and it can ship
  before any build implements the codec.
- **Action:** ask the user, because D adds two dependencies and a new entry
  format to the open exchange, and no recorded user decision covers that
  change.
