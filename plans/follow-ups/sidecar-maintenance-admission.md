# Count maintenance in Serve sidecar admission

- **Severity:** Medium. **Effort:** Medium. **Confidence:** Medium. **Harder later:** No.
- **Kind:** Outside the scope.
- **Added:** 2026-11-18, from the memory-guard options check on branch
  `calummoore/mokly-sidecar-memory-guard-cf9n`. Updated on 2026-11-19 with two
  cases that the options check of an unmerged head preload attempt found, and
  with the return warm-up as a third owner.
- **Location:** `crates/mokly-sidecar/src/pool_return.rs:75`,
  `crates/mokly-sidecar/src/pool_releases.rs:109`,
  `crates/mokly-sidecar/src/pool_warmup.rs:92` (`Pool::claim_warmup`), and
  `crates/mokly-cli/src/serve_pool.rs`.
- **Reason:** The maintenance paths already take slots outside Serve admission
  on main, independently of memory admission.

- **Source:** Review.
- **Category:** Performance.
- **Terms:**
  - **Serve gate:** The CLI scheduler that bounds sidecar calls and gives HTTP
    work priority over queued background calls.
  - **Head return:** Background work that replaces an idle base worker with a
    worker for the current catalogue.
  - **Newest head generation:** The generation of the last successful
    `bundle` in the head root, under
    `docs/protocol/mokly-sidecar-root-scheduling.md`.
  - **Render store:** The disk store of the documents that `mokly serve`
    renders, which a later Serve process reuses, under
    `docs/protocol/mokly-render-store.md`.
- **Background:** Serve uses one sidecar pool for the current catalogue and
  its comparison base. The gate counts calls that it admitted. Head return
  and idle release cleanup can take an available pool slot without entering
  that gate. `docs/protocol/mokly-sidecar-root-scheduling.md` owns head
  return. `docs/protocol/mokly-on-demand.md` owns foreground priority.
  - On 2026-11-19 the options check of an unmerged head preload attempt, on
    the branch `calummoore/mokly-generation-prefetch`, found two more cases of
    this class on `main`. Nobody reproduced either case.
  - `claim_return` in `crates/mokly-sidecar/src/pool_return.rs` gives up only
    when a base request already waits in the pool's `waiting` queue. It cannot
    see a base call that the gate admitted but that has not reached that
    queue. So a return pass can start, and it can end the base process that
    such a call needs, while the call is on its way. Since #461 on
    2026-11-21, an eager base call reserves its slot at admission, at
    `crates/mokly-sidecar/src/pool_eager.rs:46` (`Pool::eager_claim`). The
    return pass cannot take that slot. So this race holds only for the other
    base calls.
  - `clean_idle` in `crates/mokly-sidecar/src/pool_releases.rs` takes every
    idle slot with stale generation or PostCSS state out of `available` at
    once. A head request that arrives in that time finds no idle slot, so it
    can start or replace a process instead of using an idle one.
  - The return warm-up adds a third owner. `Pool::claim_warmup` in
    `crates/mokly-sidecar/src/pool_warmup.rs` takes an idle head process that
    the return pass started out of `available`. On 2026-11-20, #394 widened
    the warm-up to each existing head process with no successful render of
    the newest head generation. So `Pool::claim_warmup` also takes such a
    process, for example after a warm restart that the render store serves.
    The warm-up then sends one call at a time, only while no request waits
    and the pool holds no claim.
    A call that the gate admits during a warm-up call can wait in the pool
    queue for that call. When no other idle process of its root exists, it
    can also start or replace a process. A hung warm-up call holds the
    process until its deadline: 30 s, or 120 s for `describe`.
- **Problem:** A call that passes the gate can still wait in the pool queue
  for maintenance. `claim_return` removes a slot from `available` and marks
  head return active. `clean_idle` also removes slots while it releases old
  generation or PostCSS state. A warm-up removes a slot for each call that it
  sends. None of these operations appears in the gate's active call count.
  Code tracing found this gap; no event-order reproduction has yet established
  its user-visible impact.
- **Impact if no action:** The gate's admitted count can exceed the slots
  available for calls. A queued background call can remain counted as active
  while later HTTP work waits at the gate.
- **Root question:** How should Serve count internal maintenance so that
  queued background calls do not delay HTTP work?
- **Options:**
  - **A.** Keep the current bounded maintenance behavior. First reproduce the
    interleaving and determine whether existing maintenance handover already
    preserves the foreground requirement. Effort: Small.
  - **B.** Give calls and maintenance one shared admission owner. Maintenance
    holds capacity while it owns a slot and yields before new queued HTTP
    work, without interrupting an active cleanup operation. This removes the
    separate uncounted path. Effort: Medium.
  - **C.** Move all request and maintenance priority into the pool queue.
    This also replaces Serve's external admission ownership and requires
    propagation of request priority through every affected caller.
    Effort: Large.
  - **D.** One rule for each owner that holds an idle process without a
    request: the return pass, the idle cleanup, and the warm-up. Each owner
    counts an admitted call that has not reached the pool queue as waiting.
    It gives the process back between its steps. The first request that would
    take that process waits for it instead of starting or replacing a process.
    Effort: Medium.
- **Left out:** Retrying a call does not account for a maintenance owner.
  Reserving an idle worker permanently would reduce useful concurrency.
- **Wider fix:** B. One owner accounts for both kinds of slot use.
- **Previous examples:**
  - The idle cleanup, `clean_idle` in `pool_releases.rs`, dates from #199 of
    2026-10-25.
  - #313 added the return pass, `claim_return` in `pool_return.rs`, on
    2026-11-18. Both paths came before default memory admission, which #330
    added later that day.
  - #351 added the warm-up, `Pool::claim_warmup` in `pool_warmup.rs`, on
    2026-11-20. It is the third owner.
  - #461 of 2026-11-21 avoids this class for eager base calls.
    `Pool::eager_claim` reserves the slot of an eager call at admission.
  - Existing worker replacement and release tests cover the lifecycle of the
    return pass and the idle cleanup. They do not cover this gate-to-pool
    interleaving.
- **Related:**
  - [render-store-idle-work-owners.md](./render-store-idle-work-owners.md):
    same code, because it counts the same `clean_idle` path for writer
    activity, not for gate admission.
  - [serve-head-generation-preload.md](./serve-head-generation-preload.md):
    the same code, the return pass and `clean_idle` in `crates/mokly-sidecar`.
    The options check of its head preload found two cases of this item on
    `main`.
  - [store-served-startup-head-slots.md](./store-served-startup-head-slots.md):
    same code, because its option A fills head slots through the return pass
    that this item counts.
  - [release-cleanup-replace-helper.md](./release-cleanup-replace-helper.md):
    same code, because it changes how `clean_idle` replaces a process.
  - [rust-test-only-items.md](./rust-test-only-items.md): a weak link, the same file at other lines. Its option A moves the test-only items out of a file that this item names, so the branch that lands second updates its line numbers. Neither item waits for the other.
- **Recommendation:** B, after an event-order reproduction confirms the
  effect. It preserves foreground priority without a second resource count.
- **Action:** fix after merge, apply B, because the paths are unchanged on
  main and one separate fix can reach every open branch.
