---
title: "Options and exit status"
description: "Choose command options and interpret command results."
section: "cli"
order: 9
---

## Command shape

```shell
npx mokly build --config tools/mokly.config.json --no-changes
```

Use `init`, `serve`, `build`, `publish`, `login`, or `logout`.
With no command, Mokly starts watched Serve.
Value options accept `--name=value`. Use that form when a value begins with a
hyphen, such as `--token=-TOKEN` or `--config=-catalogue.config.json`.
Boolean options take no value. There are no silent positional arguments.

## Options

| Option                           | Commands                            | Meaning                                                                      |
| -------------------------------- | ----------------------------------- | ---------------------------------------------------------------------------- |
| `--config {path}`                | `init`, `serve`, `build`, `publish` | Use an explicit JSON configuration file. `init` writes it.                   |
| `--screen {kind}`                | `init`                              | Write a `react` or an `html` first screen in place of the detected kind.     |
| `--no-agent-files`               | `init`                              | Write neither the agent skill nor the Mokly block of `AGENTS.md`.            |
| `--base {ref}`                   | `serve`, `build`, `publish`         | Override the comparison base.                                                |
| `--base-install-scripts`         | `serve`, `build`, `publish`         | Run lifecycle scripts during base dependency installation.                   |
| `--no-base-install-scripts`      | `serve`, `build`, `publish`         | Keep lifecycle scripts disabled during base dependency installation.         |
| `--sidecars {count}`             | `serve`, `build`, `publish`         | Set the positive JavaScript worker count.                                    |
| `--debug-timings`                | `serve`, `build`, `publish`         | Select plain output and print timing records.                                |
| `--port {port}`                  | `serve`                             | Select a starting port. Zero selects a free port.                            |
| `--host-origin {origin}`         | `serve`                             | Let one host page origin read and frame the catalogue.                       |
| `--watch`                        | `serve`                             | Watch inputs. This is the default.                                           |
| `--no-watch`                     | `serve`                             | Serve one snapshot.                                                          |
| `--open`                         | `serve`                             | Open the reported address in a browser.                                      |
| `--out {directory}`              | `build`                             | Select config-relative output.                                               |
| `--strict`                       | `build`, `publish`                  | Require a warning-free build.                                                |
| `--no-changes`                   | `build`, `publish`                  | Omit comparison work and base history.                                       |
| `--endpoint {url}`               | `publish`, `login`, `logout`        | Select the receiver. Overrides `MOKLY_ENDPOINT`.                             |
| `--token {token}`                | `publish`                           | Override `MOKLY_TOKEN` and the stored login.                                 |
| `--project {workspace/project}`  | `publish`                           | Select a project by workspace and project slug, or by a unique project slug. |
| `--repository {host/owner/name}` | `publish`                           | Override repository detection.                                               |
| `--upload-concurrency {count}`   | `publish`                           | Bound parallel Blob requests to 1 through 32.                                |
| `--no-browser`                   | `login`                             | Print the sign-in address and read a pasted code.                            |
| `--scope {scopes}`               | `login`                             | Add scopes to the defaults. Separate them with commas.                       |
| `--status`                       | `login`                             | Show the account, receiver, scopes, and expiry of the login.                 |
| `--help`, `-h`                   | all                                 | Show command help.                                                           |
| `--version`, `-v`                | all                                 | Print the installed version.                                                 |

Unknown, repeated, misplaced, and empty options fail before command work.
`--base` conflicts with `--no-changes`. Publish chooses a private build directory.

## Receiver and credentials

The default receiver is `https://api.mokly.ai`. To select another receiver,
set `MOKLY_ENDPOINT` or override it with `--endpoint`.

Publish uses `--token` first, then `MOKLY_TOKEN`, then the stored login.
When `CI` is set, publish skips the stored login. Use an API key in
`MOKLY_TOKEN` for [CI publishing](/docs/ci/publish-from-ci/).

Use [login](/docs/cli/login/) to sign in or check your login. Use
[logout](/docs/cli/logout/) to revoke it.

## Exit status

Success exits `0`. A failure exits `1`. Closing Serve normally also exits `0`.
Cancelling a build or publish exits `1`.

Build warnings print on standard error. `build --strict` and `publish --strict`
fail on warnings before output installation or upload. Without `--strict`, both
commands can succeed with warnings.

## Error categories

Plain errors start with `[mokly/{code}]`. Rich errors show the same code with
an explanation and recovery action.

| Category                                       | Meaning                                                |
| ---------------------------------------------- | ------------------------------------------------------ |
| `cli-invalid`                                  | An argument is invalid.                                |
| `init-package-missing`, `init-package-invalid` | Init found no `package.json`, or an invalid one.       |
| `init-path-conflict`                           | Init could not write a setup file.                     |
| `config-missing`, `config-invalid`             | Configuration is missing or invalid.                   |
| `build-invalid`                                | Catalogue validation or rendering failed.              |
| `export-invalid`                               | Output selection, assembly, or recovery failed.        |
| `git-failed`                                   | Git identity or comparison history could not be read.  |
| `git-uncommitted`                              | Publish found uncommitted changes.                     |
| `login-failed`                                 | Sign-in or an operation on the saved login failed.     |
| `publish-target-invalid`                       | The lookup could not identify a project to publish to. |
| `review-invalid`                               | Comparison creation failed.                            |
| `server-failed`                                | The server or matching viewer package is unavailable.  |
| `upload-unauthorized`                          | The receiver refused the credential or repository.     |
| `upload-invalid-bundle`                        | The receiver rejected the artifact.                    |
| `upload-too-large`                             | A documented upload limit was exceeded.                |
| `upload-unsupported-version`                   | The receiver does not support the format.              |
| `upload-failed`                                | Upload failed or was cancelled.                        |

A recovery error names the retained paths. Inspect them before removing files.
Credentials and raw receiver response bodies do not appear in terminal output.
