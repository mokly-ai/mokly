# Cloud Build Sandbox

This sub-contract of [Cloud build runner](./cloud-build-runner.md) defines the
one-shot sandbox of each attempt, the output stream of its processes and the
reconciliation of sandboxes that outlive their attempt. The runner defines the
request, the outcomes, the steps and the budgets. The
[template contract](./cloud-build-template.md) defines the template and its
[swap file](./cloud-build-template.md#swap).

## Sandbox

Each attempt creates one sandbox with `create_sandbox`: `sandbox_id` is the
build ID, `operation_id` the attempt operation ID, `owner` the project ID with
no agent, `consumer` `SandboxConsumer::Runtime`, `deployment_id`
`MKC_E2B_DEPLOYMENT_ID`, `profile` `build`, `network`
`SandboxNetworkPolicy::Open` and `lifetime` `SandboxLifetime::OneShot` for the
remaining attempt budget plus 120 seconds, at most 3600. The `build` profile
uses `MKC_E2B_BUILD_TEMPLATE`, public egress, and denies
`240.0.0.0/4`, `64:ff9b::/96` and `ff00::/8` plus every `MKC_E2B_DENIED_DESTINATIONS`
entry, on top of the adapter's private, loopback, link-local (including
metadata) and multicast list. It lists no IPv4-mapped IPv6 range: the adapter
canonicalizes those to IPv4, so `::ffff:0:0/96` would deny all IPv4 egress,
and the IPv4 entries already cover mapped destinations.
It also lists no `0.0.0.0/8` range (decided 2026-11-24). E2B rejects every
denied range that starts at `0.0.0.0`, except `0.0.0.0/0`, so a create that
lists one fails. So no deny rule covers `0.0.0.1` to `0.255.255.255`: E2B's
own default deny list leaves the range out too, because its firewall cannot
encode it. Whether a build can reach an address in the range depends on
routing outside the sandbox. The rejected alternative was 22 narrower ranges
that cover `0.0.0.1` to `0.255.255.255`.
The pinned adapter's built-in multicast rule covers IPv4 only; the build
profile adds `ff00::/8` for IPv6. `mkc-build-sandbox::policy::denied_destinations`
returns the profile rules as canonical, sorted, unique IPs and CIDRs. The
composition root passes them to the backend's public-egress `build` profile;
the create request selects that profile rather than carrying a deny list.

An unavailable create is ambiguous: the runner calls only
`recover_sandbox_create` with the same request, and `None` ends the attempt as
`Infrastructure`. Before publish launch intent, the runner destroys a known
sandbox when the run ends or drops. A dropped ambiguous create starts
recover-only cleanup. On clean stop the worker can retain a recorded sandbox
and destroy it after the requeue commits. From the intent write onward, an
outcome or a drop keeps the sandbox. The worker can destroy it after
finalization commits or after a lease-loss read confirms that the row no
longer runs that attempt.
Otherwise the [takeover](./cloud-build-takeover.md#stop-without-a-kill) or
reconciliation path owns it. Resume uses the existing sandbox of the same attempt.
Cleanup has a 120-second bound. The one-shot lifetime is the backstop.
If destruction after an outcome fails or times out, the runner logs a warning
with only the build ID, attempt operation ID and safe failure fact. It keeps
the decided outcome and excludes provider error text and identifiers from
the warning. Reconciliation and the one-shot lifetime remove the sandbox.

## Output

The output of the publish command comes from its
[supervisor files](./cloud-build-takeover.md#poll-loop). Every rule of this
section applies to that output as to a stream.
The runner drains every stream promptly into an in-memory buffer per stream
and hands chunks to the sink off the reading task, so persistence never
stalls the stream. The runner replaces each token value with `[redacted]`
before any chunk leaves the buffer. It holds back
only trailing bytes that could continue a token. This catches matches split
across reads. A newline or carriage return ends a candidate, so redaction
does not delay a line that ends with either character.

It also matches the upload token format, `mkb_` followed by 64 lowercase hex
digits, and the GitHub installation token format, `ghs_` followed by letters,
digits, dots, underscores, or hyphens. A resumed run redacts both formats.

Decision: hold only a possible token start. Rejected: holding the last
(longest token length − 1) bytes, because the newest line then shows late and
cut short.

Once a second has passed or the buffer holds 64 KiB, the runner cuts after the
last newline within the first 64 KiB, or at the limit when there is no such
newline. At a limit cut it moves back at most three bytes, only when the suffix
before the cut is a valid prefix of a UTF-8 sequence that the bytes after the
cut could complete. Otherwise it cuts at the limit. Every cut makes progress
while eligible bytes remain. One timer tick cuts one partial chunk; remaining
bytes below the size limit wait for the next tick or stream end. An incomplete
UTF-8 prefix waits for the next event, even at a timer cut.
A verified end drains completely, including an incomplete UTF-8 sequence.
A forced stop emits only classified bytes and discards incomplete token
candidates and held-back value prefixes. Detach leaves uncommitted bytes for
the next worker to read. No chunk exceeds 64 KiB. Apart from token redaction,
invalid bytes reach the log unchanged; the API's display decoder replaces
them. Chunks carry the attempt, step and stream
(`stdout`, `stderr` or `system`).
Queued output is bounded by the per-stream caps. Streamed processes have one
extra second after their budget to deliver final chunks. Supervised publish
uses the [poll loop's delivery grace](./cloud-build-takeover.md#poll-loop).
Stalled delivery is `Infrastructure`. A streamed process starts only while
the attempt has time remaining.

`system` lines are the runner's own: `$ <argv>` before each process, and
`exit <code>`, `no output for <n> minutes` or `stopped at the time limit` after
it. The lines of the supervised publish command show that command, not its
launcher. For display only, the executable and each argument stay unquoted when
nonempty and made only of `A-Za-z0-9@%+=:,./_-`. Otherwise they use single
quotes; an empty value is `''`, and an apostrophe becomes `'\''` inside the
quoted value. This is the selection rule of Python's `shlex.quote`, with the
existing single-quote escaping. For example, `$ git init --quiet
/workspace/repo` and `$ git config --local credential.helper 'store
--file=/home/user/.mokly-git-credentials'`. System lines never contain a token.
Persistence, caps and reads are in the [build API](./cloud-build-api.md#listbuildlog).

## Reconciliation

Every five minutes the worker calls `list_managed_sandboxes` for
`MKC_E2B_DEPLOYMENT_ID` and destroys each listed sandbox whose `sandbox_id` is
not a `running` build, whose `operation_id` is not that build's
`attempt_operation_id`, or whose identifiers are missing. The deployment ID
is exclusive to builds, so no other consumer's sandbox is listed. Destroy
failures retry on the next pass; the lifetime bounds any leak.

## Verification

The runner's unit tests also cover the exact create request and final deny
list; destruction before intent and retention for takeover; outcome preservation and safe
warnings after a destroy failure; redaction of values and formats across
event boundaries; chunk cutting;
backpressure; and display quoting. Chunk regressions prove progress through
invalid UTF-8 runs longer than 64 KiB, complete final draining and the chunk
size cap.
