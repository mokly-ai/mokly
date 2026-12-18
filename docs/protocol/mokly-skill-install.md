# Mokly Skill Installation

`mokly skill install` adds the Mokly agent skill to the skill folders of
Claude Code and Codex. The skill is one `SKILL.md` file in the
[Agent Skills format](https://agentskills.io/specification). It tells a
coding agent how to author and check Mokly mockups, and where the installed
package keeps the guides.
[Terminal help](./mokly-terminal-help.md#mokly-skill-install) gives the exact
help of the command, and [terminal errors](./mokly-terminal-errors.md#rich-errors)
give the headline and the hint of its error.

## The Skill

The skill is `skills/mokly/SKILL.md` of the `mokly-ai/mokly` repository. Its
frontmatter `name` is `mokly`. The `mokly` binary holds the bytes of that file
from its own release, and the command writes exactly those bytes.

The skill is version-neutral. It names no release, and it reads the guides of
the installed package at `node_modules/@mokly/mokly/docs/guides/`. Without
that folder, it reads the guides of the `main` branch on GitHub. The skill is
one file, so the binary holds all of it.

Decision: one `mokly` skill in this repository, which skills.sh lists, and the
same file in the binary, which the command copies offline. Rejected:
instructions to run `npx skills add` only, because they need a third-party
command and install the file of `main`, not of the installed release.
Rejected: a command that runs `npx skills add`, because it needs the network,
sends telemetry, and clones the repository. Rejected: a plugin marketplace of
each agent, because it installs for the user only and needs two manifest
formats.

The npm package does not ship the `skills/` folder.

## Command

```text
mokly skill install [--global] [--agent <AGENT>] [--force]
```

| Option            | Meaning                                                  |
| ----------------- | -------------------------------------------------------- |
| `--global`        | Install in the home folder instead of the repository     |
| `--agent <AGENT>` | Install for one agent: `claude` or `codex`; default both |
| `--force`         | Replace a `SKILL.md` that holds another skill            |

A repeated option fails with `cli-invalid`, as for every command. The command
reads no `mokly.config.json` and uses no network. It runs on Linux, macOS,
and Windows.

Decision: the command is `mokly skill install`, chosen by the user.
Rejected: `mokly agents install`, because it suggests setting up the agents.
Rejected: `mokly skill`, because it names the group without an action.
Rejected: `mokly skill add`, because `add` could mean creating a new skill.
Rejected: `mokly init`, because it suggests initializing the project.

## Scope

In project scope, the default, the root is the nearest folder, from the
current folder upward, that holds a `.git` entry. The entry can be a file or a
folder, so a Git worktree and a submodule also count. Without such a folder,
the root is the current folder.

With `--global`, the root is the home folder of the user. When the command
cannot find the home folder, it writes no file and fails.

## Targets

The command handles the targets in this order:

| Target      | `--agent` | Path under the root             |
| ----------- | --------- | ------------------------------- |
| Claude Code | `claude`  | `.claude/skills/mokly/SKILL.md` |
| Codex       | `codex`   | `.agents/skills/mokly/SKILL.md` |

`--agent` limits the run to one target. The command creates the missing
folders of a target.

Each target has one outcome:

- `SKILL.md` holds the same bytes as the skill of the binary: the target is
  current, and the command writes nothing.
- No `SKILL.md`: the command writes it.
- A `SKILL.md` whose top-level YAML `name` is `mokly`: the command replaces it.
- A folder at the `SKILL.md` path fails with a write error, also with `--force`.
- Any other `SKILL.md` file stays, and the target fails. With `--force`, the
  command replaces it.

The name comes from a closed front matter block at the start of the file.
LF and CRLF line endings are accepted. Invalid YAML, including duplicate
keys, leaves the name unknown.

The command writes only `SKILL.md`. Other files in the skill folder stay. A
reader of `SKILL.md` sees the old file or the new file, never part of one.
On Unix, a new file uses the normal file mode under the process umask. A
replacement keeps the permissions of the existing regular file.
A failed target does not stop the run. The command goes on with the next
target.

Decision: the command copies the file. Rejected: a symbolic link to a shared
copy, because a Windows user can need extra rights to make one, and a
committed link breaks in each other checkout.

Decision: a `SKILL.md` of another skill stays unless `--force` is given,
because the user or another tool wrote it. A `SKILL.md` of an earlier Mokly
skill is replaced without `--force`, so that the command also updates the
skill after an upgrade.

## Output

Standard output has one line for each target that succeeds, in target order.
In project scope, the path is relative to the root. In global scope, the path
starts with `~/`.

```text
Installed the Mokly skill for Claude Code: .claude/skills/mokly/SKILL.md
The Mokly skill for Codex is current: .agents/skills/mokly/SKILL.md
```

A write and a replacement both give the `Installed` line. A current target
gives the `is current` line.

## Errors

Each failed target, and a missing home folder, writes one error with the code
`skill-install-failed` to standard error, in the plain or the rich form of
[terminal errors](./mokly-terminal-errors.md). Its detail is one of these:

| Cause                                  | Detail                                                        |
| -------------------------------------- | ------------------------------------------------------------- |
| A `SKILL.md` of another skill          | `{path} holds another skill. Run with --force to replace it.` |
| A folder or the file cannot be written | `Mokly could not write {path}: {cause}`                       |
| `--global` and no home folder          | `Mokly could not find your home folder.`                      |

`{path}` has the form of the output lines. `{cause}` is `it is a folder` for
a folder at the file path. Other write failures show the operating system's
message.

Decision: one code for each failure of the command, because automation
branches on the code, and the detail names the cause. Rejected: `cli-invalid`
for a skill of another tool, because the arguments are valid.

## Exit Status

The command exits `0` when each target succeeds, also when each target is
current. It exits `1` when any target fails. Invalid arguments exit `1` with
`cli-invalid` before the command reads or writes a file.

## Related Docs

- [CLI help and version bytes](./mokly-terminal-help.md)
- [CLI terminal compatibility and errors](./mokly-terminal-errors.md)
- [Mokly guides](./mokly-guides.md)
