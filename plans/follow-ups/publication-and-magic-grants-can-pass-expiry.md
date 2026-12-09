# Publication grants and magic links can outlive expiry

- **Severity:** Low. **Likelihood:** Rare. **Effort:** Medium. **Confidence:** High. **Harder later:** No.
- **Kind:** Needs decision.
- **Added:** 2026-12-09, from review round 1 of `calummoore/agents-panel-m12-session-screens-nx6b`, wider fix of 2604.
- **Location:** `crates/mkc-publications/src/access.rs:125-137`, `crates/mkc-store-pg/src/publication_event.rs:228-245`, `crates/mkc-auth/src/links.rs:69-91`, and `crates/mkc-store-pg/src/magic_link.rs:58-83`.
- **Reason:** These are existing publication and sign-in flows. Fixing the deadline changes which exchanges those flows accept during a database wait.
- **Category:** Product bug.

- **Terms:** A publication grant is a one-use credential for a private catalogue. A magic link is a one-use credential for signing in.
- **Background:** A publication grant expires after 60 seconds. The exchange deletes the grant row and checks access before issuing a cookie. A refusal rolls back the transaction at `crates/mkc-publications/src/transaction.rs:38`. A magic link expires after 15 minutes, and its verification marks it used and creates a session in one transaction. A used link keeps its used-link result after expiry.
- **Problem:** Both services read the clock before entering the transaction. A wait for a connection or row lock can take the exchange past expiry. The store uses the earlier time on retries too.
- **Impact if no action:** A credential can issue a cookie or session after its deadline if the exchange started shortly before expiry.
- **Root question:** How can both exchanges enforce expiry when they consume the credential?
- **Options:**
  - **A.** Read the clock at the start of each transaction attempt. This covers connection waits and retries, while a wait inside the transaction can still cross the deadline. Effort: Small.
  - **B.** For publication grants, read the live clock in DELETE RETURNING and roll back an expired exchange. For magic links, lock the link row before reading the live clock. Keep the used-link check before the expiry check, then mark a valid link used before creating the session. Test both exchanges with a credential that expires while it waits. Effort: Medium.
- **Left out:** Accept until the exchange starts. That would move the deadline before consumption and change both expiry rules.
- **Wider fix:** B. It checks the deadline at the operation that spends each credential.
- **Previous examples:** Screen grants check `clock_timestamp()` in DELETE RETURNING at `crates/mkc-store-pg/src/screen_grants.rs:42-53`. The build grant query takes its row lock before it reads the clock at `crates/mkc-store-pg/src/build_grant.rs:109-112`. The Connect exchange regression at `crates/mkc-api/tests/connect/expiry_lock_tests.rs:18` covers expiry during a lock wait.
- **Recommendation:** B. Both transactions enforce the deadline after the last wait for the credential row.
- **Action:** decide after merge, because the timing defect is rare and the fix changes accepted requests in two shipped exchanges.
