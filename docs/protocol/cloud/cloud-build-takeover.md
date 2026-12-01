# Cloud Build Takeover

This sub-contract of [Cloud build runner](./cloud-build-runner.md) defines the
publish supervisor and the poll loop that reads its files. It also defines the
resume of a publish step and the stop without a kill. Together they let
another worker continue an attempt whose worker stopped.
[Worker stop and takeover](./cloud-build-lifecycle.md#worker-stop-and-takeover)
defines when a worker hands off or takes over an attempt. `R` is the worktree,
as [Steps](./cloud-build-runner.md#steps) defines.

## Supervisor

The publish command runs under a supervisor in the sandbox. The supervisor
does not depend on the connection of the worker, so the command keeps running
when its worker stops.

Before the publish command, the runner writes the supervisor, a Node program,
into the sandbox with `write_file`. Before it dispatches the launcher through
`run_process`, the worker records launch intent under the live lease. The
launcher gets the argv, the cwd and the environment of the
publish command, as [Steps](./cloud-build-runner.md#steps) defines. It starts
the supervisor in a new session, with its standard streams on `/dev/null`, and
exits. The supervisor runs the publish command with that exact argv, cwd and
environment. No step uses a shell. The upload token reaches the sandbox only
in the environments of the launcher, the supervisor and the publish command.

The supervisor writes its files to a directory that is named for the attempt
operation ID:

- the stdout of the publish command,
- the stderr of the publish command,
- a heartbeat, whose first record confirms readiness and which the supervisor renews while it runs,
- the exit status, which the supervisor writes once, after the command ends.

The exit status is the exit code, or a record that the command ended without
one. The supervisor writes it only after both output files hold all output of
the command. The directory is outside R, so the
[clean checkout](./cloud-build-runner.md#steps) check never sees it.

Decision: the supervisor keeps the output and the exit status in files
(decided 2026-12-01). Rejected: a worker that connects again to the E2B
process. E2B drops the output written while no client is connected. It also
forgets the exit status of a process that ends then.

A resumed run writes no `$` line and no line about the takeover, because
[product copy](./product-copy.md#minimum-necessary-copy) does not narrate
fallback behaviour.

## Poll Loop

The runner reads the output of the publish command from the supervisor files,
not from a process stream. About once a second, it reads the new bytes of
each output file with `read_file`, from the offset where its last read ended.
It also reads the heartbeat and the exit status. The first worker and a worker
that takes over use the same loop.

The new bytes pass through the redaction, the chunk cuts and the sink delivery
of [Output](./cloud-build-sandbox.md#output). Each chunk of publish output also
carries the position in its output file up to which the log then holds that
output. The worker records that position as the
[publish offset](./cloud-build-lifecycle.md#claims-leases-and-retries) of the
stream. A publish chunk lands only when it starts at the recorded offset of its
stream. When it does not, a worker that lost its lease detaches, and any other
worker reads on from the recorded offset. So two workers never write the same
output.

| Event                                                        | Result                                                      |
| ------------------------------------------------------------ | ----------------------------------------------------------- |
| The exit status is present                                   | The rest of both files is read, then the exit status counts |
| 60 seconds without a newer heartbeat and without exit status | `Infrastructure`                                            |
| 60 seconds without file-read progress after exit             | `Infrastructure`                                            |
| An output file passes 64 MiB                                 | `OutputOverflow`                                            |
| The attempt deadline before exit is known                    | `TimedOut` with the deadline budget                         |
| A sink failure or a stalled delivery                         | `Infrastructure`                                            |

An exit status counts as the exit status of a streamed process does. Exit
code 0 completes the step, and every other status fails it. The publish
command has no idle budget. A failed read does not end the step by itself.
Before exit, the heartbeat rule applies even if launch intent has just been
recorded and no heartbeat has appeared. After exit, the read-progress limit
bounds the final drain and the whole-stderr scan. It also bounds a read that
hangs. A forced stop uses the safe output rule in
[Output](./cloud-build-sandbox.md#output).

## Resume

The runner can resume the publish step of an attempt in its existing sandbox.
A resume names the build, the attempt operation ID, the deadline, the sandbox
provider reference and the recorded offset of each output file. It carries no
token and starts no process. It runs the poll loop from the recorded offsets
and returns the outcomes of a normal run. It counts the 60 seconds of the
heartbeat rule from its start.

A resume with no time left checks for an exit record first. With an exit
record it applies the normal drain and outcome rules. Otherwise it returns
`TimedOut` with the deadline budget. If the sandbox or supervisor is gone
during polling, the heartbeat or read-progress limit ends it as `Infrastructure`.

A resumed run knows neither token value. Redaction by token format keeps both
tokens out of its log, as [Output](./cloud-build-sandbox.md#output) defines.

The [CLI failure code](./cloud-build-runner.md#cli-failure-codes) comes from
the whole stderr file of the publish command, also after a resume. So a
takeover does not lose the code of an error line that the earlier worker
already logged. The resumed run does not log that line again.

## Stop Without A Kill

A worker stops a run or a resume in one of two ways:

- It drops it. Before launch intent, the runner starts sandbox cleanup. From
  the intent write onward, dropping the run keeps the sandbox.
- It detaches it. The runner stops the poll loop, finishes the log writes that
  it already started, and writes nothing more. The sandbox, the supervisor and
  the publish command keep running.

On shutdown during publish preparation, the runner finishes its probes and
launch, then observes the detach request. On lease loss before dispatch it
stops instead. A worker detaches for the hand-off
in [Worker stop and takeover](./cloud-build-lifecycle.md#worker-stop-and-takeover)
and for the lease loss in the
[lease rules](./cloud-build-lifecycle.md#claims-leases-and-retries). In every
other case, it drops the run. The worker can destroy a retained sandbox only
after its finalization commits or a lease-loss read confirms that the row no
longer runs the attempt operation.

## Verification

Runner unit tests drive the supervised publish, the poll loop and the resume
through the capability mocks. No unit test contacts E2B. The tests cover:

- the supervisor and launcher requests,
- each read and offset, and failed reads,
- every result of the poll loop, the output caps included,
- the CLI code after a resume, and a resume after the deadline,
- a detach that neither ends the process nor destroys the sandbox.
