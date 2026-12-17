# Mokly Init

`mokly init` sets Mokly up in a JavaScript project. It writes a
configuration, a first screen, the ignore rules of the build output and its
reservations, a dependency and two scripts in `package.json`, and the
[agent skill](./mokly-agent-skill.md) with its `AGENTS.md` block. It never
prompts, so a coding agent and a person run it the same way. It does not run
the package manager or a build. It prints what it wrote and the next steps,
and the agent or the person runs them and sees each error.

Decision: `init` is a command of the Mokly CLI, so that the skill and the
configuration that it writes match the CLI that reads them. Rejected: a
separate `npm create mokly` package, which adds a second package to version
and release. Rejected: a setup prompt with no command, which leaves each
agent to write the configuration its own way.

## Usage

```bash
npx @mokly/mokly init
npx @mokly/mokly init --config apps/web/mokly.config.json
npx @mokly/mokly init --screen html --no-agent-files
```

| Option             | Value                                                                                              |
| ------------------ | -------------------------------------------------------------------------------------------------- |
| `--config <path>`  | The configuration file to write, relative to the current directory; `mokly.config.json` by default |
| `--screen <kind>`  | `react` or `html`: the kind of the first screen, in place of the detected kind                     |
| `--no-agent-files` | Write neither the skill copies nor the `AGENTS.md` block                                           |

Value options follow the [option rules](./mokly-package.md#cli) of every
command. A missing or empty value, an unknown or repeated option, and a
`--screen` value other than `react` or `html` fail with `cli-invalid` before
`init` reads a file. Unlike the other commands, `init` does not search upward
for a configuration. [Terminal help](./mokly-terminal-help.md#mokly-init)
gives its exact help.

Decision: options override what `init` detects, and `init` asks no question.
So one command line works for an agent and for a person, and the CLI needs no
terminal detection. Rejected: prompts, because an agent cannot answer them.

## Places

- The config directory is the directory of the `--config` path. It can be
  missing, and `init` then creates it. Until then, its nearest existing
  parent directory stands in for it in the searches below.
- The project root is the top level of the Git work tree that holds the
  config directory. Without Git, the project root is the config directory.
- The package is the nearest `package.json`, from the config directory up to
  the project root.

Decision: without Git, `init` does not search above the config directory, so
that a `package.json` in a parent folder, such as the home folder, never
becomes the package. Rejected: a search up to the filesystem root.

## Detection

The package manager is the one whose lockfile is nearest, from the directory
of the package up to the project root: `bun.lock` or `bun.lockb` for bun,
`pnpm-lock.yaml` for pnpm, `yarn.lock` for yarn, and `package-lock.json` or
`npm-shrinkwrap.json` for npm. So the lockfile at the root of a workspace
decides for each package of the workspace. When one directory holds the
lockfiles of more than one package manager, the first in that order wins.
With no lockfile, the package manager is npm.

The first screen is a React screen when the package declares React 19:
`react` and `react-dom` each appear in `dependencies` or `devDependencies`
with a version range whose lowest version is 19.0.0 or newer. Otherwise it is
an HTML screen. These are the two React peer dependencies of
[`@mokly/mokly`](./mokly-package.md#packages). `--screen react` writes a React
screen also without them, and its build then needs both.

## Write Set

`init` writes these files. A place in the table is relative to the config
directory, unless it names another place.

| File           | Place                                                                                   | What `init` writes                                          |
| -------------- | --------------------------------------------------------------------------------------- | ----------------------------------------------------------- |
| Configuration  | the `--config` path                                                                     | `$schema`, and `repoRoot` for a nested config               |
| First screen   | `specs/welcome.mockup.tsx` or `specs/welcome.screen.html`                               | one screen                                                  |
| `.gitignore`   | the repository root of the configuration                                                | the lines `mokly-static/` and `.mokly-export-reservations/` |
| `package.json` | the package                                                                             | the `@mokly/mokly` dependency and two scripts               |
| Skill copies   | `.agents/skills/mokly/SKILL.md` and `.claude/skills/mokly/SKILL.md` at the project root | the skill of the running package                            |
| `AGENTS.md`    | the project root                                                                        | the Mokly block                                             |

The configuration is JSON with two-space indentation and a final newline:

```json
{
  "$schema": "./node_modules/@mokly/mokly/config.schema.json"
}
```

`$schema` is the relative path from the config directory to
`node_modules/@mokly/mokly/config.schema.json` in the install directory. It
starts with `./` or `../`. The install directory is where the detected
package manager installs a direct dependency of the package by default. For
npm and yarn, it is the workspace root when the `workspaces` of its
`package.json` include the package, and the directory of the package
otherwise. The workspace root is the directory of the detected lockfile, or,
with no lockfile, the nearest directory above the package, up to the project
root, whose `package.json` has such `workspaces`. For pnpm, it is the
directory of the package. For bun, a lockfile with `configVersion` 1 uses the
package directory for isolated workspace installs. A lockfile with
`configVersion` 0 or no version uses the rule of npm and yarn for hoisted
workspace installs. When the config directory lies below
the top level of its Git work tree, the configuration also holds `repoRoot`:
the relative path from the config directory to that top level, such as
`../..`. Otherwise the repository root of the configuration is the config
directory. Decision: `init` writes `repoRoot` for a nested configuration,
because the [Git boundary](./mokly-configuration.md#git-boundary) fails each
Git read of a nested root, and `publish` and Changes read Git.

The first screen lies under `specs`, the default root of a configuration
without `roots`. The React screen `specs/welcome.mockup.tsx` exports one
`defineScreen` definition and imports only `@mokly/mokly` and React. The HTML
screen `specs/welcome.screen.html` follows the
[HTML screens contract](./mokly-html-screens.md). Neither uses a component, a
renderer or a stylesheet. With the configuration that `init` wrote and the
installed dependencies, `mokly build --strict --no-changes` passes.

The `.gitignore` lies at the repository root of a configuration that `init`
writes: the Git top level for a nested configuration, and the config
directory otherwise. `build` writes its default output `mokly-static/` there,
and the [reservations](./mokly-export-safety.md) of that output in
`.mokly-export-reservations/` beside it. `init` creates the file when it is
missing. It appends the line `mokly-static/` unless a line of the file is
`mokly-static/` or `/mokly-static/`. Then it appends the line
`.mokly-export-reservations/` unless a line of the file is
`.mokly-export-reservations/` or `/.mokly-export-reservations/`. Decision:
`init` ignores both folders, because the `mokly:check` script writes both
into the repository. Rejected: the output folder alone, which leaves the
reservations untracked in Git after the first check.

In `package.json`, `init` adds:

- `@mokly/mokly` to `devDependencies`, as `^` and the running version, such
  as `^0.30.0`, unless `dependencies` or `devDependencies` names it already;
- the script `mokly` with the command `mokly serve`;
- the script `mokly:check` with the command
  `mokly build --strict --no-changes`.

When the configuration is not `mokly.config.json` in the directory of the
package, both scripts end with `--config` and the configuration path from
that directory, in double quotes when the path holds a space. `init` adds a
missing `devDependencies` or `scripts` object. It keeps every other value,
the key order, the indentation and the final newline of the file.

The skill copies hold the bytes of the skill that the running package ships,
under the [agent skill contract](./mokly-agent-skill.md). `AGENTS.md` gets the
[Mokly block](./mokly-agent-skill.md#agentsmd-block) of the running package:

- When the file is missing, `init` creates it with the block alone.
- When the file has no Mokly marker, `init` appends the block after one
  empty line.
- When the file has one block, `init` replaces it and keeps the rest of the
  file byte for byte.
- When the markers have another layout, such as a start marker with no end
  marker or two blocks, `init` keeps the file and warns.

`--no-agent-files` leaves out the skill copies and `AGENTS.md`.

## Running Again

`init` is safe to run again:

- It never replaces a configuration, a first screen, a script or an
  `@mokly/mokly` dependency that exists, so it never downgrades the
  dependency.
- When the configuration exists, it writes no first screen.
- It writes the skill copies and the block of the running version, so a run
  after an upgrade updates them.
- A second run of the same version, with no change between the runs,
  changes no file.

## Paths And Writes

Before its first write, `init` reads each file that it changes and checks
each path that it writes. A failed check writes nothing.

- Each path is a regular file or missing. A directory or another type of file
  fails with `init-path-conflict`.
- A symbolic link counts as the file that it names when that file lies
  inside the project root. A link that leaves the project root or names no
  file fails with `init-path-conflict`.
- `init` creates each missing directory.
- Each write replaces the file whole, so a reader never sees half of it.
- A write that fails after the checks, such as for a missing permission,
  stops `init` with `init-path-conflict`. The files that it wrote stay, and a
  second run completes the setup.

## Output

`init` writes one line to stdout for each file of the write set, in the order
of the table: `Wrote <path>` when it created or changed the file, and
`Kept <path>` when the file stays as it was. Each path is relative to the
current directory and uses `/`. No line names a first screen that `init`
does not write, or a file that `--no-agent-files` leaves out. An empty line
and the next steps follow:

```text
Wrote mokly.config.json
Wrote specs/welcome.screen.html
Kept .gitignore
Wrote package.json
Wrote .agents/skills/mokly/SKILL.md
Wrote .claude/skills/mokly/SKILL.md
Wrote AGENTS.md

Next steps:
1. Install dependencies: npm install
2. Read the Mokly skill: .agents/skills/mokly/SKILL.md
3. Check the catalogue: npm run mokly:check
```

The commands name the detected package manager, as `<manager> install` and
`<manager> run mokly:check`. When the package is not in the current
directory, the first and the last step name its directory, as in
`1. Install dependencies in apps/web: pnpm install`. Under `--no-agent-files`
the skill step is left out, and the steps are numbered again. On stdout,
every output mode writes the same lines, with no progress, glyph or colour. A
warning goes to stderr: rich mode prefixes it with `!`, and plain mode with
`[mokly/warning]`.

## Failures

| Code                   | Cause                                                                                                                 |
| ---------------------- | --------------------------------------------------------------------------------------------------------------------- |
| `init-package-missing` | The search of [Places](#places) finds no `package.json`                                                               |
| `init-package-invalid` | The `package.json` is not a JSON object, or its `dependencies`, `devDependencies` or `scripts` value is not an object |
| `init-path-conflict`   | A path fails the [path rules](#paths-and-writes), or a write fails                                                    |

Each detail names its paths relative to the current directory with `/`, or as
absolute paths with `/` when no relative path exists.
[Terminal errors](./mokly-terminal-errors.md#init-failures) gives the
headline and the hint of each code. Every failure exits `1`.

## Related Docs

- [Package and authoring contract](./mokly-package.md#repository-writes)
- [Agent skill](./mokly-agent-skill.md)
- [Configuration contract](./mokly-configuration.md)
- [HTML screens](./mokly-html-screens.md) and [entry modules](./mokly-entry-modules.md)
