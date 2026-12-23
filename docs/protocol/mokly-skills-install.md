# Mokly Skills Installation

`mokly skills install` adds the Mokly skills to the skill folders of
Claude Code and Codex. The skills use the
[Agent Skills format](https://agentskills.io/specification).
[Terminal help](./mokly-terminal-help.md#mokly-skills-install) gives the exact
help of the command, and [terminal errors](./mokly-terminal-errors.md#rich-errors)
give the headline and the hint of its error.

## The Skills

Each `skills/{name}/SKILL.md` in the repository at build time is one embedded
skill. The folder name equals the top-level front matter `name`. The command
writes the exact bytes of the file from the release of the binary.

Decision: skills.sh lists the skills in this repository, and the binary
embeds every skill for offline installation. Rejected: skills.sh only or
`npx skills sync`, because they need a separate tool and use the current
repository content. Rejected: a separate repository or an online catalogue,
because the skills ship with the Mokly release that uses them.

The npm package does not ship the `skills/` folder.

## Command

```text
mokly skills install [--global] [--agent <AGENT>] [--skill <SKILL>] [--force]
```

| Option            | Meaning                                                  |
| ----------------- | -------------------------------------------------------- |
| `--global`        | Install in the home folder instead of the repository     |
| `--agent <AGENT>` | Install for one agent: `claude` or `codex`; default both |
| `--skill <SKILL>` | Install one skill by name; default all                   |
| `--force`         | Replace a `SKILL.md` that holds another skill            |

The command installs every embedded skill by default. `--skill` selects one
embedded skill by its name. An unknown `--skill` or `--agent` value fails with
`cli-invalid` and lists the accepted values: at the end of the plain line, and
in the rich hint, which the width rule never truncates. A repeated option
fails with `cli-invalid`, as for every command. The command reads no
`mokly.config.json` and uses no network. It runs on Linux, macOS, and Windows.

Decision: the command is `mokly skills install`, chosen by the user, because
Mokly ships several skills.
Rejected: `mokly skill install` and `mokly agents install` (earlier names), and `mokly init`.

## Scope

In project scope, the default, the root is the nearest folder, from the
current folder upward, that holds a `.git` entry. The entry can be a file or a
folder, so a Git worktree and a submodule also count. Without such a folder,
the root is the current folder.

With `--global`, the root is the home folder of the user. When the command
cannot find the home folder, it writes no file and fails.

## Targets

The command handles the selected skills in name order. For each skill, it
handles the selected agents in the order shown below. `--agent` selects one
agent for each skill. The command creates the missing folders of each target.

| Target      | `--agent` | Path under the root              |
| ----------- | --------- | -------------------------------- |
| Claude Code | `claude`  | `.claude/skills/{name}/SKILL.md` |
| Codex       | `codex`   | `.agents/skills/{name}/SKILL.md` |

The command follows symbolic links on the way to each target. A linked folder
receives the file at the link target.

Decision: the command follows links. Rejected: confining the writes to the
install root, because the file name and the text are fixed, a file of another
skill stays without `--force`, and users link skill folders on purpose.

Each target has one outcome:

- `SKILL.md` holds the same bytes as the embedded skill: the target is
  current, and the command writes nothing.
- No `SKILL.md`: the command writes it.
- The top-level YAML `name` of `SKILL.md` equals the selected skill's name:
  the command replaces it.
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
because the user or another tool wrote it. A file with the same skill name
is replaced without `--force`, so that the command also updates the skill
after an upgrade.

## Output

Standard output has one line for each target that succeeds, in target order.
In project scope, the path is relative to the root. In global scope, the path
starts with `~/`.

```text
Installed the {name} skill for {agent}: {path}
The {name} skill for {agent} is current: {path}
```

A write and a replacement both give the `Installed` line. A current target
gives the `is current` line.

## Errors

Each failed target, and a missing home folder, writes one error with the code
`skills-install-failed` to standard error, in the plain or the rich form of
[terminal errors](./mokly-terminal-errors.md). Its detail is one of these. A
row with a hint puts it after the detail in plain output and on the rich hint
line, which the width rule never truncates. The other rows use the hint of
the code.

| Cause                                  | Detail                                   | Hint                              |
| -------------------------------------- | ---------------------------------------- | --------------------------------- |
| A `SKILL.md` of another skill          | `{path} holds another skill.`            | `Run with --force to replace it.` |
| A folder or the file cannot be written | `Mokly could not write {path}: {cause}`  |                                   |
| `--global` and no home folder          | `Mokly could not find your home folder.` |                                   |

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
