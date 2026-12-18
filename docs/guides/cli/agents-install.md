---
title: "agents install"
description: "Add the Mokly skill to Claude Code and Codex."
section: "cli"
order: 7
---

## Add the skill

```shell
npx mokly agents install
```

The Mokly skill tells a coding agent how to write and check your mockups.
Mokly adds it to your repository for each agent:

| Agent       | File                            |
| ----------- | ------------------------------- |
| Claude Code | `.claude/skills/mokly/SKILL.md` |
| Codex       | `.agents/skills/mokly/SKILL.md` |

Mokly uses the nearest folder, from the current folder upward, that holds
`.git`. Without one, Mokly uses the current folder. Commit the files to share
the skill with everyone who works on the repository.

The command reads no configuration and needs no network. The skill comes from
your installed Mokly version. After you upgrade Mokly, run the command again
to update the skill.

## Install for all your repositories

```shell
npx mokly agents install --global
```

Mokly writes the same files in your home folder. The agents then load the
skill in every repository.

## Install for one agent

```shell
npx mokly agents install --agent claude
npx mokly agents install --agent codex
```

## Output

Mokly prints one line for each agent:

```text
Installed the Mokly skill for Claude Code: .claude/skills/mokly/SKILL.md
The Mokly skill for Codex is current: .agents/skills/mokly/SKILL.md
```

Mokly replaces an earlier Mokly skill. It writes only `SKILL.md`, so other
files in the skill folder stay.

If `SKILL.md` holds another skill, Mokly keeps the file, reports
`agents-install-failed`, and continues with the next agent. To replace the
file, run the command with `--force`. The command exits `1` when Mokly could
not install the skill for an agent.

## Other agents

The [skills CLI](https://skills.sh) installs the same skill for Claude Code,
Codex, and other agents that read skills:

```shell
npx skills add mokly-ai/mokly --skill mokly
```

It copies the skill from the main branch of the Mokly repository.

## Options

| Option            | Meaning                                                 |
| ----------------- | ------------------------------------------------------- |
| `--global`        | Install in your home folder instead of this repository. |
| `--agent {agent}` | Install for one agent: `claude` or `codex`.             |
| `--force`         | Replace a `SKILL.md` that holds another skill.          |
