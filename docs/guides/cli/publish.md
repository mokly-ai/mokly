---
title: "publish"
description: "Build a catalogue from a clean checkout and upload it."
section: "cli"
order: 8
---

## Usage

Sign in, then publish from a clean checkout.

```shell
npx mokly login
npx mokly publish
npx mokly publish --no-changes
npx mokly publish --config tools/mokly.config.json --base origin/main
```

See [login](/docs/cli/login/) for browser and pasted-code sign-in.
For automation, see [Publish from CI](/docs/ci/publish-from-ci/).

## Receiver and project

Mokly uses `https://api.mokly.ai` by default. Set `MOKLY_ENDPOINT` to
choose another receiver. Pass `--endpoint` to override it.

With a receiver origin, Mokly looks up projects by the repository and
configuration path in your checkout. It considers projects your credential
can publish to. When one project matches, Mokly uses it. When several
projects match, pass `--project {workspace}/{project}` or give a unique slug.

To publish directly to a project, set its full Plan URL in `MOKLY_ENDPOINT`
or pass it in `--endpoint`. A URL with a query, such as `https://host.example/?project=docs`,
is a full Plan URL. Mokly warns if you pass `--project` with a full Plan URL
and uses the URL. For Mokly Cloud, the Plan URL is
`https://api.mokly.ai/v1/projects/{projectId}/publications`.

## Credentials

Mokly uses the first available credential in this order.

1. The value of `--token`.
2. The value of `MOKLY_TOKEN`.
3. The stored login for the receiver.

When `CI` is set, Mokly uses only `--token` or `MOKLY_TOKEN`. Set
`MOKLY_TOKEN` to an [API key](/docs/ci/project-tokens/) for your CI job.

Mokly refreshes a stored login before the build. If the refresh fails, Mokly
reports `login-failed`. If you have no credential, Mokly prints `Run mokly login`.
Mokly sends the project lookup and the upload directly to a loopback receiver
and bypasses environment proxies, whichever credential you use. Other receivers
follow your proxy settings. The refresh of a stored login for an HTTPS receiver
follows them too.

## Options

| Option                           | Meaning                                                                      |
| -------------------------------- | ---------------------------------------------------------------------------- |
| `--config {path}`                | Load a JSON configuration file.                                              |
| `--endpoint {url}`               | Select a receiver or Plan URL. Overrides `MOKLY_ENDPOINT`.                   |
| `--token {token}`                | Override `MOKLY_TOKEN` and the stored login.                                 |
| `--project {workspace/project}`  | Select a project by workspace and project slug, or by a unique project slug. |
| `--repository {host/owner/name}` | Override repository identity detection.                                      |
| `--base {ref}`                   | Override `review.base`, whose default is `origin/main`.                      |
| `--base-install-scripts`         | Run lifecycle scripts during base dependency installation.                   |
| `--no-base-install-scripts`      | Keep lifecycle scripts disabled during base dependency installation.         |
| `--no-changes`                   | Publish current content without base history or comparisons.                 |
| `--upload-concurrency {count}`   | Send 1 to 32 missing blobs at once. The default is 8.                        |
| `--strict`                       | Fail on warnings, except base dependencies warnings, before upload.          |
| `--sidecars {count}`             | Set the positive JavaScript worker count.                                    |
| `--debug-timings`                | Select plain output and report timing records.                               |

Value options also accept `--name=value`. Use `--token=-TOKEN` for a token
that starts with a hyphen. `--base` conflicts with `--no-changes`. Publish
accepts `--base-install-scripts` or `--no-base-install-scripts` with
`--no-changes`, but the flag has no effect, because no base install runs.
Publish chooses its own private output directory outside the repository.
On Linux, publish tries `/var/tmp` first when `TMPDIR` is unset or empty
because many systems keep `/tmp` in memory. If that fails, publish uses `/tmp`.
On Unix, set `TMPDIR` to choose another directory.

## Keep the token safe

Set the token in `MOKLY_TOKEN` to keep it out of the command line.
Other users of the machine can read command-line arguments through
`/proc/{pid}/cmdline` and `ps`.

Lifecycle scripts of a base dependency install do not receive `MOKLY_TOKEN`.
A script runs as your user. Code that runs as your user can still read the
environment of Mokly and of the shell or launcher that started it. Publish from
a job that runs only code you trust. Pass `--no-base-install-scripts` to every
command that runs with a token in its environment, such as a publish. The flag
keeps the scripts off even when `review.baseInstallScripts` is `true`.

## Checkout and identity

Publish requires committed HEAD and a clean checkout. It checks the whole
repository before the build and again before upload. Commit, stash, or ignore
uncommitted files first. A changed HEAD or new source edit stops publication.
Ignored build products and operation-owned temporary paths do not count.

Repository identity comes from `origin`, or the sole remote if `origin` is
absent. Use `--repository` when several remotes are ambiguous. Credentials
in remote URLs never enter the published identity.

`--no-changes` needs no base history. It still needs committed HEAD so the
receiver can identify the publication. With Changes, fetch enough history
before the command runs. Publish never fetches it.

## Progress

In a terminal, one spinner line shows the current phase and counts documents
as Mokly renders them. It also counts files during upload. In CI or a pipe,
Mokly prints plain progress lines to stdout. These lines show phase starts,
phase ends with their durations, and comparison steps. Updated counts print
at most once every 10 seconds. The result lines follow the progress lines.

## Upload and retry

Publish prints `Mokly publish build: {directory}` before it builds. A path that
holds a control character, such as a line feed, prints in a quoted form,
such as `/./$'tmp/my\x0Afolder/site'`. Bash on Linux and macOS reads it.
After the build and the final checkout check, Mokly sends the Plan request
with the upload metadata and ownership inventory. The receiver
returns the content digests it needs. Publish sends the bytes of those files
and then asks the receiver to complete the publication. When the receiver
lists gzip, a Blob body is gzip if that is smaller than the file.

Requests have at most five attempts for temporary failures. The command can
start one fresh Plan after expiry, an incomplete upload, or an authorization
refusal with a stored login. To recover from that refusal, Mokly refreshes the
login and starts at Plan with the existing build. If the receiver refuses the
upload again, run `mokly login` and check repository access. Rerunning the
command reuses content that the receiver already stored. Mokly skips
redirects and sends bearer credentials only to the endpoint's origin.

HTTPS trusts both the operating system certificate store and Mokly's bundled
Mozilla roots. Minimal containers can publish without an OS CA package.

The receiver keeps the first completed publication for a commit and config
path. Success prints uploaded and unchanged counts, or says that this commit
is already published. An accepted viewer URL appears on its own line.
Success removes the whole private directory, including its output and locks. A cleanup warning names any
private directory that remains, while the publication stays successful.

## Failures

A build error stops publication before upload. Warnings stop publication only
with `--strict`, and base dependencies warnings never stop it. When publish
fails after it prints the `Mokly publish build` line, it keeps its private
directory. The private directory is the
`mokly-publish-…` parent of the printed `site` path.
After a failed upload, `site` holds the complete local build.
A private directory in `/var/tmp` usually stays after a restart.
A private directory in `/tmp` usually disappears after a restart.
Delete the private directory when you no longer need it. Cancellation exits
`1` and reports that publication was cancelled. If Mokly has already sent a
login refresh, it waits for the result and saves a successful refresh. A
failed refresh still reports `login-failed`. If publish does not stop, press
Ctrl+C again after one second. Mokly then ends at once, or as soon as it has
finished an output change or a login refresh. A recovery failure keeps its own
error category and names the directory that needs recovery.

See [the upload contract](/docs/reference/upload/) and
[exchange rules](/docs/reference/upload-exchange/) for receiver integration.
