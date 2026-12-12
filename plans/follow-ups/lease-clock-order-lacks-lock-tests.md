# Lease clock order lacks lock tests

- **Severity:** Medium. **Effort:** Small. **Confidence:** High. **Harder later:** No.
- **Kind:** Fix after merge.
- **Added:** 2026-12-02, from finding 22 of the Decision 3 review of the branch `calummoore/drain-cloud-builds-on-api-rollout-3t5z`, and its check problem.
- **Location:** `crates/mkc-store-pg/src/build/requeue.rs:34-46`, `crates/mkc-store-pg/src/_tests_/build_pg/requeue_tests.rs:132`, `crates/mkc-store-pg/src/build/lease.rs:20`, `:27`, `:42`, `:48`, `:73`, `:77`, `:84`, `:88`, `:99`, `crates/mkc-store-pg/src/_tests_/build_pg/clock_guard_lock_tests.rs:16`, `:54`.
- **Reason:** Cal asked on 2026-12-02 that every finding of the Decision 3 review becomes a follow-up item, and the gap is a missing test, not a wrong result.

- **Terms:**
  - **Lease:** the time-limited ownership of a running build attempt by one worker, stored as `lease_token` and `lease_expires_at`.
  - **Lock observer:** the existing Postgres test helper that checks, from inside the clock callback, which rows the transaction already holds locked.
- **Background:** Each store write that acts under a live lease must lock its rows first and read the clock after, so that a lease that expires during a lock wait counts as expired. `requeue_stopped_build` locks the project row (`FOR KEY SHARE`), then the build row (`lock_lease_row`), then calls `clock.now()`. `record_sandbox`, `record_launch_intent`, `release_lease` and `take_over_lease` in `lease.rs` follow the same order. Only `renew_lease` and grant consumption have a lock-observer test.
- **Problem:** The requeue tests pass fixed clock closures such as `&|| f.now`, so a change that moves `clock.now()` above either lock still passes. The four `lease.rs` writes have no order test at all.
- **Impact if no action:** A later change could refund an attempt whose lease expired during a lock wait, against the Decision 3 rule that a lost lease still counts, and the tests would accept it.
- **Root question:** How do the tests prove that each store write samples the lease clock only while it holds its full lock set?
- **Options:**
  - **A.** Use the lock observer from the clock callback of requeue, and assert that both rows are locked when it samples time. Add the same check for the four `lease.rs` writes. Effort: Small.
  - **B.** Block requeue on a row lock, advance an injected clock to expiry, and check that the build, grant, log and check stay intact. Effort: Small.
  - **C.** Put the clock read inside the shared lock helper, so every lease writer gets the order by construction. Effort: Medium.
  - **D.** One table-driven lock-observer test over every store write that samples the lease clock (record sandbox, record launch intent, renew, release, take over, requeue, consume, claim), each with its required locks. Moves the existing renew, consume and claim cases. Effort: Medium.
- **Left out:** A mock store cannot observe Postgres locks.
- **Wider fix:** C, with D as its test.
- **Previous examples:** Finding 11 of round 2 of the same branch added the after-lock clock checks in `lease.rs`.
- **Related:** `plans/follow-ups/publication-and-magic-grants-can-pass-expiry.md`: a weak link, the same class: when the clock is read relative to a row lock, with lock-wait tests. Neither answer depends on the other.
- **Recommendation:** A. It is small and follows the existing test pattern.
- **Action:** fix after merge, apply A, because Cal asked that the findings of this review become follow-up items.
