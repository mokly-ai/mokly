# Lease stripes hold entries that a command never used

- **Severity:** Low. **Effort:** Small. **Confidence:** High. **Harder later:** No.
- **Kind:** Needs decision.
- **Added:** 2026-12-02, from the branch `calummoore/remote-cache-feature-jkjb`,
  the second documentation check of stage 1 of the remote render cache,
  finding 1.
- **Location:** `crates/mokly-compare/src/render_leases.rs:16-21`, the stripe
  path of a lease; `crates/mokly-compare/src/bundle_cache_maintenance.rs:126-141`,
  where eviction skips a held stripe; `docs/protocol/mokly-render-store.md`,
  section "Bound And Eviction".
- **Reason:** Each fix changes either a requirement of the render store page
  or the lock design of the stage 1 fix round.

- **Source:** Implementation.
- **Category:** Docs or spec.
- **Terms:**
  - **Render store:** the on-disk cache of complete rendered documents, in the
    render kind of the Mokly cache directory.
  - **Lease:** a lock that a `build` or `publish` holds on a stored entry until
    the command ends, so that eviction never removes the entry.
  - **Stripe:** one of 256 lock files, `lease-00.lock` to `lease-ff.lock`. The
    first byte of an entry's key picks its stripe.
- **Background:**
  - Stage 1 of `plans/remote-render-cache.md` lets `build` and `publish` hold
    the store entries that they read or add, above the 2 GiB bound when
    needed, and evict back to the bound when they end.
  - A fix round replaced one lock file for each held entry with 256 stripes,
    because the files grew without a bound. The bundle cache already uses a
    fixed set of entry locks for the same reason, and its page accepts that a
    held lock also blocks the other entries of its stripe.
  - Eviction, in every process, skips each entry whose stripe a lease holds.
    Serve does not let its writes pass the bound, so a write that finds no
    room is dropped (`crates/mokly-compare/src/bundle_cache_write.rs:49`,
    `crates/mokly-compare/src/bundle_cache_maintenance.rs:246-254`).
- **Problem:** The page says that a command holds each entry that it adds. In
  the code, a command also holds the entries that it reads
  (`crates/mokly-compare/src/render_disk.rs:34`) as well as those that it
  writes (`crates/mokly-compare/src/bundle_cache_write.rs:60-61` and
  `:83-84`), and every other entry that shares a stripe with one of them.
- **Impact if no action:** While a command runs, the store can pass 2 GiB by
  entries that the command never used, and a Serve at the same time can drop
  writes for lack of room. The final trim of the command restores the bound.
- **Root question:** Which entries may a running command keep above the bound?
- **Options:**
  - **A.** State it in the page: a command holds the entries that it reads or
    adds, and each entry that shares a stripe with them. Effort: Small.
  - **B.** Hold only the used entries: keep a record of held entries that all
    processes read, and let a held stripe protect only those. Effort: Medium.
- **Left out:** One lock file for each held entry, removed when the entry
  goes, because a deleted lock file can split one lock between two files, as
  the bundle cache decision says. A safe deletion of lock files, as
  `plans/follow-ups/base-cache-lock-file-growth.md` proposes, would remove
  that reason.
- **Wider fix:** None. The bundle cache already settles the class: striped
  locks block their neighbours.
- **Previous examples:** The bundle cache's fixed set of entry locks, in
  `docs/protocol/mokly-base-cache.md`, section "Bundle Entries".
- **Recommendation:** A. It matches the bundle cache's accepted rule, and the
  overage ends with the command.
- **Related:**
  - `plans/follow-ups/base-cache-lock-file-growth.md`: its safe deletion of
    lock files for every kind would allow one lock file for each held entry.
  - `plans/follow-ups/serve-store-index-limit.md`: it changes the same
    "Bound And Eviction" section.
- **Action:** ask the user, because A changes a requirement that Cal chose on
  2026-12-02: `build` and `publish` hold each entry that they write or fetch
  until they end, above the 2 GiB bound when needed. B changes the lock
  design.
