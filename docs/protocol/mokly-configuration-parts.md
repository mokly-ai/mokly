# Configuration Parts

Status: Mokly does not accept `parts` or `compiler` yet. [Milestone 3 of the configuration parts plan](../../plans/config-parts.md#milestone-3-parts-shape-and-path-bases) builds the parts shape, the base folder and the paths of each part, the checks, the setting names, and the `compiler` field. `storybook` is still a root field, and a root without it uses `.storybook` in the repository root. [Milestone 4 of the configuration parts plan](../../plans/config-parts.md#milestone-4-storybook-folder-on-the-part) moves it to the part, with the default folder in the base folder of the part. The parts do not have their own stylesheet rules, renderer, and PostCSS module yet. [Milestone 5 of the configuration parts plan](../../plans/config-parts.md#milestone-5-stylesheet-rules-of-each-part) builds the rules of each part, [Milestone 6 of the configuration parts plan](../../plans/config-parts.md#milestone-6-renderer-of-each-part-in-the-request-and-on-the-esbuild-path), [Milestone 7 of the configuration parts plan](../../plans/config-parts.md#milestone-7-renderer-of-each-part-in-vite-graphs), and [Milestone 8 of the configuration parts plan](../../plans/config-parts.md#milestone-8-renderer-of-each-part-in-keys-and-renderer-stylesheets) build the renderer of each part, and [Milestone 9 of the configuration parts plan](../../plans/config-parts.md#milestone-9-postcss-module-of-each-part) builds the PostCSS module of each part.

This page continues the [configuration contract](./mokly-configuration.md). A
part is one product of a catalogue, such as a site, an app, or a component
library, with its own setup. This page defines the two shapes of a
configuration, the fields of a part, the base of each path, the part of each
file, and the names of settings in messages.

## Shapes

A configuration has one of two shapes:

- The flat shape holds the part fields at the top level. It is one part. Its
  base folder is the directory of the configuration file.
- The parts shape lists its parts in `parts`, an array of part objects. Each
  part holds its base folder, `dir`, and the part fields.

The part fields are `roots`, `renderer`, `postcss`, `stylesheets`, and
`storybook`. Only a part of `parts` has `dir`. The catalogue-wide fields are
`$schema`, `repoRoot`, `colorSchemes`, `instanceNameProps`, `compiler`,
`moduleResolution`, `review`, and `watch`. They sit at the top level in both
shapes, and no part has them.

This flat configuration lies two folders below the repository root:

```json
{
  "repoRoot": "../..",
  "roots": [{ "dir": "specs" }],
  "renderer": "renderer.tsx",
  "postcss": "postcss.config.mjs",
  "stylesheets": [{ "match": "**/*.html", "stylesheets": ["styles.css"] }],
  "storybook": {
    "config": ".storybook",
    "url": "https://storybook.example.com/"
  }
}
```

This configuration at the repository root has two parts:

```json
{
  "colorSchemes": ["light", "dark"],
  "moduleResolution": { "packageRoots": ["."] },
  "parts": [
    {
      "dir": "apps/site",
      "roots": [{ "dir": "src/mockups", "files": ["**/*.mockup.{ts,tsx}"] }],
      "renderer": "src/render.tsx",
      "stylesheets": [
        { "match": "**/*.html", "stylesheets": ["styles/base.css"] }
      ]
    },
    {
      "dir": "packages/ui",
      "roots": [{ "dir": "specs" }],
      "renderer": "renderer.tsx",
      "postcss": "postcss.config.mjs",
      "stylesheets": [{ "match": "**/*.html", "stylesheets": ["styles.css"] }]
    }
  ]
}
```

Decision: the part is the unit of setup. Each product has its own base folder,
roots, renderer, PostCSS module, stylesheet rules, and Storybook folder, and
the top level keeps only the settings for the whole catalogue. A simple
configuration keeps the flat shape. A configuration uses one shape only, so
that each part field has one place. A renderer that routes by entry path, in a
third configuration or in a root configuration with copied rules, was
rejected, because it needs glue code that joins the products and copies of
their rules. A configuration that includes other configuration files was
rejected, because it adds a second mechanism for the setup of each product,
next to the Storybook folders, and it is close to one configuration for each
Storybook, which the Storybook decisions rejected. Override fields on each
root, next to the top-level fields, were rejected, because each setting then
has two places and a rule for which one wins.

## Part Fields

- `dir`: the base folder of the part, from which every path of the part
  resolves. It is relative to the configuration file. It defaults to the
  directory of the configuration file.
- `roots`: the [roots](./mokly-root-discovery.md#root-fields) of the part. A
  part without `roots` has one root, `specs`, in its base folder.
- `renderer`: the optional
  [renderer module](./mokly-rendering.md#renderer-module) of the part. It
  wraps the React screen and component renders of the part's entries.
- `postcss`: the optional
  [PostCSS module](./mokly-configuration-imported-styles.md#postcss-module) of
  the part.
- `stylesheets`: the [stylesheet rules](./mokly-configuration.md#shape) of the
  part. They apply only to the documents of the part's own entries.
- `storybook`: the [Storybook folder](./mokly-storybook.md#storybook-folders)
  of the part, as a folder path or as an object with `config` and an optional
  `url`. The [roots contract](./mokly-configuration.md#roots) says how the
  parts and their roots use the folder.

A part has no name and no id. A message names a part by its index, under the
[setting names](#checks-and-messages). Decision: `parts` is an array of parts
without names, because several rules use its order, and no rule needs a name.

## Paths

These paths resolve from the base folder of their part:

- `roots[].dir`;
- `renderer` and `postcss`;
- the local paths of the `stylesheets` rules;
- the `storybook` folder, and, for a part without the field, the default
  Storybook folder `.storybook`, under the
  [Storybook folder rules](./mokly-storybook.md#storybook-folders);
- the stylesheet paths that the components of the part
  [declare](./mokly-component-stylesheets.md#declaration-and-local-inputs).

These paths resolve from the configuration directory: `repoRoot`,
`parts[].dir`, `compiler.config`, and `moduleResolution.packageRoots`. The
`roots[].files` globs stay relative to their root, `watch.rules[].paths` to the
repository root, and the `moduleResolution.sourcePackages` folders to their
package root. React, React DOM, Vite, and the
[first lookup of `@storybook/react`](./mokly-storybook-main.md#the-framework-lookup)
resolve from the configuration directory for every part.

Decision: every path of a part resolves from its base folder, also a path that
a component declares, so that a product keeps the paths of its own folder. A
package lookup keeps one start, because one side has one React runtime.

## Membership And Order

Each root belongs to its part. Each matched file belongs to the part of its
root. An entry and its variants belong to the part of their source file. For
an entry module, that file is the module that exports the definition.

The configuration order is the order of the parts, then the order of the roots
in each part. The flat shape has one part, so its configuration order is the
order of its roots. [Discovery](./mokly-root-discovery.md#traversal-and-races)
walks the roots in configuration order. The roots of every part merge into one
catalogue under the [path contract](./mokly-paths.md#roots).

## Catalogue-Wide Fields

The catalogue-wide fields apply to every part.

Decision: `moduleResolution` is catalogue-wide. Settings for each part were
rejected, because the esbuild path compiles a side with one set of resolution
options and one React runtime, so settings for each part need one compile for
each part. Under the Vite adapter, each setup
[replaces most of these settings](./mokly-vite-adapter.md#replaced-settings).

Decision: `instanceNameProps` is catalogue-wide, because a use takes its name
where it renders, and a screen of one part can render a story component of
another part. The [naming props](./mokly-instance-ids.md#naming-props) rule
gives the rejected alternative.

Decision: `compiler` is catalogue-wide, so one compiler serves every part of a
side, and its options, such as the optional file, serve every setup. A
compiler for each part was rejected, because the parts render each other's
components and record those uses, and a registered value of one compiler
cannot reach a module of another compiler. Storybook keeps one builder for
each Storybook too, and it mixes builders only through composition, which
shares nothing between the composed Storybooks. A generation that mixes the
compilers was rejected too, with or without declaring keys on Mokly's own
compiler, because Mokly's own compiler then loses its bundle cache and its
edit plans.

Decision: `$schema`, `repoRoot`, `colorSchemes`, `review`, and `watch` are
catalogue-wide. `$schema` and `repoRoot` describe the whole file and its one
repository. The read model holds one scheme set, and an entry can opt out of a
scheme, so a scheme set for each part was rejected, because the read model and
its consumers would then need one set for each part. Each side of a comparison
has one `review` base, and one watcher serves the catalogue with the
repository-relative paths of `watch`.

## Checks And Messages

`parts` holds one part or more. The `dir` of a part must name an existing
directory inside `repoRoot`. It follows the existence, traversal, and symbolic
link rules of the `dir` of a [root](./mokly-root-discovery.md#root-fields)
and of a [Storybook folder](./mokly-configuration.md#validation), so the three
directory fields accept the same directories. An empty `parts` fails with
`config-invalid` and names `parts`. A `dir` that is not an existing directory
fails with `config-invalid` and names its setting, such as `parts[1].dir`.

Decision: an empty `parts` and a missing base folder fail, as an empty `roots`
and a missing root `dir` do, and the three directory fields share one set of
rules. Rejected: separate rules for each directory field, because they can
drift apart, and no checks of their own, because a missing `dir` then shows
only through the errors of the paths below it, which do not name `dir`.
Rejected: an empty `parts` read as one default part, because the
configuration then holds a part that it does not list, and an empty `parts`
with a warning, because `build` and `publish` still fail on the empty
catalogue. A warning that skips a part with a missing base folder was rejected
too, because the catalogue then loses the entries of a product.

A configuration with `parts` and a top-level part field fails with
`config-invalid`. The message names the first such field in this order:
`roots`, `renderer`, `postcss`, `stylesheets`, `storybook`.

```text
{field}: a configuration with parts sets this field in a part, not at the top level
```

The shipped schema rejects the same configuration, so that an editor shows the
error.

A message names a setting by its JSON path. In the parts shape, the path starts
with the part, such as `parts[1].renderer` or `parts[1].roots[0].dir`. A flat
configuration keeps the paths without a part, such as `roots[0].dir`.

A collision between two parts gives the error of the same collision inside one
part: [`duplicate-path` and `case-collision`](./mokly-paths.md#diagnostics) for
entry paths, [`duplicate-folder`](./mokly-folders.md#diagnostics) for folder
records, the [root overlap](./mokly-root-discovery.md#glob-validation) and the
[duplicate root directory](./mokly-root-discovery.md#root-fields) for roots,
and the
[stylesheet route collision](./mokly-imported-styles-errors.md#build-build-invalid)
for stylesheet routes. Two parts can use the same stylesheet `match`.

## Related Docs

- [Configuration](./mokly-configuration.md)
- [Root discovery](./mokly-root-discovery.md)
- [Paths](./mokly-paths.md)
- [Component stylesheets](./mokly-component-stylesheets.md)
- [Imported CSS configuration](./mokly-configuration-imported-styles.md)
