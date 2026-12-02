# Command leases hold neighbours and 256 handles

- **Severity:** High. **Likelihood:** Rare. **Effort:** Small. **Confidence:** Medium. **Harder later:** No.
- **Kind:** Needs decision.
- **Added:** 2026-12-02, from the branch `calummoore/remote-cache-feature-jkjb`,
  the second documentation check of stage 1 of the remote render cache,
  finding 1. Rewritten on the same day as the item of the lease class, from
  round 1 of the review of that branch: findings 1, 3, 51, and 53.
- **Location:**
  - `crates/mokly-compare/src/render_leases.rs:17`, `lock_path`, which picks
    the lease stripe of a segment, and line 23, `RenderLeases`, the held lease
    stripes of a command.
  - `crates/mokly-compare/src/bundle_cache_maintenance.rs:126`,
    `DiskCache::raw_retire_entry`, where eviction skips a held lease stripe,
    and line 143, `DiskCache::raw_evict`.
  - `crates/mokly-compare/src/cache_types.rs:28`, `Kind::namespace`, which
    puts the render kind in `renders/v2/`, at line 33.
  - `crates/mokly-compare/src/cache_lock.rs:12`, in `entry_lock_path`, which
    names the entry stripes.
  - `crates/mokly-compare/src/render_disk.rs:133`,
    `DiskCache::clean_legacy_renders`, which removes the entries of the old
    `renders/` directory.
  - `crates/mokly-platform/src/locks.rs:48`, `acquire`, which opens one handle
    for each lock.
  - `crates/mokly-compare/README.md:197-199`, the rule that an incompatible
    lock layout needs a new directory.
  - `docs/protocol/mokly-render-store.md`, section "Bound And Eviction",
    `docs/protocol/mokly-render-store-entries.md`, section "Faults", and
    `docs/protocol/mokly-base-cache.md`, sections "Cache Location And
    Ownership", lines 21 to 27, and "Bundle Entries".
- **Reason:** Each option changes the hold rule of user decision 2 E of
  2026-12-02, the open-file limit of the CLI, or the lock layout, and no option
  is clearly best.

- **Source:** Review.
- **Category:** Product bug.
- **Terms:**
  - **Render store:** the on-disk store of rendered documents, in the render
    kind of the Mokly cache directory of a repository.
  - **Segment:** one stored entry, a batch of rendered documents of at most
    about 1 MiB.
  - **Lease:** a shared lock on the lease stripe of a segment, which a `build`
    or `publish` holds until it ends, so that eviction keeps the segment.
  - **Lease stripe:** one of 256 lock files, `locks/lease-00.lock` to
    `locks/lease-ff.lock`, that the first byte of a segment key picks.
  - **Entry stripe:** one of a second set of 256 lock files,
    `locks/stripe-00.lock` to `locks/stripe-ff.lock`, that reads, writes, and
    eviction take, picked by the same byte.
- **Background:**
  - User decision 2 E of 2026-12-02: the render store keeps 2 GiB. `build`
    and `publish` hold each entry that they write or fetch until they end,
    above the bound when needed. Eviction then brings the store back to
    2 GiB. The reason of the option: each view renders once at every
    catalogue size.
  - `docs/protocol/mokly-render-store.md`, "Bound And Eviction", says that a
    `build` or `publish` holds each entry that it reads or adds. The hold
    ends with the command, or when a store fault turns off the store.
    Eviction never removes a held entry. Serve does not let its writes pass
    the bound, so a Serve write that finds no room is dropped.
  - Fix commit `e8981eaa9` of 2026-12-02 replaced one lock file for each held
    entry with the 256 lease stripes, because those files grew without a
    bound. The bundle cache uses a fixed set of entry locks for the same
    reason. Its page accepts that a held lock also blocks the other entries of
    its stripe.
  - Round 1 of the review of 2026-12-02 found three faults of that layout, and
    the branch fixed them:
    - Each held segment opened and kept its own handle to its lease stripe, on
      reads and writes, so the handles grew with the segments. `RenderLeases`
      now keeps one handle for each lease stripe, across reads and writes. It
      closes the handle when the last held segment of the stripe leaves.
    - A store that turned off after a fault kept its handles until the command
      ended. The command now releases every lease when the store turns off.
    - Releases 0.20.0 to 0.24.0 use `renders/` with their own entry stripes
      and a 128 MiB bound, and they ignore the lease stripes. Commit
      `104123bb7` (#394) added that store, and release 0.20.0 was the first
      to hold it. An older Serve could evict a held segment, remove it as
      foreign, or trim the directory to 128 MiB. The store of Serve, `build`,
      and `publish` now lives in `renders/v2/`, which older releases never
      list.
    - The first open removes the old entries of `renders/` under their old
      locks, in `DiskCache::clean_legacy_renders`. It skips an entry whose old
      lock another process holds, so a later open removes that entry.
      `docs/protocol/mokly-base-cache.md`, "Cache Location And Ownership",
      states this rule at lines 21 to 27.
  - Round 2 of the same review, finding 113, moved each file call of
    `RenderLeases` out of its table lock, so that a read of one stripe never
    waits for the lease file of another. Two operations that race on one new
    stripe can then hold two handles for a moment, and the extra handle closes
    at once.
  - `crates/mokly-compare/README.md` requires a new directory for each lock
    layout that an older release does not follow, as `renders/v2/` is for the
    command leases. Every release that shares a cache directory must use the
    same lock layout, including which locks protect an entry.
  - The documented launches start the native binary from Node: the npm `mokly`
    command (`packages/mokly/src/runtime.mjs:44`), the cloud sandbox
    (`crates/mkc-build-sandbox/src/publish.rs:13` and `:44`), and the publish
    action (`.github/actions/publish/action.yml:67`). Node raises the soft
    open-file limit of its child to the hard limit. On 2026-12-02, with a
    shell at 1,024, a Node child got 524,288. A launch of the native binary
    without the Node shim keeps the soft limit of its shell.
  - A pull request build of the large catalogue of the repository
    `Firna-AI/conductive` stores about 870 MB, about 800 segments. They use
    about 245 of the 256 lease stripes. A macOS shell often starts with a soft
    open-file limit of 256.
- **Problem:** Three parts of the lease design stay open. A lease also holds
  each unused segment of its lease stripe above the bound, and a command keeps
  up to 256 lease handles open. Each later change of the lock layout also needs
  a new directory.
- **Impact if no action:** While a command runs, the store can pass 2 GiB by
  segments that the command never used, and a Serve at the same time can drop
  writes. A launch without the Node shim, under a soft limit near 256, can fail
  a required open, and with it the command. That breaks the rule of
  `docs/protocol/mokly-render-store-entries.md`, section "Faults", that no
  store fault fails a command.
- **Root question:** How does a running `build` or `publish` hold exactly the
  entries that it uses, with few open handles, in a layout that a later
  release can change?
- **Options:**
  - **A.** State the stripe rule in "Bound And Eviction": a command holds the
    entries that it reads or adds, and each entry that shares a lease stripe
    with them. It matches the accepted rule of the bundle cache, and the
    overage ends with the command. It changes the words of the hold of
    decision 2 E. Effort: Small.
  - **B.** Record the held segments of each command in a file under the
    render namespace, guarded by one liveness lock for each command. Eviction
    in every process reads the live records under the entry stripe that both
    sides already take, and skips the recorded segments. It also removes the
    records of ended commands. A command then keeps one handle for any number
    of segments, and a hold protects only its own segments. Cost: a new rule
    across processes, a race between a record update and an eviction to
    close, interruption tests, and a protocol update. It is a new lock layout,
    so it needs a new directory beside `renders/v2/`. Effort: Large.
  - **C.** At startup, raise the soft open-file limit of the native CLI to its
    hard limit, in `mokly-platform`, which already makes the `unsafe` libc
    calls (`flush.rs`, `unix.rs`). A launch without the Node shim then gets
    the limit of the Node launches, and every required open gains room. It
    does not bound the handles, and it does not help on a host with a low hard
    limit. Effort: Small.
  - **D.** Each `build` or `publish` holds one shared lock on a fixed file for
    its whole run. Eviction in any process runs only when it can take that
    lock exclusively. The leases of segments go, and a command uses one
    handle. Cost: while any command runs, no process evicts. The store then
    passes its bound by every entry written in that time, and Serve drops
    writes when the store is full. It changes the bound rule of decision 2 E
    and the lock layout. Effort: Medium.
  - **E.** Use one lease file for each namespace. Each segment gets a shared
    lock on a byte range of that file, at an offset from its key. Eviction
    takes that range exclusively, without a wait. A command uses one handle,
    and a hold protects only its own segment. Linux open file description
    locks and Windows `LockFileEx` ranges fit. macOS has only locks for each
    process, so the command must also check its own leases in memory and keep
    exactly one handle to the file. It changes the lock layout. Effort: Large.
  - **F.** Pin each held segment with hard links in a directory that belongs
    to the command, guarded by one liveness lock. Reads of a held segment go
    through its pin, and eviction stops testing leases. A command uses one
    handle and holds exactly its own segments. An eviction or a removal by any
    process, of any release, removes only the shared copy. Cost:
    - A new read path, and a miss when the filesystem refuses a hard link.
    - Cleanup of the pins of a crashed command.
    - A check on each platform of hard links, and of a removal while a pinned
      file is open.
    - Pinned bytes that the byte count of the store does not hold. That
      changes the bound rule of decision 2 E.
    - A new directory beside `renders/v2/`. A release with F evicts without a
      test of the lease stripes. In a shared `renders/v2/`, it would evict the
      segments that a current release holds by its leases. The README rule
      requires a new directory for such a change.
    - Effort: Large.
  - **G.** Give each Mokly release its own render-store directory, named by
    its version and its entry format. A process holds a shared liveness lock
    in its directory while it uses the store. A store open deletes each other
    release's directory whose liveness lock it can take exclusively, as
    `DiskCache::clean_legacy_renders` does for `renders/`. A later change of
    the lock layout, the bound, or the eviction rule then needs no new
    directory. Cost: a new rule across releases, a collector that checks the
    lock file again after each lock, and two stores on disk while two releases
    run. That changes the bound rule. It leaves the neighbour holds and the
    handle count. Effort: Large.
  - **H.** A and C together. The page states the neighbour holds, and a
    launch without the Node shim gets the open-file limit of the Node
    launches. Cost: the costs of A and C. Each later change of the lock
    layout still needs a new directory. Effort: Small.
- **Left out:**
  - One lock file for each held entry, removed when the entry goes. A deleted
    lock file can split one lock between two files, as the bundle cache
    decision says. A safe deletion of lock files, as
    `plans/follow-ups/base-cache-lock-file-growth.md` proposes, would remove
    that reason.
  - A cap on the number of held leases, because it drops holds and breaks
    decision 2 E.
  - A shared handle for each lock path in `mokly-platform`. The lease stripes
    are the only lock files that a process opens many times at once, and the
    shared stripe handle of `RenderLeases` gives the same count.
  - A rule that every launch goes through the Node shim, because every
    documented launch already does, and C gives a launch without the shim the
    same limit.
  - A hold for the whole command on the entry stripe of each held segment, in
    the `renders/` directory that older releases share. A write takes its
    entry stripe exclusively, so the command could not add its own entries.
- **Wider fix:** F. It holds exactly the segments of the command with one
  handle, and no remover of any release can take them. F needs one new
  directory, as B, D, and E do. After F, a later change of the lock layout
  needs no new directory to keep the held segments. After B, D, or E, each
  later change of the layout needs a new directory again. G covers only the
  removers of other releases.
- **Previous examples:**
  - The fixed set of entry locks of the bundle cache, from commit
    `e60c16532`, in `docs/protocol/mokly-base-cache.md`, "Bundle Entries".
  - Fix commit `e8981eaa9` of 2026-12-02 bounded the lease lock files of the
    render store with the 256 lease stripes. Round 1 of the review then found
    the handle growth and the removals by older releases.
- **Related:**
  - `plans/follow-ups/base-cache-lock-file-growth.md`: its safe deletion of
    lock files for every kind would allow one lock file for each held entry.
  - `plans/follow-ups/serve-store-index-limit.md`: it changes the same
    "Bound And Eviction" section.
  - `plans/follow-ups/render-eviction-unmeasured-entries.md`: the same code.
    B, D, E, and F change how eviction tests a hold, in the loop of
    `DiskCache::raw_evict` whose byte total that item fixes. Its tests use
    `RenderDisk::with_command_leases`, so they hold under each option here.
  - `plans/follow-ups/head-capture-overflow-renders-twice.md`: the same
    effect. A process that removes a held entry makes the command render its
    views again.
  - `plans/follow-ups/render-cache-waits-and-build-deadline.md`: its option
    C needs a lease table that runs no file call under its lock, the round 2
    change that **Background** here describes. Options B, D, E, F, and G
    here replace or change that lease design, so each must keep that
    property.
  - `plans/follow-ups/benchmark-cache-state-owner.md`: the same store
    folder. The cold reset of the benchmark empties the `renders` folder of
    its cache home, lease files included, and its run labels hold only while
    the store lives under `renders/`, the folder that `Kind::namespace`
    sets. Options B, D, E, and F here need a new store folder, and G gives
    each release its own folder.
- **Recommendation:** H. Its parts A and C are Small and keep the lock
  layout, so they need no new directory. A states the neighbour holds as the
  bundle cache rule does, and C gives a launch without the Node shim the limit
  of the Node launches. H leaves the third part open: each later change of the lock
  layout still needs a new directory. That cost comes only with such a change:
  a store that starts empty, and a removal of the old entries at the first
  open, as `DiskCache::clean_legacy_renders` does for `renders/`. F best
  protects the codebase. It removes the neighbour holds and the handle count,
  and after its own new directory, a later change of the layout needs no new
  directory to keep the held segments. Its cost is Large, and it changes the
  bound rule.
- **Action:** ask the user, because A, D, F, and G change the hold or the
  bound rule of decision 2 E of 2026-12-02, and no option is clearly best.
