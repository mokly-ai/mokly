---
title: "init"
description: "Set Mokly up in a JavaScript project: a configuration, a first screen, two scripts and the agent skill."
section: "cli"
order: 1
---

## Usage

```shell
npx @mokly/mokly init
```

Run `init` in the directory that holds your `package.json`. It never asks a
question, so a coding agent and a person run it the same way. Options replace
what it detects:

```shell
npx @mokly/mokly init --config apps/web/mokly.config.json
npx @mokly/mokly init --screen html --no-agent-files
```

`init` does not install packages and does not build. It prints the next
steps, and you or your agent run them.

## Options

| Option             | Meaning                                                                   |
| ------------------ | ------------------------------------------------------------------------- |
| `--config {path}`  | Write the configuration at this path. The default is `mokly.config.json`. |
| `--screen {kind}`  | Write a `react` or an `html` first screen in place of the detected kind.  |
| `--no-agent-files` | Write neither the agent skill nor the Mokly block of `AGENTS.md`.         |

A relative `--config` path starts at the current directory. Unlike the other
commands, `init` does not search upward for a configuration.

## What init writes

| File           | Place                                                               | Content                                                     |
| -------------- | ------------------------------------------------------------------- | ----------------------------------------------------------- |
| Configuration  | The `--config` path                                                 | `$schema`, and `repoRoot` for a nested config               |
| First screen   | `specs/welcome.mockup.tsx` or `specs/welcome.screen.html`           | One screen                                                  |
| `.gitignore`   | The configuration folder, or the Git top level for a nested config  | The lines `mokly-static/` and `.mokly-export-reservations/` |
| `package.json` | The nearest package                                                 | The `@mokly/mokly` dependency and two scripts               |
| Skill copies   | `.agents/skills/mokly/SKILL.md` and `.claude/skills/mokly/SKILL.md` | The Mokly agent skill                                       |
| `AGENTS.md`    | The root of your Git repository                                     | The Mokly block                                             |

The places of the first screen are relative to the configuration. The
package is the nearest `package.json` from the configuration folder up to the
root of your Git repository. Without Git, the package is the `package.json` in
the configuration folder. The skill copies and `AGENTS.md` lie at the root of
your Git repository, or in the configuration folder without Git.

`$schema` names the schema in the default install folder of your package
manager, so when it installs `@mokly/mokly` elsewhere, point `$schema` at the
installed `config.schema.json`.

## How init chooses

- The first screen is a React screen when the package lists `react` and
  `react-dom` 19 or newer in `dependencies` or `devDependencies`. Otherwise it
  is an HTML screen. A React screen needs both packages to build.
- The package manager is the one whose lockfile is nearest, from the package
  up to the root of your Git repository: `bun.lock` or `bun.lockb` for bun,
  `pnpm-lock.yaml` for pnpm, `yarn.lock` for yarn, and `package-lock.json` or
  `npm-shrinkwrap.json` for npm. When one folder holds several lockfiles, the
  first in this list wins. Without a lockfile, it is npm.
- `@mokly/mokly` is added to `devDependencies` as a `^` range of the running
  version, unless the package lists it already.
- The script `mokly` runs `mokly serve`. The script `mokly:check` runs
  `mokly build --strict --no-changes`. When the configuration is not
  `mokly.config.json` beside `package.json`, both scripts add `--config` and
  the configuration path.
- `.gitignore` gets `mokly-static/` for the build output, then
  `.mokly-export-reservations/` for the reservation folder that the build
  keeps beside its output. `init` adds each line only when the file has
  neither that line nor the same line with a leading `/`.
- When the configuration lies below the top level of your Git repository, it
  gets `repoRoot`, and the `.gitignore` lines go to that top level.

## Run it again

`init` is safe to run again. It never replaces a configuration, a first
screen, a script or the `@mokly/mokly` dependency that exists. When the
configuration exists, it writes no first screen. It writes the skill and the
`AGENTS.md` block of the running version, so a run after an upgrade updates
them. The rest of `AGENTS.md` stays as you wrote it.

## Output

`init` prints `Wrote {path}` for each file that it creates or changes and
`Kept {path}` for each file that stays the same. The next steps follow, with
your package manager:

```text
Next steps:
1. Install dependencies: npm install
2. Read the Mokly skill: .agents/skills/mokly/SKILL.md
3. Check the catalogue: npm run mokly:check
```

## Failures

`init` checks every path before it writes, and a failed check writes nothing.
A write that fails after the checks keeps the files that `init` wrote, and a
second run completes the setup. Each failure names the path and exits `1`.

| Code                   | Cause                                                                                                              |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------ |
| `init-package-missing` | No `package.json` was found. Run `npm init -y`, or pass `--config` inside a package.                               |
| `init-package-invalid` | `package.json` is not a JSON object, or its `dependencies`, `devDependencies` or `scripts` value is not an object. |
| `init-path-conflict`   | A path is not a regular file, a link leaves the project or names no file, or a write failed.                       |

[Set up with an agent](/docs/start/set-up-with-an-agent/) gives a prompt that
runs `init` and writes your first mockups.
