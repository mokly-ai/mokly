---
title: "Config"
description: "Choose source roots, a product renderer, styles, and review settings."
section: "authoring"
order: 1
---

## Add the configuration

Create `mokly.config.json`. Mokly searches upward for this file, or uses the
JSON file named by `--config`.

```json
{
  "colorSchemes": ["light", "dark"],
  "repoRoot": ".",
  "roots": [
    { "dir": "specs" },
    { "dir": "packages/ui/src", "path": "components" }
  ],
  "renderer": "specs/renderer.tsx",
  "stylesheets": [{ "match": "**/index.html", "stylesheets": ["app.css"] }],
  "review": { "base": "origin/main", "baseInstallScripts": false }
}
```

Filesystem fields resolve from the configuration's directory by default.
A part can set another base folder, as [Parts](/docs/authoring/config/#parts)
explains. Inputs stay inside `repoRoot`. The configuration contains data.
Product JavaScript runs in entry modules, the renderer, and the optional PostCSS
module. Mokly can also run Storybook's `main.*` to select source files.

## Source roots

A root selects authored files and determines their path prefix.

| Field         | Purpose                                                               |
| ------------- | --------------------------------------------------------------------- |
| `dir`         | Select a source directory relative to the base folder.                |
| `files`       | Select files with globs relative to `dir`. This field requires `dir`. |
| `path`        | Add a prefix to the derived catalogue paths.                          |
| `transparent` | Remove named directories from derived paths.                          |

The default root is `specs`. Default patterns include mockup modules,
Storybook stories, HTML screens, HTML components, HTML pages, YAML use cases,
and Markdown documents. With custom `files` globs, the globs determine the
entry shape. An ordinary matched JavaScript or TypeScript file is an entry
module. Every export of that module is inspected.

Mokly rejects a file that matches more than one configured root. Keep product
helpers outside the entry patterns unless they export a definition. Imported
helpers remain watched and protected source inputs.

## Storybook folder

`storybook` names the Storybook folder of a part. In a flat configuration, set
it at the top level. In a configuration with `parts`, set it in each part.
A part has at most one Storybook folder.

Set `storybook` to a folder path or an object. The path is relative to the
part's base folder. The object requires `config`, which holds the path, and
accepts an optional `url` for the published Storybook.

```json
{
  "storybook": {
    "config": ".storybook",
    "url": "https://storybook.example.com/"
  }
}
```

Without `storybook`, a part uses `.storybook` in its base folder when that
folder exists. Mokly does not look for `.storybook` in parent folders.

For preview file order, see
[Choose a Storybook folder](/docs/authoring/storybook/#choose-a-storybook-folder).
For URL setup and link behavior, see
[Link to your published Storybook](/docs/authoring/storybook/#link-to-your-published-storybook).

### Read stories from `main.*`

Set `storybook` and omit `dir` from a root to use the `stories` list in the
folder's `main.*`. A root without `dir` needs a part that sets `storybook`.
The default `.storybook` folder is not enough.

```json
{
  "storybook": ".storybook",
  "roots": [{}]
}
```

Mokly uses Storybook's loader to run `main.*` in Node before discovery.
Its imports resolve as in your Storybook, so `moduleResolution` settings do
not apply to them.
Only roots without `dir` use `main.*` to select source files.

In `stories`, a string gives a path or glob relative to the Storybook folder.
An object gives a `directory` relative to that folder and can include a
`files` glob relative to `directory`. Mokly selects only
`*.stories.{ts,tsx,js,jsx}` files.

In `stories` globs, `(a|b)` and `@(a|b)` each match one alternative.
`?(a|b)` matches zero or one. Mokly rejects patterns that it cannot convert,
including `*(...)`, `+(...)`, and `!(...)`.

If several `stories` entries match a file in the same root, Mokly uses the
first match. Mokly derives the catalogue path from that entry's directory
and applies `path` and `transparent`.

If Mokly cannot load `main.*` or read valid `stories`, it reports
`config-invalid` and names the file. Mokly runs discovery again in
`mokly serve` when you edit `main.*` or a local file that it imports.

## Rendering and styles

`renderer` names a consumer module that wraps the React screens and
components of its part. It receives a React node and returns React content, or
`{ node, resources }`. A React component that an HTML entry of another part
uses as a custom element renders with the renderer of its own part. Mokly
assembles the document and its head. Storybook uses its decorators. Pages own
their complete documents.

`colorSchemes` defaults to `["light"]`. A declared list includes `light` and
has no duplicates. Screens and components can restrict that set.

The first matching `stylesheets` rule of the entry's part supplies the links
for an entry. The rules of other parts do not apply.
Its `match` reads the entry route ending in `index.html`, before view axes are
added. Its shared list comes first, then `lightStylesheets` or
`darkStylesheets`, then the CSS that the renderer of the entry's part imports,
then the renderer CSS of each other part whose components the entry uses as
custom elements, then the entry's imported CSS. Use the string
`$componentStylesheets` in the shared list to place component declarations
there. Without that token, declarations follow the shared sheets. Local paths
and HTTP(S) stylesheet URLs are supported.

`postcss` names the consumer PostCSS module of a part, relative to the part's
base folder. See [styles](/docs/authoring/styles/).

## Resolve consumer modules

`moduleResolution` accepts `aliases`, `conditions`, `loaders`, `mainFields`,
`packageRoots`, `resolveExtensions`, and `sourcePackages`. These describe your
product's module layout. Mokly supplies no application-specific aliases.
React and React DOM resolve from the consumer. CSS imports use Mokly's delivery
rules.

Without `conditions`, esbuild applies its default `module` export condition. A
list replaces that default, so add `"module"` to your list to keep it. An empty
list removes it.

For loader settings, see [Loader choices](/docs/authoring/styles/#loader-choices).

Set `compiler` to `"vite"` to compile JavaScript with the project's Vite
setup. See [Vite](/docs/authoring/vite/) for installation and module settings.

### Workspace packages

Mokly looks for source files that match the build targets of workspace
package imports in the working tree and the Git base. Automatic detection
and `moduleResolution.sourcePackages` work with the default compiler and
the Vite adapter.
Configured entry and stories files, the renderer, and the PostCSS module
keep their exact paths.

If package lookup fails with the default compiler, Mokly uses the source file
of the export target that the import selects under its export conditions. For a
package without `exports`, every declared main field must map to the same source
file. TypeScript declaration files do not count.

After the Vite setup selects the package file, Mokly uses a matching
source file on each side of the comparison when one exists. Vite fails to
resolve the import if it needs an exported build file that is missing from
the working tree. The base render fails in the same way when the base installs
its own dependencies, because that installation has no untracked build files. To skip the package build, point a Vite alias or an export
condition such as `development` to source.

To detect the layout, Mokly reads `outDir` and `rootDir` from the package's
`tsconfig.json` and its `extends` files, also from an installed package. A
shared configuration can name folders of the package with `${configDir}`, such
as `"outDir": "${configDir}/dist"`. Both folders must be inside the package.
Otherwise, or when folders from an installed package or an absolute path give
no source, Mokly looks for the same path under `src` for targets in `dist`,
`lib`, `build`, or `out`. For example, `dist/button.js` can map to
`src/button.tsx`. With Yarn PnP, set both folders in the package's
`tsconfig.json`, because Mokly cannot read a configuration from a package there.

Use `moduleResolution.sourcePackages` to override automatic detection for a
workspace package. Use the `name` from its `package.json` as the key. For a
custom layout, map each build folder to its source folder. Use paths relative
to the package root.

```json
{
  "moduleResolution": {
    "sourcePackages": {
      "@acme/ui": { "esm": "source", "cjs": "source" }
    }
  }
}
```

Set the entry to `false` when the render needs the built files, for example
when the package build changes the code.

```json
{
  "moduleResolution": {
    "sourcePackages": {
      "@acme/ui": false
    }
  }
}
```

With `false`, track the built files in Git. The base render fails if those
files are missing.

Mokly tries layouts in order for each file.

- The base render tries the base commit's entry, then the working tree's
  entry, then automatic detection.
- The head render tries the working tree's entry, then automatic detection.

The first layout that finds a source file wins. If Mokly reaches `false`, it
uses the original package target and ends the search.

Mokly maps each workspace package `@import` of a stylesheet before a PostCSS
plugin such as Tailwind runs. The plugin resolves every other package name
itself, such as an import in a file that it inlines, or a name in
`@reference`, `@config`, or `@plugin`. Those names bypass automatic detection
and `sourcePackages`, so name the source file there by a relative path.

An invalid entry causes a `config-invalid` error. An entry that names one
build folder twice, such as `esm` and `./esm`, is invalid. The
`ignored-module` warning means that Mokly loaded a repository file that Git
ignores or that lies in a nested checkout or tracked submodule. The file can
be an import, a configured renderer, PostCSS module, or stylesheet, or a file
that the PostCSS configuration loads. It can also be an import path through a
symbolic link that Git ignores. A link that Git ignores on the path of a root,
the Storybook folder, or a preview file also gives this warning. A later base
cannot load that file or folder.

## Review and watch

`review.base` selects the Git base, with `origin/main` as its default.
`review.baseInstallScripts` enables lifecycle scripts for base dependency
installs. It defaults to `false` and only uses the working tree configuration.
Changes renders from the merge base and the working tree. It uses no committed
generated tree.

`watch.debounceMs` sets the delay that combines file events.
`watch.rules` adds ordered rules with `action` and repository-relative `paths`.
An action is `ignore`, `rebuild`, or `reload`. Required source inputs remain
watched under the source protection rules.

## Output

Serve keeps rendered documents in memory. `build --out` selects the static
output directory. Keep that directory ignored by Git.
The configuration declares no output directory and no build recipe.

## Configuration fields

| Field                       | Meaning                                                                                        |
| --------------------------- | ---------------------------------------------------------------------------------------------- |
| `roots`                     | The source roots of a flat configuration                                                       |
| `parts`                     | The parts of the catalogue, each with its own base folder and part fields                      |
| `repoRoot`                  | Repository root; the configuration directory is the default                                    |
| `colorSchemes`              | A unique set that includes `light`; the default is light only                                  |
| `stylesheets`               | Ordered route rules with shared and scheme-specific CSS, in a flat configuration               |
| `storybook`                 | The Storybook folder and an optional published URL, in a flat configuration                    |
| `renderer`                  | A local module that wraps React renders with product providers, in a flat configuration        |
| `postcss`                   | A local module that supplies consumer PostCSS plugins, in a flat configuration                 |
| `compiler`                  | `"mokly"`, the default, or `"vite"` to compile with the project's Vite setup                   |
| `moduleResolution`          | Consumer aliases, package roots, conditions, fields, extensions, loaders, and `sourcePackages` |
| `instanceNameProps`         | The props that name a story component use, in order                                            |
| `review.base`               | The Git ref used to find the comparison base                                                   |
| `review.baseInstallScripts` | Run lifecycle scripts for base dependency installs, default false                              |
| `watch`                     | Additional watch rules and the debounce interval                                               |

A configuration sets `parts` or the flat fields `roots`, `renderer`,
`postcss`, `stylesheets`, and `storybook`, not both. The
[Parts](/docs/authoring/config/#parts) section gives the error.

`compiler` also accepts an object with a required `name`. Only `"vite"`
accepts `config`, which names an optional Vite file:
`{ "name": "vite", "config": "mokly.vite.config.ts" }`.

Inputs stay inside `repoRoot`.
Before a Git operation, `repoRoot` must be the Git repository's top level.
A build with `--no-changes` can run without Git.

Use `--no-changes` on a build when a comparison is not needed.

### Parts

A part is one product of the catalogue, such as a site, an app, or a component
library. A flat configuration is one part. To add more products, list them in
`parts`, and put the part fields in each part. The other fields stay at the top
level and apply to every part.

```json
{
  "colorSchemes": ["light", "dark"],
  "parts": [
    {
      "dir": "apps/site",
      "roots": [{ "dir": "src/mockups" }],
      "renderer": "src/render.tsx"
    },
    {
      "dir": "packages/ui",
      "renderer": "renderer.tsx",
      "postcss": "postcss.config.mjs"
    }
  ]
}
```

| Field         | Meaning                                                                                                        |
| ------------- | -------------------------------------------------------------------------------------------------------------- |
| `dir`         | The base folder of the part, relative to the configuration file; the configuration's directory is the default  |
| `roots`       | The source roots of the part; the default is `specs` in the base folder                                        |
| `renderer`    | A local module that wraps the React renders of the part's entries                                              |
| `postcss`     | A local module that supplies consumer PostCSS plugins for the part                                             |
| `stylesheets` | Ordered route rules for the documents of the part's entries                                                    |
| `storybook`   | The Storybook folder of the part and an optional published URL; the default is `.storybook` in the base folder |

The paths of a part resolve from its base folder. This includes the root
directories, the renderer, the PostCSS module, the local stylesheet paths of
the rules, the Storybook folder, and the stylesheet paths that the part's
components declare. In a flat configuration, the base folder is the
configuration's directory. `repoRoot`, `parts[].dir`, `compiler.config`, and
`moduleResolution.packageRoots` always resolve from the configuration's
directory.

Each file belongs to the part of the root that matches it. The renderer, the
PostCSS module, the stylesheet rules, and the Storybook folder of a part apply
to the part's own entries. Under the Vite adapter, each part has its own Vite
setup, as [Use the project setup](/docs/authoring/vite/#use-the-project-setup)
explains.

Mokly reports `config-invalid` in these cases:

- `parts` is an empty list.
- The `dir` of a part does not name an existing directory inside `repoRoot`.
  It follows the same rules as the `dir` of a root.
- A configuration with `parts` also sets a part field at the top level. The
  message names the first such field, in the order `roots`, `renderer`,
  `postcss`, `stylesheets`, `storybook`:

```text
renderer: a configuration with parts sets this field in a part, not at the top level
```

A message names a part setting by its position in `parts`, such as
`parts[1].dir` or `parts[1].roots[0].dir`. A flat configuration keeps names
without a part, such as `roots[0].dir`.

Two parts cannot give two entries the same catalogue path. Two parts can use
the same stylesheet `match`.
