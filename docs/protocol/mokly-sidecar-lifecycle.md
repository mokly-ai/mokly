# Sidecar Cancellation And Timeouts

Status: On Linux and macOS, a child process that started its own session can survive the clean exit of its sidecar, until the detached child item (`plans/follow-ups/detached-child-survives-clean-sidecar-exit.md`) decides how Mokly ends it.

The [sidecar protocol](./mokly-sidecar.md) owns process and transport lifetimes.

## Cancellation And Timeouts

Deadlines are 120 seconds for `bundle`, `describe`, and `readStorybook`, 60
seconds for `processCss` and `transformViteCss`, and 30 seconds for every
other request.
`MOKLY_SIDECAR_TIMEOUT_MS` replaces every deadline. The CLI reads it once and validates a positive
64-bit integer before command work. An invalid value fails `cli-invalid`
with the accepted range. When a deadline passes, the binary kills that
sidecar, retries the request once on a fresh sidecar, and then fails with
`render-timeout`. A cancelled command sends `shutdown` to every sidecar and
kills any that survives the grace period. Build follows the
[terminal cancellation rule](./mokly-terminal-errors.md#plain-compatibility).
Render labels split the last `#` as `{module} export {name}`.

Forced termination adds no graceful period for consumer code. The standard
error of an exited sidecar is still forwarded until the shared deadline, also
for a sidecar that cancellation already killed. A process tree that still runs
at the deadline is killed. Diagnostics are forwarded in pieces of at most
64 KiB of input, split at UTF-8 boundaries. A terminating newline does not
bypass this bound.

Shutdown, cancellation, and forced termination also stop a
[return pass](./mokly-sidecar-root-scheduling.md#background-return) and its
[warm-up](./mokly-sidecar-return-warmup.md). After a stop starts, the pass
starts no process and gives no process back to the pool, and the warm-up sends
no further call. The stop ends a process that the pass or the warm-up holds, as
it ends every other sidecar. A process that the stop ends is not a failed step
of the pass, so Serve reports no crash for it. A process that crashed by itself
before the stop reached it is still a failed step, and Serve reports it with
its standard error. On Windows, a crash with exit code 1 in the moment of the
stop can count as an end by the stop, because a killed process has the same
code.

A forced termination can follow another stop, such as the second interrupt of
a build. It also reaches the sidecars whose request or planned end finished
during the first stop, and their child processes.

## Planned Ends

The core ends a sidecar on purpose in three cases besides a stop: after a
build releases its idle sidecars, when a recycle rule retires a sidecar, and
when a slot changes its source root. A release and a recycle send `shutdown`
and give a grace period of 2 seconds. One such period covers all sidecars of a
release. A change of root kills the sidecar at once.

The slot of that sidecar stays in use until the core confirms the exit. So a
new sidecar never runs beside the old one, and a request that waits for the
slot waits for that exit too. Until the exit, a cancellation and a forced
termination also kill the sidecar and its child processes. After the exit, the
core kills each child process that the sidecar left, and then the slot goes
on. A failure of that last kill does not change the result of the end.

When the core cannot confirm the exit, it takes the slot out of use for the
life of the pool and keeps the sidecar under the stop rules above. The other
slots go on. When no usable slot remains, the pool stops, and later sidecar
requests fail as after a cancellation. A request whose live PostCSS context
belongs to that slot fails with `sidecar-unavailable`. After a release or a
recycle, the core reports the unconfirmed exit once on stderr, as a sidecar
diagnostic with the error text. The finished request of a recycle still
returns its result. After a change of root, the request that needed the new
root fails with that error.

Decision: each planned end keeps its slot in use until the exit. Rejected: a
free slot after the signal alone, because a stop then no longer reaches the old
process, and the old and the new process can run together beyond the pool size.

## Closed Parent Pipes

A closed parent output pipe or IPC channel ends the sidecar or PostCSS child
with exit code 0. Late response, operation-count, and diagnostic writes emit
no crash stack or extra diagnostic. Other output errors remain failures.
