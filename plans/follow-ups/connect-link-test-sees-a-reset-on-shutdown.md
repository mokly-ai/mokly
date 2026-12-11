# Connect link test sees a reset on shutdown

- **Severity:** Medium. **Effort:** Small. **Confidence:** Medium. **Harder later:** No.
- **Kind:** Outside the scope.
- **Added:** 2026-12-09, from branch `calummoore/agents-panel-m47-open-pull-request-xn9g` (pull request #796), whose CI met the failure once.
- **Location:** `crates/mkc-api/tests/connect/machine_fixture.rs:72`, and the test `link_http_tests::link_accepts_a_machine_and_marks_its_link_online` of the `mkc-api` test binary `connect_tests`.
- **Reason:** The branch that met the failure changes no Rust, and the test came with `mokly connect` (#750), so its fix belongs in its own pull request.

- **Terms:**
  - **Link:** the WebSocket that a machine running `mokly connect` holds open to the cloud API.
  - **Machine fixture:** the test helper that plays the machine's side of the link and checks how the link ends when the API shuts down.
- **Background:** The `mkc-api` connect tests start the API, connect a fake machine over the link, and then shut the API down. The fixture expects the API to close the link with a WebSocket close frame, code 1001, "going away".
- **Problem:** In CI run 48221128073 of commit `644e36194` (job "Workspace checks (Rust)", step "Verify the partition") the assertion at `machine_fixture.rs:72` failed: "API shutdown", left `Lost(Io { kind: ConnectionReset })`, right `PeerClosed(Close { code: CloseCode(1001), reason: "" })`. The same job passed on commit `9b43afe80` (CI run 48224141456), whose new commits change no connect code. It failed in the same way in CI run 48219627854 of pull request #794 (commit `6f9334704`), and that test passed 5 of 5 local reruns on the same tree. So the shutdown sometimes resets the socket before the close frame reaches the machine.
- **Impact if no action:** The Rust job of the gate fails now and then on unrelated branches, and nextest stops the other 1412 tests of the run.
- **Root question:** How does the test prove that the API ends the link on shutdown without depending on whether the close frame or the reset arrives first?
- **Options:**
  - **A.** Make the API wait until each link's close frame is flushed before it closes the listener, so the machine always reads code 1001. Effort: Small.
  - **B.** Let the fixture accept a reset after the shutdown starts as the end of the link, and keep the close frame as the expected case. Effort: Small.
  - **C.** Drive the shutdown from an explicit signal that the fixture awaits after the close frame, as the `testing` skill's `references/deterministic-tests.md` describes. Effort: Medium.
- **Left out:** A retry of the test, because a retry hides the race.
- **Wider fix:** C, because an explicit signal removes the order race from every link test.
- **Previous examples:** The same failure in CI run 48219627854 of pull request #794, which the branch `calummoore/agents-panel-m46-mokly-credit-holds-mjjo` first recorded in an item of its own, now merged into this one.
- **Recommendation:** A. The machine then always learns that the cloud went away on purpose, which is the behaviour that the test asserts.
- **Action:** fix after merge, apply A, because the fix changes the shutdown of the link host, which this branch does not touch.
