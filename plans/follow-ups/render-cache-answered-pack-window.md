# Receivers can remove answered packs before the fetch

- **Severity:** Medium. **Effort:** Small. **Confidence:** High. **Harder later:** Yes.
- **Kind:** Needs decision.
- **Added:** 2026-12-02, from round 1 of the review of the branch
  `calummoore/remote-cache-feature-jkjb`, stage 2 of the remote render cache,
  finding 104: option C of its check, which waits for the user. The branch
  applied option A, with the upload part of option D, in commit `a9d4a58b2`.
- **Location:**
  - `docs/protocol/mokly-render-cache-exchange.md`, sections "Fetch",
    "Upload", "Limits", and "Receivers".
  - `docs/protocol/mokly-render-cache-exchange-messages.md`, sections "Fetch",
    "Commit", and "Statuses".
  - [`docs/protocol/cloud/render-cache.md`, "Routes"](../../docs/protocol/cloud/render-cache.md#routes):
    the read capability of each pack URL, the order of its checks, and the
    `upload-forbidden` and `not-found` answers of a pack read.
  - `docs/protocol/cloud/render-cache-storage.md`, section "Bound And
    Retention", and `docs/protocol/cloud/retention.md`, section "Render Cache
    Collection".
  - `docs/protocol/fixtures/render-cache-exchange-v1.json`, the case
    `fetch-of-a-removed-pack-is-a-miss`, and the other fetch cases.
- **Reason:** Option C adds a requirement for every receiver of the open
  exchange, and no recorded user decision covers it.

- **Source:** Review.
- **Category:** Docs or spec.
- **Terms:**
  - **Receiver:** a server that implements the open render cache exchange.
    Mokly Cloud is one receiver.
  - **Pack:** one stored object of at most 16 MiB that holds many cache
    entries. A fetch reads a byte range of it.
  - **Lookup answer:** the answer of a receiver to the store keys of one side.
    It gives a fetch URL for each pack and a byte range for each key.
  - **Fetch fault:** a failed lookup or fetch. It turns the exchange off for
    the rest of the command and prints the fetch warning once.
  - **Read capability:** an expiring token in each pack URL of a Mokly Cloud
    lookup answer. It lets the bearer read only the granted entries of that
    pack.
- **Background:**
  - The CLI fetches the packs of a lookup answer before the first render of a
    side. The lookup and the fetches of one side stop after 300 seconds in
    total, retries included.
  - Mokly Cloud evicts least-recently-used packs when an upload request needs
    room under the bound of a project, 20 GB or 20,000,000,000 bytes, as user
    decision 3 B of 2026-12-02 states. The daily maintenance deletes
    packs that are 14 days old and the scopes of ended references. A read of
    a range updates the used time of a pack, but a lookup does not. So at the
    bound, a pack can go between a lookup and its fetch.
  - The collector deletes the object of an evicted pack only after a 24-hour
    grace. So Mokly Cloud still holds the bytes when its pack read answers
    `not-found`.
  - The review of 2026-12-02 found that a 404 fetch was a fetch fault, while
    the plan called it a normal miss. The branch applied option A: a fetch
    that answers 404 is a miss for each key in its range. Those views render
    with no warning, and the exchange stays on for the other packs, the other
    side, and the upload. The branch also applied the upload part of option
    D: the upload counts such a key as a key that no lookup found.
  - The fixture case `fetch-of-a-removed-pack-is-a-miss` covers the miss, but
    no code reads the fixture yet. A CLI test of the case is an open task of
    Milestone 5 of `plans/remote-render-cache.md`, which adds the exchange to
    `mokly publish`. Milestone 6 of the same plan builds the Mokly Cloud
    receiver. The tasks of both milestones are open, so neither side has code
    or tests yet.
  - A pack read checks the signature, the expiry, and the bearer of its read
    capability first. A failed check answers `upload-forbidden`, never
    `not-found`, also for a pack that does not exist. When these checks pass,
    a removed pack answers `not-found` for any range, and an ungranted range
    of a stored pack answers `upload-forbidden`. So a 404 means a removed
    pack.
  - The exchange already holds a similar rule for uploads: a receiver keeps an
    upload open for at least the 300 seconds that the CLI allows.
  - User decision 5 E of 2026-12-02 chose where packs live. The Mokly Cloud
    API stores them in Google Cloud Storage and serves them itself. It uses a
    delivery form that any store can serve: packs of entries, fetch URLs with
    byte ranges, and an upload that ends with a commit. So a later move to
    signed storage URLs needs no new CLI release. The storage provider then
    gives its own status for a missing object, which can be another status
    than 404.
- **Problem:** A receiver may remove a pack between its lookup answer and the
  fetch, and on Mokly Cloud this is routine at the bound. Each such fetch now
  costs the renders of its keys. A store that answers another status than 404
  still turns the exchange off.
- **Impact if no action:** Builds of a project at its bound render documents
  that the cache had answered. A 404 is now silent at every receiver, so the
  fetch warning cannot show a receiver that loses packs. The fix also gets
  harder later: each receiver that someone builds before the rule, such as
  the Mokly Cloud receiver of Milestone 6, must then change its eviction and
  its expiry.
- **Root question:** How do eviction and expiry at the receiver stay invisible
  to `mokly publish`, in reuse and in output?
- **Options:** The letters are those of finding 104 of the review of
  2026-12-02. The branch applied its option A and the upload part of its
  option D, as the Background says, so the options here start at B.
  - **B.** Give an expired or evicted pack its own outcome on the wire. It keeps
    fault reports for other missing URLs, and it needs a new protocol rule. A
    store that serves signed URLs cannot give that outcome. Effort: Medium.
  - **C.** Add a receiver rule to the exchange: a receiver serves each pack of
    a lookup answer for at least 300 seconds after the answer. The rule holds
    while the bearer may still use the cache. It copies the upload rule of
    300 seconds.
    Mokly Cloud meets it with no new storage:
    - Eviction and scope deletion stop lookups at once, and a pack read still
      serves the pack for 300 seconds.
    - A lookup stops answering a pack 300 seconds before its 14-day limit.
    - Cost: every receiver must obey the rule. A receiver that breaks it gives
      misses.
    - Effort: Small.
  - **D.** C, and a 404 for an answered pack also prints the remote entry
    warning once, because under C a 404 shows a receiver fault. The remote
    entry warning is the line that the CLI prints at most once when a fetched
    entry fails a check. The miss for the keys of one pack, and the upload
    rule that the branch applied, stay. Cost: one more case in the fault
    table and the fixture, and in the planned CLI and receiver tests of
    Milestones 5 and 6. Effort: Medium.
  - **E.** The read window of C as a Mokly Cloud rule only, with A in the CLI.
    Mokly Cloud then loses no answered pack, and other receivers get no new
    rule. A 404 stays silent at every receiver, so a receiver that loses every
    pack gives no warning. Effort: Small.
- **Left out:**
  - An expiry field for each pack in the lookup answer, because every fetch
    comes within 300 seconds of its lookup, so a fixed window gives the same
    facts.
  - A second lookup after a 404, because another read scope holds such a key
    only when two scopes uploaded it.
  - An exception for Mokly Cloud in the CLI, because a receiver needs only the
    published package and the protocol pages.
- **Wider fix:** C. It keeps an answered pack readable whatever status a store
  gives for a missing object. A and E must know that this status is 404.
- **Previous examples:**
  - Publication uploads had a gap of the same class: the collector could
    delete a stored object that an upload still needs. Mokly Cloud reserves a
    reference before any external put, so a collector cannot select an object
    that an upload is about to use (`docs/protocol/cloud/retention.md`,
    "Reference Accounting").
  - A model for C: the exchange already requires a receiver to keep an upload
    open for the 300 seconds of the CLI
    (`docs/protocol/mokly-render-cache-exchange-messages.md`, "Commit").
- **Related:**
  - `plans/follow-ups/render-cache-ended-reference-scopes.md`: the same cause.
    A scope can go between a lookup and its fetch. Under C, the end of a
    reference stops lookups at once and keeps the answered packs readable for
    300 seconds.
  - `plans/follow-ups/render-cache-entry-encryption.md`: the same pack read
    route. The read capability must live at least as long as the window of C.
  - `plans/follow-ups/render-cache-downloads-cost-egress.md`: its options B
    and C serve packs from signed storage URLs, where the store gives its own
    status for a missing object. C here keeps that status from mattering.
  - `plans/follow-ups/render-cache-default-branch-writes.md`: the same page.
    Options B and D here change the fetch rows of the "Statuses" section of
    `docs/protocol/mokly-render-cache-exchange-messages.md`. Each option of
    that item needs a new lookup answer that gives no write, on the same
    page. Both change the wire form before the first release of the exchange.
  - `plans/follow-ups/render-cache-waits-and-build-deadline.md`: the same
    300-second limit. Its option C fetches in the background and must keep
    each fetch inside the 300 seconds of its side, so that the window of C
    here stays valid. Its option D lowers the read limit, which keeps the
    window valid too.
- **Recommendation:** C. It keeps every answered pack usable at Mokly Cloud
  with no new storage, and it still holds after a move to signed storage URLs.
- **Action:** ask the user, because C adds a requirement for every receiver of
  the open exchange.
