# CLI tests

The `mokly-cli` tests cover native commands, comparison, and process recovery.
Run commands from the repository root.

The [login prompt tests](./login_prompt_tests.rs) use an isolated loopback
receiver on Linux. They check empty terminal input, cancellation, and the
browser opener's process group, detached output and pasted-code fallback.

The [publish receiver tests](./publish_receiver_tests.rs) run the native
CLI against loopback OAuth, project lookup, and upload routes. They cover
credential priority, project selection, both checkout checks, and redaction.
They check direct loopback connections with a proxy configured, the
exact root Plan URL, cancellation before and during refresh, and the one
fresh Plan after an authorization refusal. The redaction test also checks the
environment of a PostCSS child.

Changes integration tests isolate cache directories for each child process.
They check exact entry names through the native build composition, including
HTML, React, and stylesheet edits.
The attribution matrix copies the [attribution fixture](../../../tests/fixtures/attribution/)
to a temporary Git repository with registered base and head commits. Its
search bar contains a picker that contains a chip. The matrix checks stylesheet
links, rule and resource records, changed entries, and affected consumers. Independent
head edits reuse the pinned base generation. Four distinct CSS delivery rules
share one registered base and one head. Excluded, unresolved, and matched
shared rules use separate selectors in one head, with exact per-rule evidence.
The matrix runs with the `design-matrix` feature. A separate optional workflow
runs it nightly, on manual dispatch, and on the pull requests that the
[CI workflow contract](../../../docs/protocol/ci-workflow.md#design-attribution-matrix)
names, with the runner and hang guards of that contract. The default workspace
tests and required verification gate exclude this target.

`design_behaviour_tests` renders the Action component's own props and its
first saved variant through an isolated copy of the demo catalogue. The copy
gives the saved variant a destination. Set
`MOKLY_TEST_DESIGN_MUTATION=own-props` to give the parent the variant's
destination. The own-props check must then fail. The [browser component tests](../../../tests/browser/README.md#package-components-on-a-bare-page)
check the comparison stacks.

The Serve terminal regression in
[`serve_terminal_tests.rs`](./serve_terminal_tests.rs) is a Rust process test.
It runs rich watched Serve with a pseudo-terminal as stdin. It waits until
Serve answers the `h` shortcut and reads all queued input. It then closes the
terminal and checks that Serve still answers HTTP. Next, it sends `SIGHUP` and
checks that Serve exits 0 and frees its port.

The test runs only on Unix. It starts the crate's `mokly` binary directly, not
through the npm shim. Its timeouts only guard against a hang. Set
`MOKLY_TEST_TERMINAL_BINARY` to a binary path to run the same test against
another build. Unit tests in
[`serve_controls_tests.rs`](../src/_tests_/serve_controls_tests.rs) check on
every platform that closed or failed input ends the key reader and does not
stop Serve.

The `mokly mcp` cases in [`command_tests.rs`](./command_tests.rs) run only on
Unix and start the crate's binary directly, with the helpers of
[`mcp_command/mod.rs`](./mcp_command/mod.rs). One case points `HTTP_PROXY` at
a local listener that answers 502 and serve at one that answers 503, so the
503 text shows that the server uses no proxy. It then closes the only reader
of standard output, sends `ping`, and expects exit 1 with one error line. A
second case gives a folder as standard input, so its first read fails, and
expects exit 1 with one error line. The third case sends SIGTERM, SIGINT and
SIGHUP, each to its own server after a `ping` answer, with standard input
still open, and expects exit 0. The fourth case serves the index fixture of
`mokly-mcp` from a local listener and points `MOKLY_BROWSER` at a fake
browser that stops in Chromium's sandbox and answers without it. It expects
the tool error of the picture, exit 0, and the warning that the browser runs
without the sandbox as the only line on standard error. Each exit has a hang
guard of 10 seconds.

[`mcp_command/nonblocking_streams_tests.rs`](./mcp_command/nonblocking_streams_tests.rs)
holds one more `mokly mcp` case. It gives the server nonblocking pipes as
standard input and standard output, and expects the `initialize` and `ping`
answers. The test keeps a clone of each end that the child gets. The flag
belongs to the shared pipe end, so the clones show that the child cleared
`O_NONBLOCK`. The test then closes standard input, and expects exit 0 and an
empty standard error.

[`command_streams/blocking_warning_tests.rs`](./command_streams/blocking_warning_tests.rs)
runs only on Unix. It sets the `stream-flags` value of
`MOKLY_TEST_STATIC_FAULTS`, so each flag call of the blocking step fails with
`EPERM`. It checks that `--version` and `build --help` write their stdout, no
stderr, and status 0. It checks that `serve --strict` writes the three warnings
and then its `cli-invalid` line, with status 1. It checks that a Connect runner
helper writes the three warnings before its own error.

Each process test that starts Serve gives its child a temporary home through
`Cache` in [`process_support/cache.rs`](./process_support/cache.rs). It sets
`HOME`, `XDG_CACHE_HOME`, and `LOCALAPPDATA` on the child command only, outside
the fixture repository. So the render store and the other Mokly caches stay out
of the host cache and out of the watched catalogue on macOS, Linux, and
Windows. The test keeps that owner alive until the child stops. These tests
keep their exact output checks. A plain Serve start that fails before it
listens writes no stdout. On success, the listening line comes first.
[`process_support/html.rs`](./process_support/html.rs) holds the shared HTML
fixture writes and the complete native-process shutdown.

[`serve_process/json_tests.rs`](./serve_process/json_tests.rs) checks Serve's
JSON state lines, program exit status, and plain diagnostics on stderr.
[`serve_build_state_tests.rs`](./serve_build_state_tests.rs) runs watched JSON
Serve and reads its build state after a good rebuild, a failed rebuild, and a
repair, and checks each failure's text against the line on stderr. A second
test sets a long `watch.debounceMs`. It checks the waiting state on the route
and the rebuild line from `list_entries`.
The [MCP test](./serve_build_state/mcp_tests.rs) starts `mokly mcp` against
watched Serve. It calls `build_errors` before an edit, after a failed rebuild,
and after the repair. It checks that the diagnostic matches the line that
Serve printed and that `list_entries` ends with the rebuild line for the
failure.
[`serve_process/program_lookup_tests.rs`](./serve_process/program_lookup_tests.rs)
checks that Serve starts no `git` that only an empty `PATH` entry reaches.

[`serve_process/lifeline_tests.rs`](./serve_process/lifeline_tests.rs) runs
JSON Serve with `MOKLY_LIFELINE=stdin`. Like the other tests of the
`serve_process_tests` binary, it runs only on Unix. One test gives Serve a
nonblocking pipe as stdin and keeps a clone of the read end. It waits for
`ready`, checks through the clone that Serve made the pipe blocking, and checks
that the catalogue index answers 200. It then drops the write end of the pipe. It checks that Serve writes
`{"state":"stopped"}`, exits with status 0, and writes no lifeline warning. The
other test keeps `/dev/null` as stdin. It checks that Serve writes the
`MOKLY_LIFELINE=stdin needs a pipe` warning once, before its listening line. It
also checks that Serve serves the index and exits with status 0 on `SIGTERM`.
[`serve_process/fixture.rs`](./serve_process/fixture.rs) removes an inherited
`MOKLY_LIFELINE` from each Serve command. Unit tests in
[`serve_lifeline_tests.rs`](../src/_tests_/serve_lifeline_tests.rs) check the
choice of the lifeline for each value and each kind of stdin. On Unix, they
check that a FIFO and a socket carry the lifeline, and that a character device
and a regular file do not. They also check the warning lines in plain and rich
mode. On Unix, two of them run the real `start` over scripted reads of a
`LifelineStdinMock`, wait for the stop request under a hang guard, and count
the reads. Bytes and interruptions read again until end-of-file, which takes
four reads. A failed read ends the watch with no further read, which takes two
reads.

The connect tests build one test binary,
[`connect_tests.rs`](./connect_tests.rs), from the modules in
[`connect/`](./connect/). The binary runs only on Unix.
[`connect/host.rs`](./connect/host.rs) starts a test host on loopback in the
test process. The host answers each exchange request and each WebSocket
upgrade with a scripted reply. After a 101 answer, it runs the host role of
`mokly-link` on the socket. [`connect/doubles.rs`](./connect/doubles.rs) holds
the pauses, the Git reader, and the idle runner of the tests that run the
command in the test process.
[`connect/serve_double.rs`](./connect/serve_double.rs) holds their fake serve.

[`connect/lifecycle_tests.rs`](./connect/lifecycle_tests.rs) runs the real
lifecycle of the command on its own thread, through
[`connect/lifecycle_fixture.rs`](./connect/lifecycle_fixture.rs). Its stop
signals come from the controlled signal source of
[`connect/signal_fixture.rs`](./connect/signal_fixture.rs). A runner double
holds the graceful stop, and its force stop of the agents waits until the test
releases it. One test sends two signals with delivery times one second apart.
It checks that the second signal starts the force stop while the graceful stop
waits, and that the command returns only after the test releases the force
stop. It also checks that the force stop ends the agent while the run folder
still exists, and that the folder is gone after the command returns. Another
test puts a file in the place of the run folder, so the deletion fails. It
checks the warning with the cause, and that the command keeps the exit status
of a refused exchange. A third test gives the lifecycle a signal source that
cannot open. It checks the `server-failed` line and status 1. It also checks
that the command sends no exchange and starts no serve, and that the run folder
is gone.

[`connect/signal_tests.rs`](./connect/signal_tests.rs) runs the same lifecycle
fixture with the helpers of
[`connect/signal_fixture.rs`](./connect/signal_fixture.rs). These helpers are a
controlled signal source that delivers the times that a test sends, a clock
that reports each read, and a runner double. That runner double blocks the
command thread, and then it holds the graceful stop. One test sends a second
signal 999 ms after the first. It checks that the command counts this signal
as a copy, so the graceful stop still closes the link with code 1000. It also
checks that the command runs the force stop of the agents on this graceful
path, while the run folder still exists. Another test gives `SystemSignals`
the reporting clock. It sends two real `SIGINT`s to
the test process, one second apart on that clock, while the command thread is
blocked. It checks that the two signals still force the stop and that the run
folder is gone.

The runner tests in [`connect/runner_tests.rs`](./connect/runner_tests.rs) run
the real composition of agent-runner with a stub `claude`. Each test writes
the stub into its own folder through [`connect/claude.rs`](./connect/claude.rs),
from [`connect/fixtures/claude.py`](./connect/fixtures/claude.py), with the
pinned version of Claude. The stub needs `python3`.
[`connect/runner_backend.rs`](./connect/runner_backend.rs) drives the runner
protocol from the test host, over the runner channel of the link.
[`connect/runner_shutdown_tests.rs`](./connect/runner_shutdown_tests.rs) stops
that composition. One of its tests holds a turn open with a stub that ignores
`SIGTERM`. It forces the stop after the goodbye, and it checks that the stub
process is gone when the command returns.
[`connect/runner_restart_shutdown_tests.rs`](./connect/runner_restart_shutdown_tests.rs)
runs that composition through a restart of the runner.

[`connect/process_tests.rs`](./connect/process_tests.rs) runs the real `mokly`
binary in a temporary Git checkout, with a stub viewer and its own temporary
home. It sends one screen request through the link to the bundled serve and
checks the allowed origin in its response. On Linux it checks the host origin
option and JSON reporter setting of the child process. The binary starts with
relative and empty entries in `PATH`, `LD_LIBRARY_PATH`, and `PYTHONPATH`. The
test reads the environment of the serve child. It checks that the child gets
only their absolute entries, and no connect code or endpoint.
[`connect/process_runner.rs`](./connect/process_runner.rs) then runs one turn.
The stub of that turn calls both helpers of the real binary, and `gh` by name
with two arguments. A fake real `gh` sits in the stub folder. It comes from
[`connect/gh.rs`](./connect/gh.rs) and
[`connect/fixtures/gh.py`](./connect/fixtures/gh.py), and it prints its
arguments and its `GH_TOKEN`, `GITHUB_TOKEN`, `GH_ENTERPRISE_TOKEN` and
`GITHUB_ENTERPRISE_TOKEN`. The test checks that Claude finds the wrapper
folder of the run folder first on its `PATH`, and then the filtered `PATH`. It
checks that `gh` gets the arguments unchanged, the token of the turn in
`GH_TOKEN`, and `NO_GITHUB_TOKEN`, a value that is no credential, in
`GH_ENTERPRISE_TOKEN`. It checks that the fake gateway gets one request from
Git and one from `gh`, each with the turn token, and that no file of the run
folder holds the GitHub token. The stub also records the fixed origin from the
`mokly` server entry. The test checks that serve answers on that origin, and
that serve refuses a `Host` that is not a loopback name. The test then stops
the binary with `SIGTERM`.
[`connect/gh_helper_tests.rs`](./connect/gh_helper_tests.rs) runs the `gh`
helper of the real binary outside a turn, with the four GitHub login variables
set and no runner variables. It checks that the fake `gh` gets
`NO_GITHUB_TOKEN` in `GH_TOKEN` and `GH_ENTERPRISE_TOKEN`, none of the
inherited values, and the arguments unchanged. It checks that the helper exits
with the status of the fake `gh`. It also checks that the helper prints one
error line and exits with status 1 when the real `gh` cannot start.
[`connect/process_gh_warning_tests.rs`](./connect/process_gh_warning_tests.rs)
runs the real binary with an absolute `PATH` entry that holds a line feed,
which the environment file of the wrapper cannot hold. It checks that the run
folder stays, that a turn finishes, that Claude gets the `PATH` of the command
with no wrapper folder, and that stderr holds the `gh helper` warning once.

[`connect/gh_wrapper_tests.rs`](./connect/gh_wrapper_tests.rs) writes the
`gh` wrapper into a temporary run folder through `SystemGhWrapper`. It checks
the exact wrapper script and `PATH` line, the private modes, and that the
writer writes nothing with no real `gh`. It also checks that the writer
refuses a `PATH` or a run folder that the environment file cannot hold.
[`connect/mcp_entry_tests.rs`](./connect/mcp_entry_tests.rs) writes the MCP
file through `SystemMcpFile`. It checks that each entry names the given
executable, and that its arguments parse, with the grammar of the binary, as
the `mcp` command.

[`connect/process_shutdown_tests.rs`](./connect/process_shutdown_tests.rs)
runs the real binary while a Claude stub that ignores `SIGTERM` holds a turn
open. The test sends `SIGHUP` and waits for the goodbye. It then waits for
`SIGNAL_COPY_WINDOW` in real time, so that the binary does not count the next
signal as a copy. It sends `SIGINT` and checks that the binary exits with
status 0, that the stub ends, that the binary reaped the stub before it
exited, and that the run folder is gone.

[`connect/lifeline_tests.rs`](./connect/lifeline_tests.rs) runs only on Linux.
It kills the real binary with `SIGKILL` and checks that serve and its sidecars
end. One test serves with the bundled CLI. The other test serves with the npm
shim as the checkout's CLI.
[`connect/lifeline_fixture.rs`](./connect/lifeline_fixture.rs) gives the
checkout a `.mockup.ts` page. The top level of the page prints a marker with
its PID and the PID of its parent. So the sidecar that loads the definitions at
startup reports itself. The checkout's `node_modules/@mokly` links to the
`node_modules/@mokly` of the workspace. In the shim test, the checkout's
`node_modules/.bin/mokly` links to an ES module in the test home. That module
runs `systemRuntime` and `runShim` of `packages/mokly/src`. It replaces only
`nativePackage`, with the test build of `mokly`. Each test waits for the ready
state of serve and for the marker, and it checks the CLI source of the ready
state. It records serve, and also the shim in the shim test. It checks that
each marked sidecar is a child of serve. It then kills the binary with
`SIGKILL` and waits until each recorded process ends, under a hang guard of 30
seconds. It fails with the names of the processes that survive.
[`connect/linux_processes.rs`](./connect/linux_processes.rs) holds
`is_child_of` and `matching_processes`, which find the processes of a checkout
in `/proc`. These tests, `process_tests.rs`, and the host process tests use
them. Its `Watched` holds a
pidfd for each process, registered with the `AsyncFd` of Tokio, so a reused PID
never takes the place of a process. It waits for the end of each process. When
it drops, it kills each process that still runs through its pidfd. These tests
need `npm ci` and the package builds of `@mokly/ui`, `@mokly/model`,
`@mokly/frame`, `@mokly/viewer`, and `@mokly/mokly`, because the sidecar and
the shim use them. This command runs every test whose name contains
`lifeline`, the Serve process tests and the unit tests included:

```bash
cargo nextest run -p mokly-cli -E 'test(lifeline)'
```

[`connect/failure_tests.rs`](./connect/failure_tests.rs) runs the real binary
into each start failure that ends `connect` before the link: `cli-invalid`,
`config-missing`, `config-invalid`, and `git-failed`. Each case starts in its
own temporary folder, with a cleared environment and its own home. One input
causes the failure of each case, and each other input is valid, so the test
does not depend on the order of the checks. `GIT_CEILING_DIRECTORIES` keeps
Git from a repository around that folder. The test checks status 1, an empty stdout,
and a stderr that holds the exact error line and no other line. The test also
checks that no code reaches stderr, and that the test host gets no request.

Each process test declares the programs its child uses. The child's `PATH`
starts with a private folder that links to those programs. Each child gets
`git`. The stderr test also gets `cat` for its fake serve. On Linux, the
lifeline tests also get `node` for the npm shim and the sidecars. With the Claude
stub, the private folder links to the interpreter that `python3` reports
through `sys.executable`, and the stub folder comes next. The child's `PATH`
has no inherited folders.
[`connect/stderr_tests.rs`](./connect/stderr_tests.rs) runs the real binary
with a shell script as the checkout's CLI. The script writes the code and the
link token on serve's stderr, also in the last line before an exit and during
the stop, and the test checks that each one reaches the output redacted. This
command runs every test whose name
contains `connect`, the unit tests under `src/` included:

```bash
cargo nextest run -p mokly-cli -E 'test(connect)'
```

[`connect/native_dependency_tests.rs`](./connect/native_dependency_tests.rs)
checks the Unix build of the binary, not the command. One test checks that
`libgit2-sys` builds its bundled libgit2. The other reads the shared libraries
of the `mokly` binary of the test build, with `readelf -d` on Linux and
`otool -L` on macOS. It runs the tool with `LC_ALL=C`, because a translated
tool prints text that the test cannot read. It fails when the tool lists no
shared library, because every dynamic binary needs a system library. It also
fails when the file name of a listed library starts with `libz.` or
`libgit2.`, so a library such as `libzstd.so.1` passes. The test needs
`readelf` or `otool`. The names of these two tests do not contain `connect`,
so the command above does not select them.

The host tests build one test binary, [`host_tests.rs`](./host_tests.rs), from
the modules in [`host/`](./host/). The binary runs only on Unix.
[`host/process_tests.rs`](./host/process_tests.rs) runs the real `mokly host`
binary through [`host/process_fixture.rs`](./host/process_fixture.rs), with a
cleared environment, its own temporary home, and only `git` on its `PATH`. The
environment asks for rich output, which the command must not use. One test
runs the binary in a temporary Git checkout with a stub viewer until stdin
closes. It checks the `hello`, `serve` and `branch` lines, the loopback URL of
the ready line, and the allowed origin header of a response from serve. It
checks that the state folder exists, and that a `start-serve` request gets its
answer. It then closes stdin and checks the `goodbye` line, the end of stdout,
and status 0. On Linux, the test starts the binary with a relative and an
empty `PATH` entry, a `LD_LIBRARY_PATH` with no absolute entry, and a mixed
`PYTHONPATH`. It checks that the serve child gets only the absolute entries.
The checkout has no remote, so the Changes comparison of serve writes a
`[mokly/git-failed]` line on stderr. On Linux, the test waits for that line
and kills serve with `SIGKILL` through its pidfd. It checks the exact line
`{"type":"serve","state":"failed","retryInSeconds":1,"message":null}`. Then
it checks the `start-serve` answer, the `starting` and `ready` lines of the
restarted serve, and the environment of the new serve child. At the end, it
checks that no serve process is left. A second test makes the `--state` path
an existing file. It checks that the first stderr line is the state folder
warning, then checks the `hello`, `starting`, `branch`, and `ready` lines, and
status 0 after stdin closes. The third test runs each failure before `hello`:
`git-failed` outside a work tree, with a `core.worktree` that points
outside the checkout, and with no commit, then `config-missing`,
`config-invalid`, and `cli-invalid` for a relative
`--state`. Each case checks status 1, an empty stdout, and one plain line on
stderr. [`process_support/checkout.rs`](./process_support/checkout.rs) holds
the Git helpers `git`, `init`, and `commit`, and `write_viewer`, which writes
the stub viewer. The connect tests and the host tests share it.

[`host/nonblocking_streams_tests.rs`](./host/nonblocking_streams_tests.rs)
gives `mokly host` nonblocking pipes as standard input, output and error. After
`hello`, it sends a `start-serve` request with an `id` of 300,000 bytes, so the
request and the answer are both larger than a pipe buffer. It expects the
whole answer of 300,053 bytes. Kept clones of the three ends that the child
gets show that the three ends are blocking. The test then closes standard
input, and checks the `goodbye` line, the end of stdout, and status 0.
[`process_support/nonblocking_pipe.rs`](./process_support/nonblocking_pipe.rs)
holds `set_nonblocking` and `assert_blocking`, which the `mcp`, the `host` and
the Serve lifeline process tests share.

[`host/full_output_tests.rs`](./host/full_output_tests.rs) fills the standard
output and standard error pipes of `mokly host` before the start, and reads
neither pipe while the host runs. A first write of 64 KiB lets a macOS pipe
grow to its largest size. The `--state` path is an existing file, so the host
also has a warning for standard error. The test closes standard input. It
expects status 0 within `HANG_GUARD` before it reads either pipe. Then it
checks that each pipe holds only the fill bytes, so a pipe that had room fails
the test.

Unit tests in
[`standard_streams_tests.rs`](../src/_tests_/standard_streams_tests.rs) drive
the startup step of every command through `StatusFlagsMock`. They check that
only a nonblocking descriptor gets a set, and that the set clears only
`O_NONBLOCK` and keeps the other flags. They check that `EBADF` gives no
warning. They also check that a failed get or set gives the exact warning line
and that the loop goes on, in the order input, output, error. The step returns
the lines and writes none.

Unit tests under [`src/host/_tests_/`](../src/host/_tests_/) check the exact
JSON of each line: `stopped` with no `message`, `failed` with a message or
null, and the `invalid-request` and `unknown-request` answers. They check which
request lines get an answer and with which code. A lone surrogate escape in an
unknown member name keeps the answer, for an unknown `type` and for
`start-serve`. A raw control character in a member name gives no answer. They
also check that `Lines` writes no
repeated state, no line after `goodbye`, and the next line after a failed
write. Their run tests drive the serve states through a fake serve. They check
that `start-serve` starts serve only during the wait after a `failed` or a
`stopped` line, that the answer comes before the new `starting` line, that a
readable unknown `type` gets `unknown-request`, that `goodbye` comes before
serve stops, and that a forced stop does not wait for serve.
[`run_output_tests.rs`](../src/host/_tests_/run_output_tests.rs) blocks the
stdout writer. `host_ends_while_stdout_writer_is_blocked` checks that the run
stops serve and returns 0 while the writer is blocked. After the release, it
checks that the lines arrive in order, that `ready` replaced the waiting
`starting` line, and that `goodbye` comes last.
`host_answer_budget_shuts_down_while_stdout_is_blocked` sends 17 answers of
about 1 MB while the writer is blocked. It checks that stderr stays empty
before the limit, and that the 17th answer requests the stop. It checks that
all 17 answers and then `goodbye` arrive after the release, and that stderr
holds the answer limit warning once.
[`run_launch_tests.rs`](../src/host/_tests_/run_launch_tests.rs) fails the
launch of serve with a reason that holds a secret, control characters, and
more than 64 KiB. It checks that the `failed` line holds the redacted and
escaped reason, cut to 65,535 bytes between UTF-8 characters, and that the
`could not start` warning keeps the whole redacted reason.
[`stdout_tests.rs`](../src/host/_tests_/stdout_tests.rs) checks that a new
`serve` or `branch` line replaces the waiting line of its type and goes after
the waiting answers. It also checks that 16 MiB of waiting answers, LF
included, is still in the limit, that one more answer passes it, and that a
line that the writer has taken no longer counts.
[`stderr_tests.rs`](../src/host/_tests_/stderr_tests.rs) blocks the stderr
writer. It checks that text at the 1 MiB limit stays, that the warning counts
each dropped line, also text with no LF, and that the warning comes before the
next text. It also checks that the singular warning comes alone when no text
waits.
[`input_tests.rs`](../src/host/_tests_/input_tests.rs) checks that a request
line of exactly 1 MiB stays whole, that a longer line gets one warning and no
request, that the next request still arrives, and that a final line with no
LF is no request. It also checks that the reader reads again after an
interrupted read.
[`stop_tests.rs`](../src/connect/_tests_/stop_tests.rs) gives a stop a fake
clock. It checks that a stop request before any signal counts as the first
signal: a signal 999 ms later is a copy, and a signal 1,000 ms later forces
the stop.
[`run_branch_tests.rs`](../src/host/_tests_/run_branch_tests.rs) controls
each pause of the branch poll. It checks that a changed branch gives a new
`branch` line. It also checks that a branch name that the wire cannot carry
gives `null` and no stderr line.
[`entry_host_tests.rs`](../src/_tests_/entry_host_tests.rs) blocks the
terminal. It checks that host stderr text returns at once. After the release,
it checks that the text arrives in order.
[`host_grammar_tests.rs`](../src/_tests_/host_grammar_tests.rs) checks the
required options, a relative state, an invalid origin, and the option forms
of `--state` and `--config`. It also checks the `host --help` snapshot, that
`host` still accepts `--debug-timings`, and that the top-level help does not
list `host`.
[`diagnostics_tests.rs`](../src/connect/serve/_tests_/diagnostics_tests.rs)
checks the last redacted error block of serve's stderr and its 64 KiB bound.
In [`report_tests.rs`](../src/connect/serve/_tests_/report_tests.rs),
`connect_json_report_records_the_outcome_after_draining` reads serve reports
with `read_ready` and then `drain`. It checks the outcome `Failed` after a
`failed` line, `KnownState` after `listening` and `ready`, and `NoState` after
plain text and an unknown state.
`connect_json_report_retains_a_split_failure_when_read_ready_is_dropped` drops
a pending `read_ready` in the middle of a `failed` line. It checks that `drain`
completes that line and records `Failed`.
[`launch_tests.rs`](../src/connect/serve/_tests_/launch_tests.rs) holds
`connect_serve_exit_keeps_only_an_attributed_error`. It checks that a failed
exit keeps its error block for `Failed` and `NoState`, and has no error for
`KnownState`.
[`supervisor_fixture.rs`](../src/connect/serve/_tests_/supervisor_fixture.rs)
holds the fake serve and pauses of the supervisor tests. This command runs
every test whose name contains `host`, also some connect and Serve tests whose
names contain the word:

```bash
cargo nextest run -p mokly-cli -E 'test(host)'
```

A test that publishes only to reach the upload step uses
`rejecting_endpoint()` in [`publish_support`](./publish_support/mod.rs). Its
loopback receiver answers each request with 404, which is not retryable, so the
publish fails at once with `upload-failed` and spends no retries or backoff.

On Linux, [`publish_roots_tests.rs`](./publish_roots_tests.rs) runs
`SystemDirectories::host()` in a child process for each `TMPDIR` case.
The child checks the selected roots and exits.

A test whose cases start independent `mokly` processes runs them through
`each()` in [`process_support/parallel.rs`](./process_support/parallel.rs).
It runs at most one case for each available core at a time, on a thread named
after the case. A failed case does not stop the other cases, and the test then
fails with the names of the failed cases. Each case builds its own fixture.
Parallel cases never share a Git checkout, because Git can rewrite
`.git/index` during a read such as `git status`.

Some `mokly-cli` Rust tests use debug-only hooks, such as the allocator probe
and `MOKLY_TEST_STATIC_COLUMNS`, so they need the dev profile and fail under
`cargo test --release`.

The hanging-render test of
[`changes_javascript_tests.rs`](./changes_javascript_tests.rs) sets
`MOKLY_TEST_SIDECAR_RENDER_TIMEOUT_MS` to 1,000 ms. A debug binary passes it
to `Pool::with_test_render_deadline`, which replaces the deadline of render
calls only. The test also sets `MOKLY_SIDECAR_TIMEOUT_MS` to 10,000 ms, so the
sidecar start and the bundle calls keep a 10-second deadline. Release builds
compile no read of the variable.

```bash
cargo test -p mokly-cli
cargo test -p mokly-cli --features design-matrix --test design_attribution_tests
cargo test -p mokly-cli --test design_behaviour_tests
cargo test -p mokly-cli --test serve_terminal_tests
cargo test -p mokly-cli --test allocator_tests
cargo clippy -p mokly-cli --all-targets -- -D warnings
```

[Static build recovery](../../../docs/protocol/mokly-export-recovery.md) tests
are Node tests under the repository `tests/` folder.
They start the debug binary through
[`tests/helpers/static_publication.ts`](../../../tests/helpers/static_publication.ts)
and set faults through
[`tests/helpers/static_faults.ts`](../../../tests/helpers/static_faults.ts):

- [`static_recovery_process.test.ts`](../../../tests/static_recovery_process.test.ts)
  injects filesystem failures.
- [`static_recovery_signals.test.ts`](../../../tests/static_recovery_signals.test.ts)
  sends `SIGINT` at signal gates.
- [`static_recovery_paths.test.ts`](../../../tests/static_recovery_paths.test.ts)
  checks the printed recovery paths.
- [`static_signal_readiness.test.ts`](../../../tests/static_signal_readiness.test.ts)
  checks the readiness markers and the abort regression.
- [`static_fault_seam.test.ts`](../../../tests/static_fault_seam.test.ts) holds
  the compiler probe and the signal-session probe.

```bash
npm test -- tests/static_recovery_signals.test.ts
```

These tests use the [debug fault adapters](../src/test_faults/mod.rs).
`MOKLY_TEST_STATIC_FAULTS` selects injected filesystem failures or signal gates.

The `allocator` value of `MOKLY_TEST_STATIC_FAULTS` runs the allocator probe of
[`allocator_probe.rs`](../src/test_faults/allocator_probe.rs) instead of the
command. The probe prints `allocator-purge-delay` and the purge delay that
mimalloc reports at startup. It then calls `MimallocPurgeDelay`, the
implementation that Serve calls after its first ready Changes. It prints
`allocator-purge-delay-after-changes` and the delay after that call, and the
binary exits. The Rust test `allocator_tests.rs` checks both lines with and
without `MIMALLOC_PURGE_DELAY`. A unit test in
[`serve_changes_tests.rs`](../src/_tests_/serve_changes_tests.rs) checks that
only a ready Changes result calls `PurgeDelay`.

On Linux, the `allocator-huge-pages` value of `MOKLY_TEST_STATIC_FAULTS` runs
the THP probe instead of the command. The probe prints
`allocator-huge-pages-disabled` and the process flag from `PR_GET_THP_DISABLE`,
then exits with success. [`allocator_tests.rs`](./allocator_tests.rs) checks
that the flag is `1` by default and `0` with `MIMALLOC_ALLOW_THP=1`.

The optional `MOKLY_TEST_STATIC_READY`, `MOKLY_TEST_STATIC_EVENTS`,
`MOKLY_TEST_STATIC_PREVIOUS`, and `MOKLY_TEST_STATIC_COLUMNS` values provide
isolated test paths and terminal width. Release builds compile none of these
adapters or hooks. The compiler probe checks only that the fault module erases
itself without debug assertions and cannot be referenced in that mode. It does
not inspect a packed release binary. The signal-session probe creates and drops
both build and publish signal handlers. Normal source and output operations
still use their injected trait boundaries.
Asset recovery tests set the terminal width from the temporary path length.
This keeps the asserted filename visible when the host uses a long temporary root.
Each recovery signal case owns one fault, fixture, and hang guard. It waits for
the complete readiness marker before sending SIGINT. Test cancellation closes
the watcher, kills the fixture's process group, waits for the inherited output
pipes to close, and removes its output. On Unix the abort regression waits for
the complete native gate marker before cancellation, so the shim has started
the held native process. The regression combines local cancellation with the
test signal and closes the marker watcher before fixture removal. Windows
retains the immediate-abort check and uses `taskkill /T /F` for cleanup.
