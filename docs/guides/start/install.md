---
title: "Install"
description: "Add Mokly to the repository that holds the components your screens are made of."
section: "start"
order: 2
---

## Set up with one command

Run `init` in the directory that holds your `package.json`:

```shell
npx @mokly/mokly init
```

`init` adds `@mokly/mokly` to your development dependencies and adds the
scripts `mokly` and `mokly:check`. It writes `mokly.config.json`, a first
screen and the agent skill. It does not install packages. Install them with
the command that it prints, such as:

```shell
npm install
```

The first screen is a React screen when your package uses React 19,
otherwise an HTML screen. [init](/docs/cli/init/) lists every file that it
writes. To let a coding agent run these steps and write your first mockups,
use the prompt of [Set up with an agent](/docs/start/set-up-with-an-agent/).

## Install the package by hand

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
documentation describes version 0.30.0.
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
npm install --save-dev @mokly/mokly@0.30.0
```

<!-- x-release-please-end -->

## What you need

- Node.js 22.15 or newer, excluding Node 23 and Node 24.14 through 24.18. If you use Node 24,
  select 24.19 or later to avoid the affected runtime releases. On an
  excluded version, the install succeeds and `mokly` stops at its first
  command with a message that names the Node version to install.
- A repository that holds your screens and components, or somewhere to write
  new ones.
- Git, once you want to compare a branch with its base.

## Next

[Configure](/docs/start/configure/) where Mokly finds your screens. After
`init`, the configuration already uses the `specs` folder.
