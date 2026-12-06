# Mokly Configuration Contract

Status: Mokly does not accept `parts` or `compiler` yet, and the top-level `vite` field still selects the compiler. [Milestone 3 of the configuration parts plan](../../plans/config-parts.md#milestone-3-parts-shape-and-path-bases) builds the parts shape, the base folder and the paths of each part, their checks, and the `compiler` field. `storybook` is still a root field. [Milestone 4 of the configuration parts plan](../../plans/config-parts.md#milestone-4-storybook-folder-on-the-part) moves it to the part. The parts do not have their own stylesheet rules, renderer, and PostCSS module yet. [Milestone 5 of the configuration parts plan](../../plans/config-parts.md#milestone-5-stylesheet-rules-of-each-part) builds the rules of each part, [Milestone 6 of the configuration parts plan](../../plans/config-parts.md#milestone-6-renderer-of-each-part-in-the-request-and-on-the-esbuild-path), [Milestone 7 of the configuration parts plan](../../plans/config-parts.md#milestone-7-renderer-of-each-part-in-vite-graphs), and [Milestone 8 of the configuration parts plan](../../plans/config-parts.md#milestone-8-renderer-of-each-part-in-keys-and-renderer-stylesheets) build the renderer of each part, and [Milestone 9 of the configuration parts plan](../../plans/config-parts.md#milestone-9-postcss-module-of-each-part) builds the PostCSS module of each part. The shipped schema still accepts some `storybook.url` values that the core rejects, such as `https://example.com:bad`, so an editor shows no error for them. The [Storybook URL schema item](../../plans/follow-ups/storybook-url-schema-host-rule.md) decides the host and port rule of the schema.

This page defines the fields, path resolution, and validation of the
[package contract](./mokly-package.md). The
[configuration parts contract](./mokly-configuration-parts.md) defines the two
shapes of a configuration and the fields of a part.

## Configuration Discovery

Mokly searches upward from the current working directory for
`mokly.config.json`, unless `--config` names another JSON file. Discovery
stops at the filesystem root and reports every directory it searched when
none is found. The configuration is data: the core reads it without Node.js.
No sidecar starts for it, except for the
[reads of `main.*` before discovery](./mokly-storybook-main.md#reads-before-discovery).

Repository-matching globs operate on repo-relative POSIX paths. The core validates
the file against the JSON Schema that the package ships as
`@mokly/mokly/config.schema.json`; a `$schema` property that names it gives
editors completion and inline validation. The schema and the core accept the
following contract. The part fields sit at the top level of the flat shape, or
in each part of `parts`:

- `roots`: the directories Mokly scans for HTML screens, components, pages,
  use cases, Markdown documents, entry modules, and stories files, each with
  optional file globs, a path prefix, and transparent directory names,
  defaulting to one `specs` root in the base folder of the part;
- `renderer`: the optional module that wraps the React screen and component
  renders of the part's entries with the product's providers;
- `postcss`: the optional PostCSS module of the part;
- `stylesheets`: declarative route-to-stylesheet rules for the documents of
  the part's entries;
- `storybook`: the [Storybook folder](./mokly-storybook.md#storybook-folders)
  of the part, with the optional URL of its published Storybook.

The top level holds `parts` and the catalogue-wide fields:

- `parts`: the parts of the catalogue in the parts shape, each with its base
  folder `dir` and the part fields;
- `repoRoot`: the repository root, defaulting to the config file's directory;
- `colorSchemes`: a light-only or light-and-dark rendering set;
- `moduleResolution`: the package roots, aliases, conditions, fields,
  extensions, loaders, and workspace package layouts that the
  [sidecar](./mokly-sidecar.md) bundles with;
- `compiler`: the [compiler](./mokly-configuration-compiler.md) of the
  catalogue, as a name or as an object with `name` and the options of that
  compiler: `"mokly"`, Mokly's own compiler, by default, or `"vite"`, the
  [Vite adapter](./mokly-vite-adapter.md), with an optional `config` path;
- `instanceNameProps`: the [naming props](./mokly-instance-ids.md#naming-props);
- `review.base`: the Git ref whose merge base with `HEAD` is the comparison
  base, defaulting to `origin/main`;
- `review.baseInstallScripts`: whether base dependency installs run lifecycle
  scripts, defaulting to false;
- `watch`: additional authored inputs and static assets for watched Serve,
  and the watch debounce `watch.debounceMs` in milliseconds, defaulting to 75.

The resolved config has one repository root, one sorted resolved source-file
set across every root of every part, and normalized repo-relative POSIX paths.
No field names an output directory, because no command writes into the
repository: `build` takes its output directory from `--out` under the
[static build contract](./mokly-export.md), `mokly-static/` at the repository
root by default, which Git must ignore, and `publish` builds into its own
directory outside the repository. The render cache is process memory, and the
base-side caches live in the operating system's cache directory under the
[architecture page](../architecture/rust-core.md#render-graph).

No default may encode `docs/mockups` as a mandatory location, product route
families, consumer design tokens, email-template paths, or a TypeScript
workspace layout. A conventional layout may be offered by an explicit
initializer or documented example, not hidden in runtime logic.

## Shape

The shipped [configuration schema](../../packages/mokly/config.schema.json)
defines the normative shape: every field, its type, and its accepted values.
The rules below define how Mokly resolves and applies the fields.

Filesystem fields resolve in both trees. `repoRoot`, `parts[].dir`,
`compiler.config`, and package roots resolve from the configuration directory.
`roots[].dir`, `storybook`, `renderer`, `postcss`, and local stylesheet paths
resolve from the base folder of their part, under the
[path bases of parts](./mokly-configuration-parts.md#paths).
Mokly removes `.`, `..`, and empty segments before resolving symbolic links,
so `link/../ui` names `ui`.
Equivalent spellings behave the same in every command. A validation message
repeats the authored value. Other messages use paths without `.` or `..`.
This order gives each field one meaning in the core, in the sidecar, and
on both sides of a comparison.

After validation, each use of `renderer` and `postcss` names the resolved
repository-relative file, including in messages. Resolving symbolic links
matches the paths of modules and their stylesheets in the sidecar graph.

`roots[].files` globs are relative to their root. `watch.rules[].paths` are
repository-relative POSIX globs. A stylesheet `match` applies to the catalogue
entry routes of its part's own entries, of the form `path/index.html`. For the
origin of
`moduleResolution.sourcePackages` folders, see [Source Packages](./mokly-configuration-module-resolution.md#source-packages).

Globs are case-sensitive POSIX globs:
`*` does not cross `/`, and `**` can cross directories. Stylesheet matchers
accept brace alternatives and character classes. A backslash does not escape
a character. Root-file validation and expansion apply to `roots[].files`.
An extglob opening (`@(`, `!(`, `+(`, `*(`, or `?(`) outside a character class
produces one `stylesheet-extglob` configuration warning per matcher. Its message is:

```text
stylesheet match <JSON-quoted-pattern> uses unsupported extglob syntax. Use brace alternatives such as "{a,b}" instead.
```

The warning leaves matching unchanged. Normal [strict warning handling](./mokly-build-warnings.md#strict-mode) applies.
The first matching stylesheet rule of the entry's part applies.
HTTP(S) stylesheet URLs are allowed. `colorSchemes` is a non-empty,
duplicate-free subset of `"light" | "dark"` that must include `"light"`; it
defaults to `["light"]` and normalizes to light-first order.

Shared `stylesheets` of a part apply to every screen and component view of the
part's entries on a matching route, with a matching `lightStylesheets` or
`darkStylesheets` list appended in declaration order; pages link their own
CSS. The shared list may contain
the `$componentStylesheets` token once; scheme-specific lists cannot contain
it. A `$`-prefixed string in a stylesheet list is a token, and this is the
only token. It places validated component-declared CSS links at that point; by
default they follow shared and precede scheme-specific links. The
[component stylesheets contract](./mokly-component-stylesheets.md) owns the
validation and placement rules, and
[imported CSS configuration](./mokly-configuration-imported-styles.md) owns
`postcss`, the loader boundary, and the bundling model.

## Validation

Mokly keeps the last value of a repeated JSON key.
Configuration accepts only the declared fields. An undeclared field fails with
`config-invalid` and `unknown configuration field: <field>`; no removed field
has a warning or a migration. Validation also rejects, with `config-invalid`
naming the setting and the path:

- path traversal in `dir`, `storybook`, `renderer`, `postcss`,
  `compiler.config`, package roots, or local stylesheets. Both lexical and
  real paths must stay inside the real `repoRoot`, including paths with `..`
  segments. Under Vite, `postcss` needs only the lexical check.
- a named Storybook folder or a part `dir` that is not an existing directory,
  naming the setting, as for `roots[].dir`;
- an empty `parts`, under the
  [parts checks](./mokly-configuration-parts.md#checks-and-messages);
- a `storybook.url` that is not an absolute `http:` or `https:` URL without
  a query, a fragment, or user info;
- a `renderer` or `compiler.config` path that is not an existing regular file;
- a `compiler` value outside the
  [compiler rules](./mokly-configuration-compiler.md#the-compiler-field);
- a configuration with `parts` and a top-level part field, under the
  [shape check](./mokly-configuration-parts.md#checks-and-messages);
- duplicate stylesheet `match` values in one part, and duplicate watch paths;
- a `$`-prefixed stylesheet string other than `$componentStylesheets`, or that
  token in a scheme-specific list or more than once;
- a watch path that cannot be classified safely;
- a `moduleResolution` value outside the
  [rules](./mokly-configuration-module-resolution.md#module-resolution),
  including an invalid
  [source package](./mokly-configuration-module-resolution.md#source-packages)
  entry.

In the parts shape, a message names a setting of a part with its part, such as
`parts[1].storybook`, under the
[setting names](./mokly-configuration-parts.md#checks-and-messages).

Path traversal uses one limit for every field. A second limit at the lexical
path of `repoRoot` was rejected, because a directory could then pass for one
field and fail for another.

An invalid source package entry fails as every other `moduleResolution` value
does. A warning that skips the entry was rejected, because a folder outside
the package root is unsafe, not only wrong.

Additional watch rules cannot override the package-owned classifications: the
rebuild of configured sources and modules, the reload for configured and
component-declared stylesheets and referenced resources, and the ignores for
dependency, build, test, and output directories, under the
[watch contract](./mokly-watch.md). Referenced authored HTML and other assets
become public only through the [referenced closure](./mokly-public-closure.md);
an authored HTML file is a catalogue entry only as a `.page.html` file or
through `definePage`.

## Git Boundary

Before a Git read, `repoRoot` must resolve through symlinks to the path that
`git rev-parse --show-toplevel` gives from that directory. A nested root fails
with `config-invalid` and names both paths. Serve without a comparison and
`build` without Changes work without Git. An explicit comparison keeps the
configuration error. Missing refs or history keep their command-specific
errors. `publish` requires a clean checkout under the
[upload contract](./mokly-upload.md).

## Layout

The recommended layout is a dedicated spec tree: the default root `specs`
holds screens, pages, documents, and use cases by product area, with
`renderer: "specs/renderer.tsx"` when React screens need providers. A
component library adds a second root over its source tree, such as
`{ dir: "packages/ui/src", path: "components" }`, so component mockups stay
beside component code. The documented alternative co-locates every mockup
beside the product code it describes, for example
`{ dir: "src/features", transparent: ["__mockups__"] }`; both layouts produce
the same catalogue paths under the [path contract](./mokly-paths.md). The
`.mockup.ts`, `.mockup.tsx`, `.screen.html`, `.component.html`, `.page.html`,
`.use-case.yaml`, and `.stories.*` names are the suffixes the default `files`
globs select; the file kinds are those of the
[HTML screens contract](./mokly-html-screens.md#file-kinds-without-javascript).

A catalogue of several products, each with its own renderer, PostCSS module,
stylesheet rules, or Storybook folder, lists one part for each product in
`parts`, under the [configuration parts contract](./mokly-configuration-parts.md).

## Roots

The [root field contract](./mokly-root-discovery.md#root-fields) defines
`dir`, `files`, `path`, `transparent`, and their defaults.
Each part has at most one Storybook folder. A part names it with its
`storybook` field: a folder path, or an object whose `config` field holds that
path and whose optional `url` gives the
[published Storybook](./mokly-storybook-links.md#the-storybook-url). A root
needs `dir` unless its part names a Storybook folder. Such a root takes its
[directories from `main.*`](./mokly-root-discovery.md#roots-from-main) of that
folder. Two parts can name one folder. They then share its preview, its read
of `main.*`, and, under the Vite adapter, its setup and its graph. The stories
of a part get the story URLs of that part's `url`.
Under the Vite adapter, the Storybook folder of a part selects the [setup of its files](./mokly-vite-adapter-folder-graphs.md#the-graph-of-each-file),
which the [optional file](./mokly-vite-adapter-storybook.md#the-optional-file) can change for each setup.
The [root discovery contract](./mokly-root-discovery.md#traversal-and-ownership)
defines traversal, folder-record ownership, filesystem races, and the source inventory.

Every matched file belongs to exactly one root, and to the
[part](./mokly-configuration-parts.md#membership-and-order) of that root. The
[root discovery contract](./mokly-root-discovery.md) defines overlap
diagnostics, including physical aliases. Overlapping directories are valid
when their file sets are disjoint. The
[static build contract](./mokly-export.md) confines the output directory of
`build` against the roots and the repository.
[Imported CSS](./mokly-configuration-imported-styles.md) defines `postcss` and
the loader boundary; public files use the
[referenced closure](./mokly-public-closure.md).

## Module Resolution

The [module resolution contract](./mokly-configuration-module-resolution.md)
defines `moduleResolution`, its source packages included.
