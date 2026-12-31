# CLI Terminal Compatibility And Errors

Status: Eleven catalogue diagnostics, such as `invalid-segment` and `document-front-matter`, still print their location twice, until the location item (`plans/follow-ups/catalogue-diagnostics-print-location-twice.md`) prints it once. The error line of the `gh` helper of `connect` still lets a short secret change its fixed words, until the `gh` helper error item (`plans/follow-ups/gh-helper-error-redacts-its-own-words.md`) keeps them fixed. A line feed in a value still ends a line of a cause when its error has no typed parts, such as an unknown `--base` value, until the library text item (`plans/follow-ups/library-texts-still-print-as-input.md`) gives these errors their parts.

This document supplements [CLI Terminal Output](./mokly-terminal-output.md)
with the exact plain output, the rich error presentation, and the exit
statuses of `serve`, `build`, `publish`, `connect`, `login`, `logout`, and
`skills install`. The [connect output contract](./mokly-connect-output.md)
gives the stdout lines and the warnings of `connect`.

## Plain Compatibility

Successful plain commands write these exact strings, including punctuation,
capitalization, spacing, and trailing newlines:

```text
Mokly listening at <url> (watching)
Mokly listening at <url>
Mokly cache: <directory>
Mokly publish build: <directory>
Built Mokly to <outDir> (<n> files).
Deploy this directory at your site's root with your hosting provider.
Published Mokly catalogue. 0 files uploaded, <unchanged> unchanged.
Published Mokly catalogue. 1 file uploaded, <unchanged> unchanged.
Published Mokly catalogue. 2 files uploaded, <unchanged> unchanged.
Mokly catalogue already published for this commit.
<viewer-url>
```

The counted lines show the exact plural rule for any counted summary:
singular only for one. `<outDir>` is the output directory relative to the
repository. [Printed paths](./mokly-terminal-paths.md) gives the exact text of `<outDir>` and of
the publish directory. `Mokly publish build: <directory>` appears once, when `publish` has created its
private directory and before its build starts. It names the output directory
inside the private directory. A failure before that prints no such line. The
[upload contract](./mokly-upload.md#cli) defines what a failed `publish`
retains. `Mokly cache: <directory>` appears at most once per process, under the
[cache directory rule](./mokly-terminal-cache.md#cache-directory), and names the directory
under the operating system's cache directory. `<uploaded>` and `<unchanged>`
use the same decimal counts as rich mode. A publish prints one counted line
or the already-published line. `<viewer-url>` appears only when accepted and
contains that normalized URL alone.

Plain `build` and `publish` add the
[progress lines](./mokly-terminal-progress.md#plain-lines) on stdout. Plain
Serve adds no phase or watch-event lines.
[Build warnings](./mokly-build-warnings.md) use stderr. A warning-free
successful plain command writes nothing to stderr except requested timing
JSON; errors use stderr. Expected plain errors are exactly
`[mokly/<code>] <message>\n`, where `<message>` is one line unless its exact
text lists locations; a diagnostic with
a source location starts it with `<file>:<line>:<column>: `,
repository-relative. If a source diagnostic has a code different from the
outer command code, insert `[mokly/<source-code>] ` after the location and
before its message. Omit that inner tag when both codes are equal. Print the
location once, outside the source message. JavaScript locations use
`{module} export {name}` when no coordinate is available. The entry-module
codes `array-export`, `duplicate-export`, `empty-module`, `invalid-definition`,
and `unknown-link-definition` are an exception: their exact messages contain
the module-and-export locations, after the inner code tag. The [path diagnostic](./mokly-paths.md#diagnostics) `invalid-source-path` is an exception too: its exact message
contains the repository path of its file, after the inner code tag. Do not add another location prefix. A diagnostic whose exact text lists locations prints
those locations as following lines, as `git-uncommitted` does. Each line
escapes its control characters and has its own width bound in rich mode.
Timing mode keeps the same stdout and adds its JSON
lines to stderr beside warnings and failures. A failed command writes its
timing lines before its error lines. With `MOKLY_DIAGNOSTIC=1`, the cause chain
of [rich errors](#rich-errors) follows the error lines in plain output too.

A cancelled build writes this exact plain error and exits `1`:

```text
[mokly/build-invalid] build cancelled
```

The first interrupt of `build` or `publish` cancels source reads, graph
preparation, and queued renders, then drains the sidecar pool. Copies within one
second of that first signal count as the same interruption. A signal at or after
that boundary kills owned sidecars and exits `1` immediately, except while the output
transaction installs, restores, or cleans up, or while `publish` waits for and saves
a [login refresh](./mokly-login.md#tokens) that it sent. A forced exit waits for that operation to settle, then exits without
another signal. This protects the earlier site, its recovery paths, and the login.
Serve coalesces all stop signals and closes with status `0`, with no forced exit.
Its stop request cancels active native work and drains the shared sidecar pool.

The
[exchange cancellation rule](./mokly-upload-exchange.md#accounting-and-output)
decides whether a publish failure is a cancellation or another error. Only a
classified cancellation writes this exact plain error:

```text
[mokly/upload-failed] Publication was cancelled. Run mokly publish again when you are ready.
```

An exhausted retry or transport failure writes this exact plain error:

```text
[mokly/upload-failed] The catalogue upload did not complete. Check the endpoint and connection, then retry.
```

## Exit Statuses

Every command exits `0` on success, including `--help` and `--version`.
Serve exits `0` when closed by `q`, Ctrl+C, `SIGINT`, `SIGTERM`, or `SIGHUP`.
A stop signal during startup also exits `0`. Every failure exits `1`, including
`cli-invalid`, a `--strict` warning failure, a cancelled `build` or `publish`, and a Serve that cannot
bind. No other status exists, so automation branches on the `[mokly/<code>]`
prefix, not on the number. A `build` that fails before installation leaves its
last successful output directory unchanged. The [upload contract](./mokly-upload.md#cli) defines
what a failed `publish` retains.

## Login Failures

`login-failed` covers each failure of a sign-in and of a stored login. These
are a discovery document that cannot be read or used, an error return such as
`access_denied`, a refused code exchange, and a stored login whose refresh
the receiver refuses during `publish`. Its detail names the cause.
For an advertised OAuth endpoint that fails the
[sign-in URL rules](./mokly-login.md#receiver), the `login-failed` detail is
`OAuth discovery returned an invalid endpoint URL. Use HTTPS for remote endpoints.`
For a configured `login` or `logout` endpoint that fails the same rules, the
`cli-invalid` detail is
`Use an absolute HTTPS receiver URL without credentials or a fragment. HTTP is allowed for loopback IP addresses and localhost.`
`publish-target-invalid` covers a failed
[publish-target lookup](./mokly-login.md#publish-target-lookup), which includes
an unusable answer or Plan URL. It also covers a lookup that cannot identify
one target for the checkout and the optional `--project`. Its detail names
the cause. A failed revoke does not fail
`logout`: it writes one warning on stderr, deletes the stored login and exits
`0`. Decision: each login failure has its own code, because automation
branches on the code. Rejected: `cli-invalid` and `upload-unauthorized` with
new messages, because each code would then have two meanings.

## Rich Errors

Rich errors use `✖ <headline>  [mokly/<code>]`, with the code dimmed, followed
by the original safe detail when it adds information and one indented hint.
The [width rule](./mokly-terminal-output.md#colour-glyphs-and-width) never
truncates the hint line, which holds the recovery action of the error.
Mokly redacts the secrets in the input of each line under the
[token exposure rule](./mokly-upload.md#token-exposure). The fixed copy of an
error prints unchanged. `MOKLY_DIAGNOSTIC=1` appends the
core error cause chain, one cause per line, and any supplied sidecar JavaScript
stack on its own lines. A line feed in a value of a cause, such as a path, prints
as `\u000a`. Expected failures show only their normal error output when this option
is absent.

For a failure classified as cancellation by the exchange contract, rich mode
renders headline `Publication was cancelled.`, no detail line, and hint
`Run mokly publish again when you are ready.` It never shows a connection
hint. Every other error keeps its own category and safe recovery detail. An
exhausted retry or transport failure renders headline
`The catalogue upload did not complete.`, no detail line, and the distinct hint
`Check the endpoint and connection, then retry.` A rich detail and hint never
repeat the same sentence.

| Code                           | Headline                                      | Hint                                                     |
| ------------------------------ | --------------------------------------------- | -------------------------------------------------------- |
| `build-invalid`                | The catalogue could not be built.             | Fix the reported catalogue source and retry.             |
| `cli-invalid`                  | The command could not be understood.          | Run `mokly --help` to see commands.                      |
| `config-invalid`               | The Mokly configuration is invalid.           | Fix the reported configuration value and retry.          |
| `config-missing`               | No Mokly configuration was found.             | Run inside a consumer repository or pass `--config`.     |
| `connect-refused`              | The host refused the connection.              | Get a new connect code for this checkout and retry.      |
| `connect-unsupported-platform` | Mokly connect does not run on this platform.  | Run mokly connect on Linux or macOS.                     |
| `connect-unsupported-version`  | The host does not support this Mokly version. | Run `npm install @mokly/mokly@latest`, then retry.       |
| `export-invalid`               | The static output could not be written.       | Fix the reported output directory or input and retry.    |
| `git-failed`                   | Git information could not be read.            | Check the repository and configured base.                |
| `git-uncommitted`              | The checkout has uncommitted changes.         | Commit, stash or ignore these files, then publish again. |
| `login-failed`                 | The sign-in did not complete.                 | Run `mokly login` again.                                 |
| `publish-target-invalid`       | No single project to publish to was found.    | Pass `--project`, or a full Plan URL in `--endpoint`.    |
| `review-invalid`               | The comparison could not be created.          | Fix the reported comparison input and retry.             |
| `server-failed`                | The catalogue server could not start.         | Check the reported port or process and retry.            |
| `skills-install-failed`        | A Mokly skill could not be installed.         | Check the reported cause and retry.                      |
| `upload-failed`                | The catalogue could not be published.         | Check the endpoint and connection, then retry.           |
| `upload-invalid-bundle`        | The catalogue upload is invalid.              | Rebuild the catalogue and retry.                         |
| `upload-too-large`             | The catalogue is too large to publish.        | Reduce the output size or raise the receiver limit.      |
| `upload-unauthorized`          | The catalogue upload was not authorized.      | Check the token and repository access.                   |
| `upload-unsupported-version`   | The receiver does not support this catalogue. | Upgrade the receiver or use a supported Mokly version.   |

When the upload uses a stored login, `upload-unauthorized` gives the hint
`Run mokly login and check repository access.`

The [agent skill target rules](./mokly-skills-install.md#targets) define when
`skills install` can replace a skill and when a destination fails.

The sidecar's fail-closed codes of the
[sidecar contract](./mokly-sidecar.md#fail-closed-rules) present as
`build-invalid` with their own detail: what is missing, both versions, the
module and its diagnostic, or the entry with its viewport and scheme. A base
commit whose sources fail validation makes Changes unavailable with those
diagnostics in every command, and the `base-dependencies` warning is a
warning, not an error. A base ref that cannot be resolved, or a history too
shallow for the merge base, keeps Serve browsable with Changes unavailable
and fails `build` and `publish` with `git-failed`.

A missing or invalid viewer package uses `server-failed` and asks the user to
build or reinstall the matching `@mokly/viewer` package.

After a [tier-two](./mokly-comparison-packages.md#javascript-package-selection)
base install with lifecycle scripts off, every failure that Mokly attributes
to the base gets the scripts hint, in preparation and while the base renders,
in every command. The hint is one complete sentence that ends with a period
and names `review.baseInstallScripts` and `--base-install-scripts`. In the
Changes unavailable details of `build` and `publish`, also for a comparison
limit, the hint is a separate diagnostic. In Serve and in a failed `build` or
`publish`, the hint is the recovery action of the error. The plain message
ends with the hint, after the failure detail and without a doubled period. When
Serve prints one plain error for each base diagnostic, the last one ends with
it. After a list of locations, the hint has its own line. The rich hint line
shows the scripts hint instead of the table hint of its code. Each rich error has one hint line, so the table hint is not added as a second
recovery action. The rich `! Changes unavailable` reason of Serve leaves the
hint out, because that line is truncated at the width and the error already
shows the whole hint.

`git-uncommitted` shows the headline, detail and hint in both plain and rich
output. Plain output keeps the `[mokly/<code>]` prefix and puts the detail and
hint on following lines. Rich output prints each sentence once. Details list
at most 20 unique repository-relative paths, sorted by path, then the number
of other paths. Control characters in path names are escaped. When a listed
path lies under a `build` output directory inside the repository, the detail
names the rule `/<directory>/` to add to the repository's `.gitignore`, with
Git pattern characters escaped so it matches the literal directory. Changes
found after the build say `Changes appeared during the build.`

For `unknown command: <candidate>`, the headline is
`Unknown command "<candidate>".` The hint searches public commands in the
selected group or at the root. It suggests the unique closest name within
three single-character edits. If the suggestion names a group, the hint
uses the next typed word to choose a subcommand by the same rule. With no
close match, the hint names the selected or suggested group with `--help`.
At the root, a miss uses the standard help hint. Unknown options quote the
option in the headline.

A group that requires a command gives `cli-invalid` when run bare. Its
detail names the group and the available commands, as in
`mokly skills needs a command: install.` The rich hint names the command
when there is one public choice, or the group with `--help` otherwise.

A value outside the accepted values of an option, such as `--agent` or
`--skill` of `mokly skills install`, gives `cli-invalid`. The plain line ends
with `[possible values: <values>]`. The rich detail leaves the values out,
and the rich hint is `Use one of: <values>.` A `skills-install-failed` refusal
of a skill of another tool has the hint `Run with --force to replace it.`

Private publication-directory allocation failures use `export-invalid`. The
plain line names the system temporary directory, the last directory that
`publish` tries, and says to set `TMPDIR`, or `TMP` on Windows, to a writable
directory outside the checkout. Rich output uses headline
`The publish build directory could not be prepared.`, the temporary-root
detail, and that same hint once. A missing Git checkout or committed HEAD
uses `git-failed` with `Publish requires a Git checkout with a committed HEAD.`
