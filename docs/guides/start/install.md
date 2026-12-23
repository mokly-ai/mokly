---
title: "Install"
description: "Add Mokly to the repository that holds the components your screens are made of."
section: "start"
order: 1
---

## Install the package

Mokly runs from your own repository as a development dependency.

```shell
npm install --save-dev @mokly/mokly
```

An HTML-only catalogue needs neither React nor React DOM. Screens and
components written in React need React and React DOM 19 or newer in your
repository. Install them when your repository does not have them yet:

```shell
npm install --save-dev react react-dom
```

<!-- x-release-please-start-version -->

The package is `@mokly/mokly` and its executable is `mokly`. This
documentation describes version 0.33.0.
<!-- x-release-please-end -->

## Run the command

Run the local executable with `npx`. In a repository that has Mokly as a
development dependency, `--no-install` keeps npm from reaching the registry.

```shell
npx --no-install mokly --version
```

On a machine without the dependency you can run one published release
directly:

```shell
npx --package @mokly/mokly mokly --help
```

## Pin a version

To reproduce one exact release, on another machine or in a job, install the
version rather than the range:

<!-- x-release-please-start-version -->

```shell
npm install --save-dev @mokly/mokly@0.33.0
```

<!-- x-release-please-end -->

## Set up your coding agent

```shell
npx mokly skills install
```

The command adds the Mokly skills to your repository for Claude Code and Codex.
The skills tell the agent how to write and check your mockups. See
[skills install](/docs/cli/skills-install/).

For other coding agents, add this line to the agent's rules file, such as
`AGENTS.md`.

```text
Read the Mokly guides in node_modules/@mokly/mokly/docs/guides/ before you change a mockup.
```

## What you need

- Node.js 22.15 or newer, excluding Node 23 and Node 24.14 through 24.18. If you use Node 24,
  select 24.19 or later to avoid the affected runtime releases. On an
  excluded version, the install succeeds and `mokly` stops at its first
  command with a message that names the Node version to install.
- A repository that holds your screens and components, or somewhere to write
  new ones.
- Git, once you want to compare a branch with its base.

## Next

[Configure](/docs/start/configure/) where Mokly finds your screens.
