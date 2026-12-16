# Mokly Agent Skill

Status: The skill does not exist yet. Agent-first onboarding (`plans/agent-first-onboarding.md#milestone-4-agent-skill` in `mokly-ai/mokly-cloud`) writes it, ships it in the package, and has [`init`](./mokly-init.md) install it.

The Mokly agent skill teaches a coding agent the rules of Mokly authoring.
An agent reads it before each task on a Mokly catalogue, so that it does not
guess the rules. The skill is one Markdown file in the
[Agent Skills format](https://agentskills.io/specification), so each agent
that reads that format finds it in the folders below.

## Sources And Channels

- The source is `skills/mokly/SKILL.md` in the public repository
  `mokly-ai/mokly`.
- `@mokly/mokly` ships the same bytes at `skills/mokly/SKILL.md` of its
  package.
- [`mokly init`](./mokly-init.md#write-set) writes two copies of the packaged
  file at the project root: `.agents/skills/mokly/SKILL.md` and
  `.claude/skills/mokly/SKILL.md`.
- `npx skills add mokly-ai/mokly` finds the source file in the repository and
  installs it.

Decision: both channels, with the copy in the package as the source of
truth. The packaged copy matches the installed CLI version, and the skills
channel reaches agents that never run `init`. Rejected: the package only.
Rejected: a separate skills repository, which can drift from the installed
CLI.

Decision: `init` writes copies, not a symbolic link, because a symbolic link
fails in a Windows checkout without developer mode.

## Format

The file starts with YAML frontmatter, such as:

```yaml
---
name: mokly
description: "Use when you set up Mokly, or write, change or check a Mokly mockup or the Mokly configuration."
metadata:
  version: "0.30.0" # x-release-please-version
---
```

- `name` is `mokly`, the name of the skill folder, as the format requires.
- `description` says when an agent uses the skill: to set Mokly up, and to
  write, change or check a Mokly screen, component, page, document, use case
  or configuration. It holds at most 1024 characters, as the format requires.
- `metadata.version` is the version stamp.
- A Markdown body follows the frontmatter.

## Version Stamp

The stamp is the version of the `@mokly/mokly` package, as a string. The
source, the packed file and each copy that `init` writes carry the version of
the package that holds or wrote them. Release pull requests update the stamp
of the source with the package version, as they update the version literals
of the guides under the
[release management contract](./npm-release-management.md). The stamp line
carries the Release Please marker `x-release-please-version` as a YAML
comment.

## Content

The skill holds the rules that an agent needs on each task, and it links the
guides for the rest. It covers:

- setup: when the project has no Mokly configuration, run
  `npx @mokly/mokly init`, then install the dependencies;
- the entry kinds and their file names: HTML screens, components and pages,
  YAML use cases, Markdown documents, entry modules such as `.mockup.tsx`, and
  Storybook stories, and when to choose each kind;
- the configuration: `mokly.config.json`, its roots, the renderer module that
  supplies the product's providers, the stylesheets and the colour schemes;
- variants: the saved states of a screen or a component, such as empty,
  loading and error;
- links between entries: `mockLink`, `MockLink` and the links of HTML
  entries;
- related docs: the `relatedDocs` of each entry;
- the check loop: after each change, run the `mokly:check` script, or
  `mokly build --strict --no-changes` when the package has no such script.
  Fix each reported error and warning, and run the check again until it
  passes;
- the command that serves the catalogue for the person: the `mokly` script,
  or `mokly serve`.

Each guide link names the Markdown twin that the docs site serves for the
guide, such as `https://mokly.ai/docs/authoring/screens.md`. Each linked
guide ships in the same package version. The site serves the guides of the
newest version. So the skill also names `docs/guides/` in the installed
`@mokly/mokly` package, which holds the guides of the installed version. The
skill describes only the behaviour of its own package version, and no step
needs an account of a hosted service.

The skill names only the commands that the top-level
[help](./mokly-terminal-help.md#mokly) lists. Decision: the skill does not
name `mokly mcp`, because the [MCP contract](./mokly-mcp.md#command) keeps the
command hidden, and the command needs a running serve that `mokly connect`
sets up.

## AGENTS.md Block

`init` keeps one marked block in `AGENTS.md` at the project root. The block
points an agent that reads `AGENTS.md` to the skill and names the check. For
one package version it is the same in every project:

```markdown
<!-- mokly:start -->

## Mokly

This repository keeps its mockups as code with Mokly. Before you add or
change a mockup or the Mokly configuration, read the Mokly skill at
`.agents/skills/mokly/SKILL.md`. After each change, run the `mokly:check`
script and fix every error until it passes.

<!-- mokly:end -->
```

- The markers are `<!-- mokly:start -->` and `<!-- mokly:end -->`, each on a
  line of its own.
- `init` rewrites the lines from the start marker to the end marker. The rest
  of `AGENTS.md` stays as the project wrote it.
- The block holds nothing that differs between projects, such as a
  configuration path, a package manager or a version. So each run of one
  package version writes the same bytes. A project with two configurations
  gets one block.

## Related Docs

- [Mokly init](./mokly-init.md)
- [Packaged documentation](./mokly-package.md#packaged-documentation)
- [Guides contract](./mokly-guides.md)
