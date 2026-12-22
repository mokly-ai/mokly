---
title: "skills install"
description: "Add the Mokly skills to Claude Code and Codex."
section: "cli"
order: 7
---

## Add the skills

```shell
npx mokly skills install
```

The Mokly skills guide coding agents as they write and check your mockups.
Mokly adds every skill from your installed Mokly version to your repository.

| Agent       | File                             |
| ----------- | -------------------------------- |
| Claude Code | `.claude/skills/{name}/SKILL.md` |
| Codex       | `.agents/skills/{name}/SKILL.md` |

Mokly uses the nearest folder, from the current folder upward, that holds
`.git`. Without one, Mokly uses the current folder. Commit the files to share
the skills with everyone who works on the repository. If a folder in the
destination path is a symbolic link, Mokly installs at the linked location.

The command reads no configuration and needs no network. After you upgrade
Mokly, run the command again to update the skills.

## Install for all your repositories

```shell
npx mokly skills install --global
```

Mokly writes the same files in your home folder. The agents then load the
skills in every repository.

## Install for one agent

```shell
npx mokly skills install --agent claude
npx mokly skills install --agent codex
```

## Install one skill

```shell
npx mokly skills install --skill mokly
```

Use the skill name. If the name is unknown, Mokly lists the names you can use.

## Output

Mokly prints one line for each skill and agent that succeeds.

```text
Installed the mokly skill for Claude Code: .claude/skills/mokly/SKILL.md
The mokly skill for Codex is current: .agents/skills/mokly/SKILL.md
```

Mokly replaces an earlier copy when the name in its front matter matches the
skill being installed. It writes only `SKILL.md`, so other files in the skill
folder stay.

If `SKILL.md` holds another skill, Mokly keeps the file, reports
`skills-install-failed`, and continues with the next target. To replace the
file, run the command with `--force`. The command exits `1` if any target fails.

## Other agents

The [skills CLI](https://skills.sh) also installs Mokly skills for agents
that read them.

```shell
npx skills add mokly-ai/mokly --skill mokly
```

It copies the selected skill from the main branch of the Mokly repository.

## Options

| Option            | Meaning                                                 |
| ----------------- | ------------------------------------------------------- |
| `--global`        | Install in your home folder instead of this repository. |
| `--agent {agent}` | Install for one agent: `claude` or `codex`.             |
| `--skill {skill}` | Install one skill.                                      |
| `--force`         | Replace a `SKILL.md` that holds another skill.          |
