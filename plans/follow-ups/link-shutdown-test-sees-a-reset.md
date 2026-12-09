# A link shutdown test sees a reset

- **Severity:** Medium. **Effort:** Small. **Confidence:** Medium. **Harder later:** No.
- **Kind:** Outside the scope.
- **Added:** 2026-12-09, from the branch `calummoore/agents-panel-m46-mokly-credit-holds-mjjo`, an unrelated flaky test in the CI of its pull request #794.
- **Location:** `crates/mkc-api/tests/connect/link_http_tests.rs:20-36` (`link_accepts_a_machine_and_marks_its_link_online`); `crates/mkc-api/tests/connect/machine_fixture.rs:72` (`Peer::expect_peer_close`).
- **Reason:** The test and the link host came with `mokly connect` from `main`, and the branch that met the flake does not touch them.

- **Terms:**
  - **Link:** the WebSocket of `mokly connect` between a machine and the API, which the API's link host serves.
  - **Going away close:** a WebSocket close frame with code 1001, which the API sends to each open link when it stops.
- **Background:**
  - The test starts the API, links a machine, waits until the link row is online, stops the API, and then expects that the machine receives a close frame with code 1001 and no reason.
  - The machine of the test reports how its link ended. A close frame that arrives is `LinkEnd::PeerClosed`. A connection that ends with no close frame is `LinkEnd::Lost`.
- **Problem:** On 2026-12-09, CI run 48219627854 of pull request #794 failed the test in the job "Workspace checks (Rust)": "assertion `left == right` failed: API shutdown; left: Lost(Io { kind: ConnectionReset }); right: PeerClosed(Close { code: CloseCode(1001), reason: \"\" })". The test passed 5 of 5 local reruns on the same tree, so it is flaky. The suspected source is the order of the API's stop: the server can drop the socket of a link before the link host writes its close frame.
- **Impact if no action:** The cloud Rust suite fails now and then on a change that does not touch the link, so a pull request needs a rerun to merge.
- **Root question:** How does the API stop with each open link closed by a going away close, also under the load of a CI runner?
- **Options:**
  - **A.** Reproduce the flake under load, for example with the test repeated beside the cloud Rust suite. Then find which step of the API's stop drops the socket before the close frame of the link host is written, and make the stop wait for that write. Record the pass counts before and after. Effort: Small.
  - **B.** Let the test accept both a going away close and a lost connection. It weakens the test of a stated behaviour, so it waits for the user. Effort: Small.
- **Left out:** A retry of the test, because a retry hides the defect and the testing rules forbid it without the user.
- **Wider fix:** None. The deterministic-test rules of the `testing` skill already cover a flaky test; the fix is in the order of the stop.
- **Previous examples:** `plans/follow-ups/ancestor-churn-disables-durable-capture.md` records another flaky test of the gate whose source is an order of events.
- **Recommendation:** A. It keeps the test's check of the close code and makes the stop deterministic.
- **Action:** fix after merge, apply A, because the test came with `mokly connect`, and one fix in its own branch reaches every open branch.
