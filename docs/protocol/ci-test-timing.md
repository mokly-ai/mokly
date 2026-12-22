# CI Test Timing

Required tests check correctness without depending on machine speed. This
contract applies to every Node test file that the viewer suite discovers under
`tests/`, `packages/viewer/tests/`, `packages/ui/tests/`,
`packages/model/tests/`, and `packages/frame/tests/`, to the Node test files
under `packages/app/scripts/`, and to the browser specs under `tests/browser/`.
Rust tests under `crates/` and `xtask/` follow the same assertion rule. Their
test runner is their hang guard, locally and in CI. Rust doc tests, which the
runner does not run, keep the job timeout of the
[CI workflow contract](./ci-workflow.md#job-execution) as their hang guard. It
supplements [CI suite evidence](./ci-suite-evidence.md).

## Assertion Rule

Tests must not assert elapsed wall-clock time as an upper or lower bound. The
shared `deterministic-tests` skill gives the evidence methods that replace such
assertions and the allowed clock uses. This page holds the repository's values.

Waiting for the `Mokly listening at` line of `mokly serve`, or for a frame's
`ready` reply, is an expected-state wait. Its test-supplied allowance must
allow at least 10 seconds.

A test that starts a Mokly Cloud server process waits for the start line of
the process. A start line is the one line in which the process reports that it
can answer. The test waits up to the start allowance of 60 seconds for each
start. Every test uses the same allowance. The wait ends at once when the
process exits. A start that passes the allowance fails the test. The failure
names the allowance and keeps the output of the process.

The rule applies to each server that reports a start line, so a new server
needs no new entry here. The API and the catalogue server report their
address.

Decision: one start allowance for every server start of the tests, from one
shared value. A test starts at most three server processes, so at the full
allowance its starts take at most 180 seconds. On 2026-12-01 a computer with
about 7 GB of memory ran six of these tests with one test thread and a
60-second wait. All six passed, and the slowest took 68 seconds, its starts
included. So 180 seconds of starts and those 68 seconds stay below 250
seconds, under the 300-second limit of the Rust test runner. At an allowance
of 80 seconds, three starts and those 68 seconds pass 300 seconds.

A deadline in each test was rejected, because a new start then copied a short
deadline. On that computer, server starts failed with 15-second deadlines, also
with one test thread. The test-runner limit alone was rejected, because a hung
start then fails only at 300 seconds, with no output of the process.

## Hang Guards And Budgets

A test-runner timeout is a hang guard for the whole test. It allows at least
three times the test's typical duration. CI job timeouts follow the same rule
for the whole job, including setup and builds. The
[CI workflow graph](./ci-workflow.md#job-execution) sets them.

The Rust test runner stops and fails each test that runs for 300 seconds. On
2026-11-30 the slowest Rust test took 39 seconds on the CI runners and 58
seconds on a loaded local machine. Decision: one limit for every Rust test,
enforced by the test runner. The CI job timeout alone was rejected, because a
stalled test then held its job for up to two hours and a local run had no
limit. Per-test waits alone were rejected, because a hang can come from any
wait.

The React large-fixture watch journey stays one combined test with a
300,000 ms runner timeout. One test per edit kind was rejected, because the
combined journey proves that one Serve process handles the three React edits
in order.

The two journeys of `tests/browser/serve_removed_evidence.spec.ts` use
`test.slow()`, a 180,000 ms runner timeout. On a loaded 4-CPU machine the
longer one takes about 23 seconds, and one Serve process carries each journey
through its base moves and edits. Shorter tests were rejected, because each
one would start its own Serve and repeat the base moves.

The dev profile builds the hash crates and the hot dependencies of a render
optimised, and every other crate without optimisation. The hot dependencies
stand in `.cargo/config.toml`, because the
[Rust build cache](./ci-verification-security.md#rust-build-cache) of CI hashes
that file into its key. On a 4-CPU machine they cut the CPU time of a strict
build of the root catalogue by about 40 percent and add about 25 seconds to a
clean debug build of `mokly`. Optimising every dependency was rejected, because it triples the time
of that clean build and renders no faster. Optimising the hot `mokly-*` crates
was rejected, because CI compiles them in every job.

Full catalogue setup uses a 600,000 ms budget. Isolated catalogue setup uses a
180,000 ms budget. Their test bodies keep the normal 60,000 ms timeout.
Fixture phase reporting follows [CI suite evidence](./ci-suite-evidence.md).

## Duration Reporting

Required tests report durations only as text, through
`tests/helpers/durations.ts`, in `context.diagnostic` or a Playwright
annotation. A reported duration must never be a failure condition. That helper
is the only test module that subtracts clock reads.

## Benchmark Boundary

Opt-in benchmarks outside the test directories are outside the assertion rule.
They can enforce millisecond thresholds. The
[diagnostics contract](./mokly-timings.md#budgets) owns the large-catalogue
budgets and their thresholds.

## ESLint Guard

ESLint rejects three elapsed-time patterns in every JavaScript and TypeScript
file under `tests/`, `packages/viewer/tests/`, `packages/ui/tests/`,
`packages/model/tests/`, and `packages/frame/tests/`, and in every test file
(`*.test.*`) under `packages/app/scripts/`. The guard covers browser specs and
`page.evaluate` callbacks:

- A subtraction with a clock read on the left and a nonliteral operand on the
  right.
- A subtraction with a nonliteral operand on the right and a sum on the left
  that has a clock read as a direct operand, such as
  `performance.timeOrigin + performance.now() - started`.
- A clock read plus a number literal below 10,000. This pattern does not apply
  to `process.hrtime.bigint()`.

The clock reads are `performance.now()`, `Date.now()`,
`process.hrtime.bigint()`, and `new Date().getTime()` without constructor
arguments. The clock object can also be a dotted property, such as `Date` in
`globalThis.Date.now()`, `performance` in `window.performance.now()`, or
`Date` in `new globalThis.Date().getTime()`. A bracket key, an optional chain,
or a TypeScript assertion on the clock object puts the read outside the guard.
A parsed date, such as `new Date(value).getTime()`, is not a clock read.

`tests/helpers/durations.ts` is the only exempt file. Each lint message names
this page.
