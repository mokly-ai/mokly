---
title: "Set up with an agent"
description: "Give a coding agent one prompt that sets Mokly up and writes the first mockups."
section: "start"
order: 1
---

## Copy the prompt

Open a coding agent in the repository that holds your app. Give it this
prompt:

```text
Set up Mokly in this repository. Docs: https://mokly.ai/docs/start/set-up-with-an-agent.md
1. Run `npx @mokly/mokly init`.
2. Read the Mokly skill that it installs, and follow it for every step.
3. Install the dependencies with the package manager that init names.
4. Write mockups of the three most important screens of this app, with the app's own components.
5. Run the `mokly:check` script with that package manager. Fix every error until it passes.
6. Give me the command that runs the `mokly` script with that package manager, so I can open the catalogue.
```

The agent needs a terminal in the repository and permission to run commands.

## What the agent does

`init` sets Mokly up without a question. It writes:

- `mokly.config.json`, the configuration;
- one first screen under `specs`: a React screen when the package uses
  React 19, otherwise an HTML screen;
- the lines `mokly-static/` and `.mokly-export-reservations/` in
  `.gitignore`, for the build output and the build reservations;
- `@mokly/mokly` in `devDependencies`, and the scripts `mokly` and
  `mokly:check` in `package.json`;
- the Mokly agent skill in `.agents/skills/mokly/` and `.claude/skills/mokly/`;
- a Mokly block in `AGENTS.md` that points to the skill.

`init` does not install packages and does not build. It prints the next
steps with the package manager of your lockfile. The agent runs them and
sees each error itself.

The skill holds the authoring rules: the entry kinds, the configuration,
saved states, links between entries and the check. The agent reads it on
each later mockup task too.

## Check the result

The `mokly:check` script builds every view and fails on each error and
warning. With npm, run:

```shell
npm run mokly:check
```

The `mokly` script serves the catalogue and watches your sources. Open the
URL that it prints:

```shell
npm run mokly
```

With pnpm, yarn or bun, run the same scripts with that package manager.

## A configuration in a subfolder

In a repository with several packages, add `--config` and the path of the
configuration to the `init` command of the prompt, such as
`npx @mokly/mokly init --config apps/web/mokly.config.json`. The scripts that
`init` writes then name that configuration, so steps 5 and 6 of the prompt
stay the same.

## Next

[init](/docs/cli/init/) lists every file that the command writes and its
options. To set Mokly up by hand, start with [Install](/docs/start/install/).
