# Store autocommit runs callbacks outside a transaction

- **Severity:** Medium. **Effort:** Small. **Confidence:** Medium. **Harder later:** No.
- **Kind:** Fix after merge.
- **Added:** 2026-12-03, from branch `calummoore/agents-panel-m4-session-records-and-rest-n1pn`, review finding 160.
- **Location:** `crates/mkc-store-interface/src/store.rs` (`Store::autocommit`), `crates/mkc-store-pg/src/`, `crates/mkc-auth/src/sessions.rs`.
- **Reason:** The fix changes the shared store trait and the sign-in session touch, which the agent session branch does not otherwise change.

- **Terms:**
  - **Session log:** the numbered events of an agent session in `agent_session_events`, numbered from 1 with no gap.
- **Background:** Every API write runs its store calls in `Store::transaction`. `Store::autocommit` also takes a generic callback and runs it with no transaction. Its only caller is the touch of a sign-in session in `crates/mkc-auth/src/sessions.rs`. An agent session message allocates a sequence number, stores the message and adds its event in three store calls, which stay consistent only inside one transaction.
- **Problem:** Any store call, such as a session log write, can run inside the `autocommit` callback, where a failure leaves a part of the write committed. The agent session branch added a regression test for the message route only.
- **Impact if no action:** A later route can write a session log, or another multi-step record, through `autocommit` and leave a gap or an orphan row on failure.
- **Root question:** How does the store make a multi-step write impossible outside a transaction?
- **Options:**
  - **A.** Replace the generic `Store::autocommit` callback with a narrow store method for the one session touch. No callback can then run without a transaction. It changes the store trait, its Postgres implementation, the auth call site, two auth tests and two READMEs, and keeps the touch behaviour. Effort: Small.
  - **B.** Give session log writes a store handle that only a write transaction hands out. It changes the shared store interface and covers the session log only. Effort: Medium.
  - **C.** Add a deferred constraint trigger that rejects a commit when the session's counter differs from its highest event. It adds a database rejection and a migration, which need the user's approval. Effort: Medium.
- **Left out:** A rollback test at the store boundary only, because it passes when a route bypasses the transaction.
- **Wider fix:** A. It removes the only path that runs store calls without a transaction.
- **Previous examples:** None found.
- **Related:** `plans/follow-ups/store-interface-readme-passes-300-lines.md`: the same file. Its option C moves line 114 of `crates/mkc-store-interface/README.md`, which names `Store::autocommit`, into a topic page. Neither item waits for the other.
- **Recommendation:** A. It removes the case for every store write at the smallest cost.
- **Action:** fix after merge, apply A, because it changes the shared store trait and the auth crate.
