# Bundle replies drop records of a kept generation

- **Severity:** Low. **Effort:** Medium. **Confidence:** High. **Harder later:** No.
- **Kind:** Outside the scope.
- **Added:** 2026-11-30, from the branch
  `calummoore/storybook-track-g-storybook-links-gkdf`, review round 4,
  finding 103. The finding check of that finding found this problem outside
  the scope, because the code is older than the reviewed diff.
- **Location:**
  - `crates/mokly-sidecar/src/pool_requests.rs:102` to line 104, in
    `Pool::execute`, the arm for a `bundle` reply. It removes the maps, the
    description, and the bindings records of the replying process for the
    returned generation. Line 103 also sets `already_described`, and line
    101 records the new epoch for the replying process.
  - `crates/mokly-sidecar/src/pool_requests.rs:106` to line 109, the arm for
    a `cssModules` call. It replaces the maps that the pool keeps, and it
    sets the maps record of only the process that ran the call.
  - `crates/mokly-sidecar/src/pool_state.rs:21` to line 24, the records of
    one process in `Slot`.
  - `crates/mokly-sidecar/src/pool_preparation.rs:28` to line 55,
    `Prerequisites`, which says which records each call needs.
  - `crates/mokly-sidecar/src/pool_preparation.rs:173` to line 220,
    `Pool::restore`, which sends `cssModules`, `describe`, and `bindings`,
    and line 261 to line 290, `Preparation::snapshot`.
  - `packages/mokly/src/sidecar/compiled.ts:206` to line 211, in `reuse`,
    where the worker returns its held generation, or restores a new object
    for the requested ID.
  - `packages/mokly/src/sidecar/session.ts:157`, where the session stores
    each `bundle` result under its ID, also over a held object.
  - `crates/mokly-render/src/bundle.rs`, `describe`, the `cssModules`
    request at line 199 to line 214, which runs when no live lease holds the
    returned generation.
- **Reason:** The clearing dates from commit `d935e6a66` of 2026-10-25, and
  the reviewed diff only reads the description record before it clears it.

- **Source:** Review.
- **Category:** Performance.
- **Terms:**
  - **Generation:** A compiled JavaScript bundle that a Node sidecar process
    holds, evaluates, and reuses, named by an ID.
  - **Process records:** The records that the pool keeps for each process
    and generation. `maps` says that the class maps were sent, `described`
    says that a `describe` ran, and `bindings` holds the bindings that were
    sent.
  - **Preparation:** The `cssModules`, `describe`, and `bindings` requests
    that the pool sends to a process before a call that needs them.
  - **Held generation:** A generation object that a process already holds,
    with its class maps, its cached definitions, and its bindings.
  - **Epoch:** The number that the pool gives each `bundle` reply. A copy of
    a generation with an older epoch is stale, and the pool disposes it
    before the next request of that process.
- **Background:**
  - After each `bundle` reply, `Pool::execute` gives the generation a new
    epoch and records it for the replying process. Lines 102 to 104 then
    remove the three process records of that generation. Other processes
    hold a copy with an older epoch, so `cleanup` disposes their copies
    (`stale_generation` at `crates/mokly-sidecar/src/pool_cleanup.rs:23`).
  - The worker's `reuse` returns its held generation when the ID of that
    generation equals the ID for the requested evaluation. That object keeps
    its class maps, its cached definitions, and its bindings.
  - `Prerequisites::for_call` needs the maps record for each generation
    call except `cssModules`. Each render also needs the description and the
    bindings records. A `bindings` call needs the description record.
  - So after a reply that returns a held generation, the pool sends the
    class maps to that process again. It does so before the next call of
    that generation there. Before the next render there, it also sends
    `describe`, unless the core's own `describe` ran on that process, and
    `bindings`.
  - A repeated `describe` returns the cached definitions
    (`packages/mokly/src/sidecar/describe.ts:31`). It still costs a round
    trip and a reply with every definition record.
  - The clearing is needed in two cases, which a fix must keep:
    - The worker can return a new object under an ID that it holds. `reuse`
      restores a new object for the requested ID from another live
      candidate, and a fresh compile can give a held ID. The session then
      stores the new object over the held one, with no class maps,
      definitions, or bindings.
    - After a reply, `describe` in `bundle.rs` sends new class maps under
      the returned ID when no live lease holds it. The pool can run that
      request on another process. The maps record is a set of IDs with no
      version, unlike the bindings record. So a kept maps record of the
      replying process would then name maps that the pool no longer holds.
  - On 2026-11-30, the branch that found this item fixed a release race.
    Line 103 now sets `already_described` of `results::Bundle`, in
    `crates/mokly-sidecar/src/results.rs`, from the description record that
    it removes. When no live lease holds the returned generation, the core
    reads the flag. When the flag is set and the request key lacks the final
    class-map digest, the core sends a second `bundle` request with that
    digest.
- **Problem:** A `bundle` reply that returns a held generation makes the
  pool forget what the replying process holds. The pool then sends the
  class maps, a `describe`, and the bindings to that process again.
- **Impact if no action:** Each reply that reuses a held generation costs
  up to three extra requests on the replying process, and the `describe`
  reply carries every definition record. Renders stay right.
- **Root question:** How does the pool skip the preparation that a process
  still holds after a `bundle` reply, without missing a replaced object or
  changed class maps?
- **Options:**
  - **A.** After the session-owner fix of
    `plans/follow-ups/repeat-bundle-resets-story-setup.md`, keep the three
    process records when the replying process held the returned generation
    before the reply. Effort: Medium.
    - The session-owner fix is option C of that item. The session then
      keeps the held object for each held ID, so the records stay true.
    - Read `slot.generations` before line 101 records the new epoch. A
      current entry there shows that the process held the generation.
    - Clear the maps records of the other processes when a `cssModules`
      request changes the maps that the pool keeps, in the arm at line 106.
    - Read `already_described` from the description record before the
      reply, as now.
    - Add a pool test that counts the preparation requests after a reply
      that returns a held generation.
    - Cost: it waits for that item.
  - **B.** Add a field to the `bundle` reply that says that the worker
    returned a held object unchanged. Keep the process records only then,
    with the maps rule and the flag rule of A. Cost: a wire change between
    the core and the sidecar, with its generated types and the `bundle` row
    of `docs/protocol/mokly-sidecar.md`. Effort: Medium.
- **Left out:**
  - Change nothing. The extra requests stay on every reused reply, so it
    fails the goal.
  - Infer a kept object from the reply alone, such as a compile count of
    zero. A restore under a held ID also compiles nothing, so the pool
    cannot tell the two cases apart.
  - Only these two options can tell the pool that the worker kept its
    object: a rule in the session, or a reply field.
- **Wider fix:** A. With one owner for each held ID in the session, the
  records of the pool describe the object that the process keeps.
- **Previous examples:** `plans/follow-ups/repeat-bundle-resets-story-setup.md`
  records the reverse case. The session replaces a held object, and the
  clearing hides the loss of its preparation.
- **Related:**
  - `plans/follow-ups/repeat-bundle-resets-story-setup.md`: work that waits
    for that item. A here needs its option C. Without it, a kept record
    would let a replaced object render with no class maps, definitions, or
    bindings.
  - `plans/follow-ups/prepare-only-describe.md`: the same preparation
    `describe` in `Pool::restore`. That item decides whether a preparation
    `describe` stops sending its definitions. Its options B to F make each
    such call cheaper, and it recommends no change. This item sends fewer of
    them. Neither waits for the other.
  - `plans/follow-ups/serve-edit-background-pass-split.md`: the same
    preparation in `Pool::restore` and its cost. That item measured the
    preparation of the processes that did not bundle, inside each warm
    Serve edit. This item removes a preparation that the bundling process
    does not need. Neither waits for the other.
  - `plans/follow-ups/serve-head-generation-preload.md`: the same
    preparation. That closed record measured `restoreGeneration`,
    `cssModules`, and `describe` on processes that did not bundle, and it
    holds the rejected attempts to preload them.
  - `plans/follow-ups/rejected-link-refresh-drops-bundle-reuse.md`: the same
    reuse of a live generation, and the same release-race flag. That item
    changes the core lookup that runs before `describe` reads the flag.
    Neither waits for the other.
- **Recommendation:** A. It needs no wire change, and the session rule of
  the other item makes the records true for each held ID.
- **Action:** fix after merge, apply A, because the cost is a few extra
  requests per reused reply, and A needs the session-owner fix first.
