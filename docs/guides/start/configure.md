---
title: "Configure"
description: "Tell Mokly which authored files belong to the catalogue."
section: "start"
order: 3
---

## Start from the init configuration

For a single package, `npx @mokly/mokly init` writes `mokly.config.json` in
the current directory:

```json
{
  "$schema": "./node_modules/@mokly/mokly/config.schema.json"
}
```

`$schema` lets your editor check the fields. Without `roots`, the
configuration uses `specs` as its source root. To write the configuration at
another path, pass `--config` to `init`, as [init](/docs/cli/init/) shows.
When the configuration lies in a folder below the top level of your Git
repository, `init` also writes `repoRoot`, so that Mokly reads Git from that
top level.

## Point Mokly at your files

To configure Mokly by hand, create `mokly.config.json` in the repository
root. An empty configuration uses `specs` as its source root.

```json
{}
```

Mokly searches upward from the current directory for this file. Use
`--config path/to/mokly.config.json` to select another JSON file.
Filesystem paths in the configuration are relative to that file by default.
A catalogue with several products, such as an app and a component library,
lists them under `parts`. The paths of each part are relative to the part's
base folder. See [Parts](/docs/authoring/config/#parts).

## Add another root

Each root selects authored files and supplies their catalogue path prefix.

```json
{
  "$schema": "./node_modules/@mokly/mokly/config.schema.json",
  "roots": [
    { "dir": "specs" },
    { "dir": "packages/ui/src", "path": "components" }
  ],
  "colorSchemes": ["light", "dark"]
}
```

The default file set includes HTML screens, components, and pages, Markdown
documents, YAML use cases, TypeScript mockup modules (`.mockup.ts` and
`.mockup.tsx`), and Storybook stories.
Each matched file belongs to one root. A path override in its metadata can
replace its file-derived catalogue path.

Read [Config](/docs/authoring/config/) for every field.
Continue with [Your first screen](/docs/start/your-first-screen/).
