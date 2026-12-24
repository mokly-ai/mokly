# CLI Help And Version Bytes

Help and version write UTF-8 to stdout, end with exactly one LF, write no
stderr, and exit 0. They contain no ANSI sequences or progress. The bytes do
not depend on output mode, colour, terminal width, or timing mode.

`--version` and `-v` print the `version` value of
`packages/mokly/package.json` followed by LF. For example, a package version
of `0.14.0` writes exactly `0.14.0\n`, with no command name or spaces.

Both `--help` and `-h` print the following exact blocks for their command,
including the final LF inside each block. A command comes first and its
options follow it. The command-less form accepts Serve options. Short flags
accept neither assignments nor trailing text. Repeated options fail.

## mokly

```text
Build and browse static mockup catalogues

Usage: mokly [OPTIONS]
       mokly <COMMAND>

Commands:
  serve    Serve the catalogue and comparisons; watch by default
  build    Validate, render every view, and write the static site
  publish  Build into a private directory and upload
  login    Sign the CLI in to a receiver
  logout   Sign the CLI out of a receiver
  skills   Manage the Mokly skills for coding agents

Options:
  -v, --version                  Show the installed package version
      --config <CONFIG>          Configuration JSON path; otherwise search upward
      --base <BASE>              Comparison base ref; overrides review.base (default origin/main)
      --base-install-scripts     Run lifecycle scripts during base dependency installation
      --no-base-install-scripts  Keep lifecycle scripts disabled during base dependency installation
      --sidecars <SIDECARS>      Sidecar count; defaults to MOKLY_SIDECARS or the core count
      --debug-timings            Write timing JSON to stderr and select plain output
      --port <PORT>              Starting port, 0 through 65535 (default 4173)
      --host-origin <ORIGIN>     Let one host page origin read and frame the catalogue
      --watch                    Watch source files (the default)
      --no-watch                 Serve one snapshot without watching files
      --open                     Open the catalogue after its URL is ready
  -h, --help                     Print help

Configuration: search upward for mokly.config.json, or pass --config PATH.
Guides: node_modules/@mokly/mokly/docs/guides or https://mokly.ai/docs/llms.txt
```

## mokly serve

```text
Serve the catalogue and comparisons; watch by default

Usage: mokly serve [OPTIONS]

Options:
      --config <CONFIG>          Configuration JSON path; otherwise search upward
  -v, --version                  Show the installed package version
      --base <BASE>              Comparison base ref; overrides review.base (default origin/main)
      --base-install-scripts     Run lifecycle scripts during base dependency installation
      --no-base-install-scripts  Keep lifecycle scripts disabled during base dependency installation
      --sidecars <SIDECARS>      Sidecar count; defaults to MOKLY_SIDECARS or the core count
      --debug-timings            Write timing JSON to stderr and select plain output
      --port <PORT>              Starting port, 0 through 65535 (default 4173)
      --host-origin <ORIGIN>     Let one host page origin read and frame the catalogue
      --watch                    Watch source files (the default)
      --no-watch                 Serve one snapshot without watching files
      --open                     Open the catalogue after its URL is ready
  -h, --help                     Print help
```

## mokly build

```text
Validate, render every view, and write the static site

Usage: mokly build [OPTIONS]

Options:
      --config <CONFIG>          Configuration JSON path; otherwise search upward
  -v, --version                  Show the installed package version
      --base <BASE>              Comparison base ref; overrides review.base (default origin/main)
      --base-install-scripts     Run lifecycle scripts during base dependency installation
      --no-base-install-scripts  Keep lifecycle scripts disabled during base dependency installation
      --sidecars <SIDECARS>      Sidecar count; defaults to MOKLY_SIDECARS or the core count
      --debug-timings            Write timing JSON to stderr and select plain output
      --out <OUT>                Static output directory (default mokly-static/)
      --strict                   Fail on warnings before installing output
      --no-changes               Skip comparisons and base lookup
  -h, --help                     Print help
```

## mokly publish

```text
Build into a private directory and upload

Usage: mokly publish [OPTIONS]

Options:
      --config <CONFIG>
          Configuration JSON path; otherwise search upward
  -v, --version
          Show the installed package version
      --base <BASE>
          Comparison base ref; overrides review.base (default origin/main)
      --base-install-scripts
          Run lifecycle scripts during base dependency installation
      --no-base-install-scripts
          Keep lifecycle scripts disabled during base dependency installation
      --sidecars <SIDECARS>
          Sidecar count; defaults to MOKLY_SIDECARS or the core count
      --debug-timings
          Write timing JSON to stderr and select plain output
      --endpoint <ENDPOINT>
          Receiver or Plan endpoint; overrides MOKLY_ENDPOINT (default https://api.mokly.ai)
      --token <TOKEN>
          Bearer credential; overrides MOKLY_TOKEN and the stored login
      --project <PROJECT>
          Project to publish to, as workspace/project or a unique project slug
      --repository <REPOSITORY>
          Repository identity as host/owner/name
      --upload-concurrency <UPLOAD_CONCURRENCY>
          Maximum parallel Blob requests, 1 through 32 [default: 8]
      --strict
          Fail on every build warning before uploading
      --no-changes
          Skip comparisons and base lookup
  -h, --help
          Print help
```

## mokly login

```text
Sign the CLI in to a receiver

Usage: mokly login [OPTIONS]

Options:
  -v, --version              Show the installed package version
      --endpoint <ENDPOINT>  Receiver; overrides MOKLY_ENDPOINT (default https://api.mokly.ai)
      --scope <SCOPES>       Add scopes to the defaults, separated by commas
      --no-browser           Print the address and read a pasted code
      --status               Print the stored login of the receiver
  -h, --help                 Print help
```

## mokly logout

```text
Sign the CLI out of a receiver

Usage: mokly logout [OPTIONS]

Options:
  -v, --version              Show the installed package version
      --endpoint <ENDPOINT>  Receiver; overrides MOKLY_ENDPOINT (default https://api.mokly.ai)
  -h, --help                 Print help
```

## mokly skills

```text
Manage the Mokly skills for coding agents

Usage: mokly skills <COMMAND>

Commands:
  install  Add the Mokly skills to Claude Code and Codex

Options:
  -v, --version  Show the installed package version
  -h, --help     Print help
```

## mokly skills install

```text
Add the Mokly skills to Claude Code and Codex

Usage: mokly skills install [OPTIONS]

Options:
  -v, --version        Show the installed package version
      --global         Install in your home folder instead of this repository
      --agent <AGENT>  Install for one agent: claude or codex (default both)
      --skill <SKILL>  Install one skill (default all)
      --force          Replace a SKILL.md that holds another skill
  -h, --help           Print help
```
