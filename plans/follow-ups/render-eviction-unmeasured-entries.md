# A damaged entry breaks the eviction byte total

- **Severity:** Medium. **Likelihood:** Rare. **Effort:** Medium. **Confidence:** High. **Harder later:** No.
- **Kind:** Fix after merge.
- **Added:** 2026-12-02, from round 1 of the review of the branch
  `calummoore/remote-cache-feature-jkjb`, stage 1 of the remote render cache,
  finding 5.
- **Location:**
  - `crates/mokly-compare/src/bundle_cache_maintenance.rs`:
    - `DiskCache::raw_records`, at line 64, which gives the render kind the
      measure limit `u64::MAX` at lines 70 and 71.
    - `DiskCache::raw_evict`, at line 143, which sums and subtracts the
      charges, and `DiskCache::raw_retire_entry`, at line 126.
    - `DiskCache::raw_reserve`, at line 215. Its skip of a write while one
      entry's charge is above the bound leaves out the render kind, at line 233.
    - `DiskCache::trim_render_entries`, at line 195, the eviction of each
      store open.
  - `crates/mokly-compare/src/bundle_inventory.rs:12`, `records`, which
    charges an entry that it cannot measure the limit plus one, at lines 45,
    70, and 75. `measure`, at line 92, gives no size for such an entry, at
    lines 101, 119, and 135.
  - `docs/protocol/mokly-render-store.md`, section "Bound And Eviction".
- **Reason:** Both effects need a damaged entry in the store, which normal use
  does not meet, and option B changes the inventory types that the bundle kind
  shares.

- **Source:** Review.
- **Category:** Product bug.
- **Terms:**
  - **Entry:** one stored segment, a batch of rendered documents, with a
    receipt file that records its size and its last use.
  - **Charge:** the size in bytes that the inventory gives an entry, which
    eviction adds to a sum that it compares with the bound.
  - **Lease:** a shared lock on a lease stripe that a `build` or `publish`
    holds until it ends or a fault turns off its store.
  - **Entry stripe:** one of 256 lock files, `stripe-00.lock` to
    `stripe-ff.lock`, chosen by the first byte of an entry key, that reads,
    writes, and eviction take.
  - **Lease stripe:** one of a second set of 256 lock files, `lease-00.lock`
    to `lease-ff.lock`, chosen by the same byte, that leases take.
- **Background:**
  - The render store is the on-disk store of rendered documents in the Mokly
    cache directory of a repository. It has a bound of 2 GiB. Under user
    decision 2 E of 2026-12-02, a `build` or `publish` holds each entry that
    it reads or adds until it ends, above the bound when needed. When the
    command ends, or at the next open after an interruption, eviction brings
    the store back within the bound.
  - `crates/mokly-compare/src/cache_lock.rs:12`, in `entry_lock_path`, names
    the entry stripes. `crates/mokly-compare/src/render_leases.rs:17`,
    `lock_path`, names the lease stripes.
  - Eviction lists the entries with an inventory. `DiskCache::raw_records`
    gives the render kind the measure limit `u64::MAX`, so that a store above
    its bound can list every entry. The same limit also sets the record-count
    cap of `bundle_inventory::records`. Other kinds get their capacity.
  - The inventory charges an entry that it cannot measure, such as a
    malformed directory or an unreadable entry, `limit.saturating_add(1)`.
    With `u64::MAX`, that charge is `u64::MAX`.
  - `DiskCache::raw_evict` sums the charges with `saturating_add`, so the sum
    stops at `u64::MAX`. It sorts the entries by their last use, and an entry
    without a valid receipt comes first. It retires entries until the sum fits
    the bound, and subtracts each retired charge with `saturating_sub`.
  - Eviction cannot retire an entry when a read holds its entry stripe, or
    when a lease holds its lease stripe. A lease of the same command also
    blocks it, because the retire takes the stripe through its own handle.
  - The bundle kind keeps compiled JavaScript bundles in the same cache
    directory, with the same eviction code. It skips a write while the charge
    of one entry is above its capacity (`DiskCache::raw_reserve`, line 233).
    The render kind does not.
  - That skip compares the charge of one entry with the bound, not the sum,
    so a held overage never triggers it. With the measure limit `u64::MAX`,
    only an unmeasurable entry, whose charge is `u64::MAX`, would trigger it
    for the render kind.
  - At `main` commit `0af02ed9a`, before stage 1, every kind skipped such
    writes, and `RenderDisk::prepare` did not evict. Now `prepare` evicts
    through `DiskCache::trim_render_entries` at each store open.
- **Problem:** One unmeasurable entry breaks the byte sum of eviction in two
  ways. When eviction retires it, the sum falls from `u64::MAX` to 0, so the
  bytes of every healthy entry leave the sum. When a read or a lease holds it,
  the sum never falls, and eviction removes every healthy entry that it can
  lock.
- **Impact if no action:** After an interrupted command leaves a healthy
  overage and one damaged entry, the next open can leave the store above its
  bound with every lock free. When the damaged entry is held, one eviction
  pass can remove every unheld healthy entry, so later commands render those
  views again.
- **Root question:** How does eviction count an entry whose size it cannot
  measure, so that this entry neither hides the bytes of healthy entries nor
  forces their eviction?
- **Options:**
  - **A.** Use a wider number, such as `u128`, for the eviction sum and the
    hold accounting. It keeps the healthy bytes. A held damaged entry still
    keeps the sum above the bound, so eviction still removes every unheld
    healthy entry. Effort: Small.
  - **B.** Give an unmeasurable entry an explicit unknown size in the
    inventory types, and handle it before eviction sums the healthy bytes.
    Eviction tries once, without a wait, to retire such an entry. An entry
    that eviction cannot retire stays out of the byte sum. It changes the
    inventory types of `bundle_inventory.rs`, which the bundle kind shares.
    Effort: Medium.
  - **C.** Take the byte inventory again after eviction retires an entry of
    unknown size. Several damaged entries then cost several inventories, and
    a held damaged entry still forces the eviction of healthy entries.
    Effort: Medium.
  - **D.** In `DiskCache::raw_evict`, keep every entry whose charge is above
    the bound out of the byte sum, after one try, without a wait, to retire
    it. Only an unmeasurable entry gets that charge, and the bundle kind
    already treats such an entry as unusable. Keep the inventory types. Cost:
    the store can pass its bound by the real size of a damaged entry that
    stays, until a read or a later eviction removes it. The fix depends on the
    charge rule of the inventory. Effort: Small.
  - Each option adds two tests on the real disk store, through
    `RenderDisk::with_command_leases`, so that they hold under each lease
    layout:
    - A malformed entry beside a healthy overage. The eviction of the next
      store open reaches the bound.
    - A malformed entry on a lease stripe that a command holds. No healthy
      entry leaves, and the write continues.
- **Left out:**
  - A sum that stops earlier, because it still drops the bytes of other
    entries.
  - Skipping eviction and writes while an unmeasurable entry stays, as `main`
    did at commit `0af02ed9a`, before stage 1. It breaks the rule that a
    `build` or `publish` still adds its entry when held entries leave no room.
  - A charge of the largest segment size for an unmeasurable entry. That
    guess ties eviction to the segment bound of the writer, and it can be
    wrong in both directions.
  - A bounded measure limit for the render kind. It changes the charge from
    `u64::MAX` to the capacity plus one, which covers no more than A, and it
    brings back the record-count cap.
- **Wider fix:** B. An explicit unknown size keeps an unmeasurable entry out
  of the eviction sum, whatever stand-in charge the inventory gives it. A and
  D are direct fixes.
- **Previous examples:** Commit `104123bb7` (#394, 2026-11-20) measured the
  render inventory with the capacity as its limit. Commit `2252c571e` of
  stage 1 widened that limit to `u64::MAX`.
- **Related:**
  - `plans/follow-ups/render-lease-stripes-hold-neighbours.md`: the same code.
    Its options B, D, E, and F change how eviction tests a hold. Whichever
    lands, an entry that eviction cannot retire stays out of the byte sum.
  - `plans/follow-ups/serve-store-index-limit.md`: the same section, "Bound And
    Eviction" of `docs/protocol/mokly-render-store.md`. The fix here states
    there how eviction counts an entry that it cannot measure. The options of
    that item change how many stored documents a command indexes, and its
    option C must keep the hold rule of that section.
- **Recommendation:** B. It fixes both effects for every value that the
  inventory gives. D is the direct fix, Small and in one function.
- **Action:** fix after merge, apply B, because normal use meets no damaged
  entry, and B changes inventory types that the bundle kind shares.
