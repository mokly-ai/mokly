# Link shutdown test sees a reset, not 1001

- **Severity:** Medium. **Effort:** Medium. **Confidence:** High. **Harder later:** No.
- **Kind:** Outside the scope.
- **Added:** 2026-12-09, from the CI of pull request #786, branch `calummoore/mokly-connect-472-475-c-and-476-g-opja`, at commit `0b038883d`.
- **Location:**
  - The test: `link_accepts_a_machine_and_marks_its_link_online` at `crates/mkc-api/tests/connect/link_http_tests.rs:19-36`, with the wait for the online row at line 32, the stop of the API at line 33, and the expected close at lines 34-35.
  - The failed assertion: `Peer::expect_peer_close` at `crates/mkc-api/tests/connect/machine_fixture.rs:70-80`. The stop of the API in the test: `HttpApi::stop` at `crates/mkc-api/tests/connect/application_fixture.rs:136-140`.
  - The shutdown of the links: `shut_down` at `crates/mkc-api/src/connect/link/maintenance.rs:62-78`, and the close request with 1001 at `crates/mokly-link/src/host/link.rs:131-139`.
  - The close of a socket: `finish` at `crates/mokly-link/src/socket/driver.rs:209-235`, which returns `LinkEnd::Closed` at line 228 as soon as the close frame is sent. `drive` at `:91-92` then returns and drops both halves of the socket. The host task returns at `crates/mokly-link/src/host/connect.rs:96-105`.
  - The receive and send loops of the machine: `receive` at `crates/mokly-link/src/socket/driver.rs:132-177` and `send` at `:102-130`, which turns a socket error into `LinkEnd::Lost` through `from_socket_error` at `:259-264`.
  - The local close rule of the crate README: `crates/mokly-link/README.md:43-47`.
- **Reason:** The diff of the pull request that met the failure does not touch `mkc-api` or `mokly-link`, so one fix in its own branch reaches every open branch.

- **Source:** Implementation.
- **Category:** Test.
- **Terms:**
  - **Link:** the WebSocket between a machine that runs `mokly connect` and an API replica, which carries one HTTP/2 connection. `docs/protocol/mokly-connect-link.md` gives its rules.
  - **Close frame:** the WebSocket message that ends a socket with a close code. Code 1001 means that the host shuts down, and the machine then reconnects. Codes 4403 and 4409 mean that the host ended or replaced the link, and the machine then ends.
  - **Close handshake:** one side sends a close frame, the other side answers with its own close frame, and then the TCP connection closes.
  - **Reset:** a TCP RST segment. On Linux a read on the peer first returns the bytes that arrived before the reset. After them, and on each write, the peer gets the error `ConnectionReset`.
- **Background:**
  - The test starts the real API with Postgres, dials the link as a machine over loopback TCP, and waits until the row of the link is online. Then it stops the API with `HttpApi::stop`, which cancels the serve signal and waits for the server to end. Then it expects that the machine task ends with `LinkEnd::PeerClosed(Close { code: CloseCode(1001), reason: "" })`.
  - The test runs in the cloud Rust suite, in the CI job "Workspace checks (Rust)", step "Verify the partition", at `.github/workflows/ci.yml:803`. That step runs `cargo xtask check --suite {suite}`, and the cloud suite runs `cargo nextest run --locked -p mkc-*`, at `xtask/src/check/cloud_commands.rs:28`. To run this one test, with a Postgres server: `cargo nextest run -p mkc-api --test connect_tests link_http_tests::link_accepts_a_machine_and_marks_its_link_online`.
  - On stop, `shut_down` stops the registry, asks each held link to close with `HostClose::ShuttingDown`, which is code 1001, and waits up to the shutdown deadline, 10 seconds by default, for the link tasks.
  - The host side of each link sends the close frame in `finish`. It returns `LinkEnd::Closed` when the send of the close frame completes, without a read of the answer of the machine. Then the driver, the host task, and the link task end, and the socket drops. The doc of `LinkEnd::Closed` at `crates/mokly-link/src/socket/mod.rs:105` says: "This side sent and flushed a close." `tokio-websockets` 0.13.3 already does the close handshake in its `poll_close`, but the driver sends the close frame with `send` and does not call it.
  - The machine can still send bytes to the host at that time: an HTTP/2 frame, a status write, or a pong. When a socket closes with bytes in its receive buffer that the program did not read, the system sends a reset in place of a normal close, and it drops the bytes of that socket that it has not sent yet.
  - The cause of the failure, from a read of the code. Three paths can end the machine with a reset before it reads the close frame:
    - Its `send` loop writes while its `receive` loop waits. Tokio reads a socket only after its reactor reports it readable, while a write goes to the system at once. `receive` can also wait at `driver.rs:150`, the write of a message into the HTTP/2 pipe, or at `:162`, the flush of a pong. So a write can meet the reset first, fail with `ConnectionReset`, and end the link as `LinkEnd::Lost` through `send`.
    - `tokio-websockets` flushes its queued frames before each read, in `poll_next_frame`. A read of the machine that flushes a queued frame into the reset fails before it reads the close frame.
    - The API sockets have no `TCP_NODELAY`: `crates/mkc-api/src/application_server.rs:86-89` calls `axum::serve` with a `TcpListener`, and axum 0.8.9 does not set it. So the Nagle algorithm can hold back the close frame, and the reset then drops it.
  - This test meets the window more than the others. The claim of the socket sets `online = true`, at `crates/mkc-store-pg/src/connect_socket.rs:172`, before the host opens the status channel, at `crates/mkc-api/src/connect/link/task.rs:77-79`. The test stops the API as soon as the row is online, at `link_http_tests.rs:32-33`, so the HTTP/2 frames of the status channel are still in flight. The other callers first wait for the stored status line or for screen traffic.
  - Eleven other calls of `expect_peer_close` run over loopback TCP and share the race: `crates/mkc-api/tests/connect/link_http_tests.rs:129`, and under `crates/mkc-api/tests/connect/listener/`: `lifecycle.rs:32` (4409), `:64` and `:99` (4403), `ownership.rs:28`, `:41` and `:70`, `traffic.rs:256`, and `replica_tests.rs:79`, `:102` and `:124`. Each call without a code in brackets expects 1001.
  - The protocol page `docs/protocol/mokly-connect-link.md` says, in its table of close codes: "1001 | The host shuts down | Reconnects", "4403 | The host ended the link | Ends", and "4409 | A newer exchange replaced the link | Ends". It also says: "The machine reconnects after any other close and after a lost connection." `docs/protocol/cloud/connected-machines.md:108-109` says: "On `SIGTERM`, a replica closes each of its sockets with code 1001, so that each machine reconnects to another replica."
  - The failure:
    - CI run https://github.com/mokly-ai/mokly/actions/runs/48213124300 of pull request #786, at commit `0b038883d`. Attempt 1 failed on 2026-12-09. The run has 59 jobs. The rerun of the failed jobs, attempt 2, passed 58 of them and skipped 1.
    - The failure text:

      ```text
      thread 'link_http_tests::link_accepts_a_machine_and_marks_its_link_online' panicked at crates/mkc-api/tests/connect/machine_fixture.rs:72:9:
      assertion `left == right` failed: API shutdown
        left: Lost(Io { kind: ConnectionReset })
       right: PeerClosed(Close { code: CloseCode(1001), reason: "" })
      ```

    - Nextest stopped after the first failure, so 1,297 of 1,593 tests did not run.
    - `git diff origin/main HEAD -- crates/mkc-api crates/mokly-link` is empty at that commit. The same test passed in the CI of the earlier head `b6ed82f14`, run 48166523799.
- **Problem:** The test expects that the machine always receives the close frame with code 1001 when the API stops. Once in run 48213124300, the machine ended with `Lost(Io { kind: ConnectionReset })` in place of it.
- **Impact if no action:** The test, and the eleven other calls above, can fail the cloud Rust suite of any branch, and the gate then needs a rerun. The suite stops at the first failure, so the other tests of that run give no result. In production, a machine that meets the race on a 1001 close reconnects as after the close. On a 4403 or 4409 close, `mokly connect` reconnects in place of its end, gets 401 for its token, and prints `token not accepted` in place of the reason of the host, at `crates/mokly-cli/src/connect/link.rs:52-62`.
- **Root question:** How does the machine receive the close frame of the host every time, or how does the test state what the protocol requires?
- **Options:**
  - **A.** Make the nine calls of `expect_peer_close` that expect 1001 accept `LinkEnd::Lost(Lost::Io { kind: ConnectionReset })` too, with a second fixture method, because the machine reconnects after both. Keep the strict check for the three calls with 4403 and 4409, because there the machine ends only after the close frame. Cost: those three keep the race, and the nine calls no longer check that a stopping replica sends 1001, which `docs/protocol/cloud/connected-machines.md:108-109` requires. So A loosens an assertion. Effort: Small.
  - **B.** Complete the close handshake on the host. In `finish`, after the close frame is sent, keep reading until the close frame of the peer, the end of the stream, or the close deadline, and drop the socket only then. `finish` still returns `LinkEnd::Closed` after its wait, as the 4408 tests at `crates/mokly-link/tests/heartbeat.rs:70-77` and `crates/mokly-link/tests/sockets.rs:181-184` and the doc of `Closed` expect. `tokio-websockets` 0.13.3 already does this in `poll_close`, which the driver can call in place of `send`. Change the paragraph on the local close at `crates/mokly-link/README.md:43-47` with it. Section 5.5.1 of RFC 6455 says that a server closes the TCP connection after it has sent and received a close frame, and section 7.1.1 asks for a clean TCP close. The test needs a real TCP pair, because the test pair of `mokly-link` is an in-memory duplex, at `crates/mokly-link/tests/support/mod.rs:72`. A check that does not depend on timing: the end of the host stays pending until the close frame of the peer arrives. Cost: outside a stop, a host close keeps the heartbeat deadline, up to 60 seconds after the last pong, at `crates/mokly-link/src/socket/lifecycle.rs:56-69`. So a machine that does not answer holds the socket, its registry entry, and its admission slot until then. Effort: Medium.
- **Left out:**
  - Change nothing and rerun failed jobs: it fails the goal, because each failure stops the suite.
  - A pause in the test before `HttpApi::stop`: it hides the race with a timing guess, which the `deterministic-tests` reference of the shared `testing` skill rejects.
  - A wait for the stored status line before the stop, as the other calls do: it waits for a state, not a time, but a pong or an HTTP/2 frame of the machine can still be in flight at the stop, and the eleven other calls show the same race. So it narrows the window without closing it.
  - A fix on the machine side: after a write error, read on until the read side ends, and prefer a close frame that is already queued. It cannot read a close frame that the reset dropped before it left the host, such as one that the Nagle algorithm held back, so it does not meet the goal alone.
- **Wider fix:** B. It removes the race for each close of a link by the host that has time left before its deadline: 1001, 4403, and 4409. It does not cover 4408, because the host builds that close with the pong deadline that has just passed, at `crates/mokly-link/src/socket/driver.rs:197-203`, so its wait ends at once.
- **Previous examples:**
  - `crates/mokly-cli/tests/connect/signal_tests.rs:140-155` describes the same reset for a link socket that the command drops with unread host frames, and it accepts `Lost(Io { kind: ConnectionReset })`.
  - `crates/mokly-cli/tests/serve_js/lifecycle_tests.rs:28-31` accepts the same reset for Serve.
  - The CI of pull request #855, branch `calummoore/agents-panel-m22-first-pull-request-into-m898`, met the failure again on 2026-12-12 at commit `171ac291d`, in the job "Workspace checks (Rust)": `assertion left == right failed: API shutdown`, left `Lost(Io { kind: ConnectionReset })`, right `PeerClosed(Close { code: CloseCode(1001), reason: "" })`, at `crates/mkc-api/tests/connect/machine_fixture.rs:72`. The rerun of the failed job passed. That branch does not change the test or its fixture.
  - `plans/follow-ups/connect-link-test-sees-a-reset-on-shutdown.md` records the same failure from the CI of pull request #796; the two items describe one problem.
- **Related:**
  - `plans/follow-ups/connect-link-unproven-through-connect-service.md`: a weak link, the same close at shutdown. Its task deletes the pod of the holding replica and checks that the link closes with 1001. Under this race the machine can see a lost connection there too, and it still reconnects.
  - `plans/follow-ups/connect-screen-uses-previous-owner-socket.md`: the same file `crates/mokly-link/src/host/link.rs` and the same close deadline. Option B here makes a closing socket live longer in the registry of its replica, which widens the window that that item describes.
- **Recommendation:** B. It makes the host meet the 1001, 4403, and 4409 rules every time, and each test keeps its full check.
- **Action:** fix after merge, apply B, because the flaky test is unrelated to the branch that met it, and the fix changes the shared socket code of `mokly-link`, outside that branch.
