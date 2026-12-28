# Catalogue Upload v3

Status: Mokly's own words still print as input, so a secret can change them, in three cases. A warning that Serve restores from its render store holds its message as input, which the restored warnings item (`plans/follow-ups/restored-warnings-lose-fixed-words.md`) owns. The bundled `serve` status line of `connect` prints Mokly's own version as input, which the bundled serve line item (`plans/follow-ups/connect-bundled-serve-line-redacts-own-version.md`) owns. Some other Mokly messages are input too, such as a wrapped adapter failure, a failed Git or base source read, a Serve error, or a build cause, which the remaining texts item (`plans/follow-ups/library-texts-still-print-as-input.md`) owns. An escaped value inside a message that prints as input, such as a quoted value in a build cause, still prints escaped before the secret match, so a secret with a control character, a quote, or a backslash can print escaped there. The remaining texts item owns it too. A match that starts in failure text that does not print still hides the line breaks and fixed copy between that text and the first printed text that it reads. The skipped lines item (`plans/follow-ups/secret-match-hides-lines-it-skips.md`) keeps them. Publish does not refuse a configuration folder below the Git root whose name is not UTF-8. It replaces the other bytes with U+FFFD, so it can read and upload another folder that has this name. The configuration folder item (`plans/follow-ups/publish-reads-another-non-utf8-configuration-folder.md`) fixes it.

## Boundary

Receivers, hosted or self-hosted, need only the published `@mokly/mokly`
package and its protocol documents and fixtures; Mokly Cloud has no private
protocol. `mokly build` is local-only. `mokly publish` builds into its own
private directory outside the repository, then runs the exchange so a receiver
stores only content it lacks. The `mokly-upload.json` envelope, the
[ownership marker](./mokly-export-ownership.md), and the Plan response each
carry their own version of the [format inventory](./mokly-format-versions.md).
Earlier receivers reject this format with 426 under the
[namespace compatibility contract](./mokly-viewer-namespace.md#compatibility-failure).
A receiver reads Changes only from the catalogue index that the Plan archive
carries, under the
[Changes count](./mokly-catalogue-changes.md#changes-count), so a summary such
as a pull request check agrees with the viewer's Changes list.

## CLI

```bash
npx mokly login
npx mokly publish
npx mokly publish --project marketing-site
npx mokly publish --endpoint https://api.mokly.ai/v1/projects/<projectId>/publications --token TOKEN
npx mokly publish --config tools/mokly.config.json --base main
npx mokly publish --no-changes --repository git.example.com/team/project
npx mokly publish --upload-concurrency 4
```

Install `@mokly/mokly` first, or use `npx --package @mokly/mokly mokly publish`.
Explicit `--endpoint` and `--token` override `MOKLY_ENDPOINT` and `MOKLY_TOKEN`.
Neither is required; empty values fail before the build. An endpoint URL must
not contain a fragment. Without an endpoint, the receiver is
`https://api.mokly.ai`. An endpoint with no query and a root path names the
receiver's origin. In this case, `publish` finds the Plan route through the
[publish-target lookup](./mokly-login.md#publish-target-lookup). An endpoint
with a query or a non-root path identifies the exact Plan URL. It must satisfy
the exchange request URL boundary. For Mokly Cloud it is
`https://api.mokly.ai/v1/projects/<projectId>/publications`. HTTPS is
recommended for remote services. The
[exchange contract](./mokly-upload-exchange.md#upload-exchange) defines the
accepted URL, exact Plan target and receiver-supplied Blob and Complete URLs.
The credential comes from `--token`, then `MOKLY_TOKEN`, then the stored login
of the receiver, as [publish credentials](./mokly-login.md#publish-credentials)
defines.

Tokens use the bearer-token grammar `[A-Za-z0-9._~+/-]+=*`. Mokly redacts
tokens in CLI output, errors and diagnostic stacks included. Response bodies,
response headers and transport exception text are not printed. The exchange
contract owns redirect, retry, timeout, expiry, accounting and cancellation
behavior. `--upload-concurrency <n>` bounds parallel Blob requests to an
integer from 1 through 32 (default 8); another value, or the option on another
command, fails as `cli-invalid`. The composite action forwards no concurrency
input.

Value options also accept `--name=value`. Use `--token=-TOKEN` for a credential
beginning with `-`, or set `MOKLY_TOKEN`. Split only at the first `=`, preserving
token padding and URL queries. Empty assigned values fail; boolean options such
as `--no-changes` reject assignments. A separate value beginning with `-`
is ambiguous and fails as a missing value; use the assigned form instead.

`publish` has no `--out` option: it builds into an output directory inside
its own private directory outside the repository. The `Mokly publish build` line of the
[terminal errors contract](./mokly-terminal-errors.md) names that output, under the
[static build contract](./mokly-export.md) and its ownership rules.

On Unix, `publish` creates the private directory with mode 0700, so that only
its owner can read it. A volume that ignores Unix modes, such as VFAT, applies
its own mode instead. The build uses exactly that directory: `publish` fails when it
is gone, and never makes another one. On Linux, when `TMPDIR`
is not set or is empty, `publish` creates the private directory in `/var/tmp`.
When it cannot create the directory there, and on Linux with a `TMPDIR`, it uses
the system temporary directory, as on every other platform: `TMPDIR` on Unix,
and otherwise the platform default, which is `/tmp` on Linux. On Linux, an
empty `TMPDIR` counts as not set. On Windows, the
system temporary directory is the result of the temporary-directory lookup of
the operating system, which follows the
[`GetTempPath2` rules](https://learn.microsoft.com/en-us/windows/win32/api/fileapi/nf-fileapi-gettemppath2w).
On a Windows without `GetTempPath2`, the lookup follows the
[`GetTempPath` rules](https://learn.microsoft.com/en-us/windows/win32/api/fileapi/nf-fileapi-gettemppathw).
Decision: stage in `/var/tmp`, the
directory for large temporary files. Rejected: the system temporary directory,
because many Linux systems keep `/tmp` in memory, so the staged output takes
memory that the build needs. Rejected: a probe for a memory file system, because
`/var/tmp` needs no probe.

`--config` uses normal discovery. Comparisons are included by default: `--base` overrides
`review.base` (default `origin/main`). `--no-changes` skips base lookup and
comparison generation, including removed entries and comparison assets and
controls. It rejects an explicit `--base`. Both modes build and validate the
catalogue. [Counted build warnings](./mokly-build-warnings.md#strict-mode) fail
the command before output installation or upload only with `--strict`. Without
it, warnings print and publication continues.
Strict mode is opt-in so recoverable authoring warnings do not block publication.

After a successful publication or an already-published response, delete exactly
the private directory created by this publication, including its site and
reservation directory. Do not follow symbolic links.
A file read of an earlier round can still run at that time, because a refresh of
the Plan does not stop a started read. Before the deletion, wait until each such
read has closed the installed output, for at most 10 seconds. Without an open
read there is no wait. The [forced exit](./mokly-terminal-errors.md#plain-compatibility)
still ends the command during the wait.
After it prints its result, publish waits for no file read, so a disk that does
not answer cannot hold the exit.
Decision: wait for the reads, because Windows cannot delete a directory that a
read holds open. A retry of a failed deletion was rejected, because a longer
read outlasts it.
If removal fails, warn with the private directory path and keep publication
successful. The receiver has already accepted it. Removing only the snapshot
would leave the reservation directory behind.

A failure or a cancellation after `publish` creates the private directory
retains that directory. Its output directory, `site`, exists once the build
installs it, and then holds the complete build. An earlier failure leaves no
`site`.

Publish requires a Git checkout with a commit even without comparisons, to
identify the uploaded revision. On Unix, with `--no-changes`, the path of the
checkout folder can hold bytes that are not UTF-8, as for `build --no-changes`. A
render that needs JavaScript or PostCSS still needs a UTF-8 path. The path of the
system temporary directory can hold such bytes for each build. The `--config` path
can hold them above the Git root, but the
[configuration path](./mokly-upload-manifest.md) below the root must be UTF-8.
Both need a direct start of the native program. The npm launcher needs UTF-8 for
these two paths, because Node gives it arguments and environment values as text.
With comparisons enabled, the base side renders
from the pinned merge base's sources under the
[comparison contract](./mokly-comparison.md#sides). `--no-changes` requires no
base history. Publish requires a clean
checkout. `headSha` names the commit whose clean checkout produced the catalogue.
Dependencies and other ignored build products come from the local environment.
The CLI enforces this rule; a receiver cannot verify it. A receiver keeps the
first publication it completes for a `headSha` and `configPath`.

Publish checks HEAD and repository status before the build, then checks both again
before Plan, the first upload request. A failed check stops publication before
Plan. After the first check passes, publish can read discovery, refresh the
login, and look up the project before the build. Decision 16 permits these
requests before the build. Waiting until after the build would render a
catalogue even when login refresh or project lookup fails.
Modified, staged, deleted, renamed, type-changed,
unmerged, untracked non-ignored paths and submodule changes anywhere in the
repository count, regardless of user Git settings. Git-ignored files and
Mokly-owned caches and temporary paths never count. Uncommitted changes fail
with `git-uncommitted` under the
[terminal error contract](./mokly-terminal-errors.md).

## Token Exposure

A terminal line holds fixed copy, the numbers that the command formats, and
input. Fixed copy is the words that Mokly writes itself: codes, headlines,
hints, labels, and the words of its own errors, warnings, diagnostics, and
status lines, also where another part of Mokly writes them for the command.
Input is every other text: an argument, an environment or configuration value, a
path, a URL, a Git name, an answer of a receiver or a host, the output of a
child process, the sidecar's JavaScript side included, the text of a system or
third-party error, and each value in an error, a warning, or a diagnostic of
Mokly, such as a name, a path, or a number. Decision in force: each such message
gives its own words and its values apart. Rejected: the whole message as input,
because a short value garbles Mokly's words; a copy of each message in the
command, because each copy must follow each change of the message, and a message
that Mokly builds before the command reads it has none.

Mokly redacts the `--token` and `MOKLY_TOKEN` values, and each token that it
reads from the [login store](./mokly-login.md#store), in input, also a value that
fails the token grammar. Each match that overlaps input becomes `[redacted]`,
also one that starts in fixed copy. Overlapping matches become one marker. Fixed
copy and the numbers that the command formats print unchanged, also when they
hold the value. No value changes a marker.

Decision in force: Mokly redacts only input, so a short value such as `e` changes
fixed copy only inside a match that reaches into input, and never changes a marker.
Rejected: whole-line redaction, because a short value garbles fixed copy; a minimum
length, because a short value in input prints; whole-word matching, because a value in a URL or a path prints.

A value matches text that spells each of its bytes literally or as a `%HH`
escape in either hex case. A `%` in the text matches a literal `%` in the value,
and it also starts a `%HH` escape. When both readings match from one position,
Mokly redacts the longer match. Decision in force: a literal `%` matches, so
Mokly also redacts a value that fails the grammar. Rejected: a rule that tokens
cannot contain `%`, because Mokly redacts before it checks the grammar.

Mokly passes no inherited `MOKLY_` variable to package managers, lifecycle
scripts, sidecars, or PostCSS children. Code that these processes run therefore
does not receive the token. The
[base install environment](./mokly-base-install-processes.md#environment)
and the [source worker environment](./mokly-sidecar-modules.md#source-root-workers)
give the rule for each process.

[Git commands](./mokly-git.md#child-environment) and the browser opener of
`serve --open` and the `o` key still receive inherited `MOKLY_` variables,
because they run the user's own tools.

Mokly cannot stop code that runs as the same user from reading the environment
of Mokly, or of the shell and launcher that started it. Such code can read it
through `/proc/{pid}/environ`, `ps -E`, or the Windows process environment
block. Set the token in `MOKLY_TOKEN`, not with `--token`, because
`/proc/{pid}/cmdline` shows the command line to every user.

## Identity And Manifest

[Upload identity and manifest](./mokly-upload-manifest.md) defines the
repository and revision identity that `publish` reads, and the
`mokly-upload.json` envelope.

## Output

The [exchange accounting and output contract](./mokly-upload-exchange.md#accounting-and-output)
defines uploaded and unchanged counts, per-round progress, viewer URL
handling, and cancellation classification. The
[terminal compatibility contract](./mokly-terminal-errors.md) owns the exact
summary, cancellation, and transport-failure lines, and the
[terminal output contract](./mokly-terminal-output.md#one-shot-commands) owns
plain and rich rendering. The [CLI section](#cli) defines what a failed
publication retains.

## GitHub Action

The public composite action lives at `.github/actions/publish` in this repo;
see its [usage guide](../../.github/actions/publish/README.md). Consumers pin
the action revision and supply an exact released `@mokly/mokly` version that
supports publish. It installs that package in runner temporary storage and
executes its CLI directly, independent of the consumer's local CLI version.
Endpoint, token, config and base are forwarded through environment values and
quoted arguments. Consumer dependencies and Git history must already be
installed. The action exposes no upload-concurrency input.
