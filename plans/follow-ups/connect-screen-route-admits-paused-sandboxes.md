# Connect screen route admits paused sandboxes

- **Severity:** Low. **Likelihood:** Rare. **Effort:** Small. **Confidence:** High. **Harder later:** No.
- **Kind:** Fix after merge.
- **Added:** 2026-12-09, from review round 1 of `calummoore/agents-panel-m12-session-screens-nx6b`, wider fix of 2603.
- **Location:** `crates/mkc-store-pg/src/connect_socket.rs:143-154` and `:169-185`, `crates/mkc-store-pg/src/connect_sandbox.rs:6-10`, `crates/mkc-store-interface/src/connect_socket.rs:87-95`, and `crates/mkc-api/src/connect/link/records.rs:81-83`.
- **Reason:** The Connect route lookup has no current product caller. The session host uses its own query for unpaused sandboxes.
- **Category:** Product bug.

- **Terms:** A sandbox is the machine that serves an agent branch. A link is its connection to an API replica.
- **Background:** The Connect screen lookup finds the API replica of an online link. Its contract says the sandbox runs. The session host uses a separate query at `crates/mkc-session-host/src/access.rs:114`. The schema treats starting and running sandboxes as unpaused.
- **Problem:** `find_connect_screen_route` rejects a missing or ended sandbox. It returns a route for a paused sandbox when the link still reports online.
- **Impact if no action:** A request routed by that lookup can reach a paused sandbox while the link still has an owner.
- **Root question:** How can Connect screen route lookup enforce the sandbox lifecycle rule?
- **Options:**
  - **A.** Require an unpaused sandbox for this screen lookup. Extend the Postgres route tests at `crates/mkc-store-pg/tests/connect/route_tests.rs:91` with an online link and a paused sandbox. Keep the other callers of `sandbox_ended` on their own lifecycle rule. Effort: Small.
  - **B.** Document that the Connect lookup can return a paused sandbox. This would allow requests while a pause is in effect. Effort: Small.
- **Left out:** Change the shared ended predicate. Socket claims and lifecycle checks also use it, so changing it would affect more than screen lookup.
- **Wider fix:** A. It applies the same sandbox-state condition to Connect screen lookup that the session host uses.
- **Previous examples:** `session_screen_route_requires_current_sandbox_link_and_fresh_replica` in `crates/mkc-store-pg/tests/connect/session_screen_tests.rs` covers the same state in the session query.
- **Related:** `plans/follow-ups/connect-screen-uses-previous-owner-socket.md` covers a later step on this path. It checks socket ownership after the route lookup.
- **Recommendation:** A. A paused record cannot provide a new route for a screen request.
- **Action:** fix after merge, apply A, because the session host uses its own lookup and there is no current product caller of the Connect lookup.
