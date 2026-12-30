# Comparison Package Selection

Status: Package imports can still select a source for a configured stylesheet. The configured stylesheet follow-up (`plans/follow-ups/configured-stylesheet-package-imports.md`) covers exact paths for these imports. The `ignored-module` warning misses Git-ignored files that only a page-render `require` loads. See the page-render require follow-up (`plans/follow-ups/ignored-module-page-render-requires.md`). A repository file that an installed package first loads during a render is not yet an input of the base key, so an equal key can still reuse the head document. See the late load follow-up (`plans/follow-ups/vite-late-repository-loads-reuse-head-document.md`).

This page defines where the [comparison sides](./mokly-comparison.md#sides)
resolve JavaScript and CSS packages. The [dependency contract](./mokly-base-dependencies.md)
defines dependency identities, installs, and fallback reasons.

## JavaScript Package Selection

The [repository mapping](./mokly-sidecar-modules.md#source-and-dependency-files)
keeps repository-owned workspace and local directory packages on the side
being rendered. The [dependency contract](./mokly-base-dependencies.md#dependency-identity)
defines the supported package managers and the installation cache key.
Third-party dependencies follow three tiers:

1. The base's lockfile and manifest identities equal the working tree's under
   Git's clean conversion: the bundle resolves third-party dependencies from the
   working tree's `node_modules` through the module resolution settings. This
   tier needs no install and gives no unsupported-manager warning.
2. They differ: the base's dependencies are installed into a bounded cache
   under the
   [installation rules](./mokly-base-dependencies.md#installation-and-bundle-settings),
   and the bundle resolves third-party dependencies from there.
3. The install cannot run, because the machine is offline, the package manager
   is unsupported, or the time limit passes; the install lacks a
   [used dependency directory](./mokly-base-dependencies.md#installation-and-bundle-settings);
   or an importer's directory lookup is not mapped: working
   dependencies apply and the `base-dependencies` warning names the selected
   lockfile when one exists and gives the fallback reason.

## Workspace Package Sources

After lookup of a bare package specifier and repository mapping, Mokly
checks for a source file on the side being rendered. This rule applies to
the head and the base. A link from the installation to a workspace package
uses the manifest and files of the side being rendered. A configured file
keeps its exact path, including when a package import reaches it. This
includes local stylesheets named in the configuration.

1. The target must be a repository path outside `node_modules`. The nearest
   `package.json` above the target, within the repository, must have a
   `name`, and the first value of a repeated `name` counts. Its directory is
   the package root.
2. Try the layouts of the package in the [layout order](#layout-order). A
   layout maps build folders to source folders inside the package root.
   Match the build folder against the target path that the package declares,
   relative to the package root.
3. For a target under a build folder of a layout, try the same relative path
   under its source folder. When build folders of one layout nest, use the
   longest one that holds the target. For a `.js`, `.mjs` or `.cjs` target,
   replace the extension with each resolve extension that ends in `.tsx`,
   `.ts`, `.jsx`, `.js`, `.mts`, `.cts`, `.mjs`, or `.cjs`, in the
   configured order. For other targets, keep the file name.
4. Load the first matching regular source file on that side. If no layout
   gives one, keep the original target. When Node selects a target for a
   restored runtime require or a synchronous PostCSS require, keep an
   existing build file on the selected side. Use the source rule if that
   side lacks the build file. A missing repository-mapped JavaScript target
   fails with `module {path} has no source in this side`. The message names
   `moduleResolution.sourcePackages` when lookup by package name reaches a
   target below a subfolder of the package root. An entry of `false`
   suppresses the hint when lookup reaches it.

When lookup for a bundled JavaScript import fails, Mokly recovers the source
of the one export target that esbuild selects. The target follows the order of
the matched export key under the active conditions: `default`, `node`, `import`
or `require` for the kind of the import, and the configured
[conditions](./mokly-configuration-module-resolution.md#conditions), or
`module` when that field is omitted. An active target that is `null` or invalid
ends the walk, and an array skips such an entry. For a package without
`exports`, Mokly tries the declared main fields for an import of the package
root, and the layout order must map all of them to the same source file. Mokly
never recovers a TypeScript declaration target. Without a source file, it keeps
the native error. For a require that Node loads, the recovery starts only after
`MODULE_NOT_FOUND`, and the layout order must map all declared targets of the
matched export key to the same source file.

Decision: the bundled recovery reads only the active target, so it loads no source that
the package blocks for the import. Rejected: all declared targets must agree,
because an inactive target, such as `types`, then stops a valid import.

Under the [Vite adapter](./mokly-vite-adapter.md#replaced-settings), the
project's Vite setup does the lookup. When the setup, or Mokly's bundle of
the Vite config file, selects a file for a bare package specifier, Mokly
applies this rule to that file on the head and the base. The rule reads the
specifier after the setup applies its aliases. For an importer inside a
workspace package, the
[aliases of the folder that owns the package](./mokly-vite-adapter-folder-graphs.md#workspace-package-aliases)
apply first to a specifier that names no package. A setup alias whose target
is a path keeps that target, as a relative import does. When Node loads a module
for the Vite config at run time, such as the target of a computed `require`,
and when it loads React and React DOM, Mokly keeps an existing build file on
the selected side, as in step 4. Mokly never externalizes a repository file,
so a workspace package that the setup's `ssr.external` names still compiles
through the setup and gets its source as every other import does.
`resolveExtensions` has no effect under the adapter, so step 3 tries `.tsx`,
`.ts`, `.jsx`, and `.js`, in this order.

The lookup recovery above does not apply under the adapter. When the working
tree has no build file, Vite's own package lookup selects no file, and Vite
fails with its own error, such as `Failed to resolve entry for package`. A
base with its own installed dependencies fails in the same way for a
Git-ignored build file, because its installation copies only tracked files. A
plugin of the setup that returns the path of a missing build file selects that
file, so the rule applies to it on both sides. Both sides compile the source
when an export condition, such as `development`, or an alias in the Vite setup
points to the source.

Decision: under the adapter, the rule applies to the file that the setup
selects, so both compile paths load the same source file. Rejected: the build
file that the setup selects, because a base that lacks it then fails, and a
recovery when the setup selects no file, because it copies Vite's export rules.

## Repository Files Of Installed Packages

Under the Vite adapter, Node loads each
[external dependency](./mokly-vite-adapter.md#module-graph) and its imports.
On the base, the repository mapping also applies to these imports. When Node
selects a file of another repository root, it loads the file with the same
relative path in the base sources. This covers `import`, `import()`, `require`,
and a computed name, also when the Vite setup loads the package first.

- A package import of a file in the base sources uses a result inside these
  sources first. Otherwise, it starts at the matching folder of the selected
  installation. The base manifest gives the target of a `#` import.
- Step 4 above gives the file. When the base lacks the build, Node loads the
  source as it is. A `.tsx` or `.jsx` source, or a TypeScript source in a Node
  release without type stripping, fails with
  `module {path} has no build in this side, and Node cannot load its source {source}`.
- The base never loads the file of the working tree in place of a missing one.

The bytes of the repository files that Node selects during evaluation are inputs
of the base [document keys](./mokly-shell-delivery.md#document-keys) that hold
their installed module. The files are no imports of the module graph, so a
stylesheet among them links to no document. The head keys do not hold them, and
the comparison renders both sides of such a document.

## Layout Order

The working configuration is the `mokly.config.json` of the working tree,
and the base configuration is the same file in the base commit. An entry of
[`moduleResolution.sourcePackages`](./mokly-configuration-module-resolution.md#source-packages)
applies to the package whose `package.json` `name` equals its key. A side
that holds no such package outside `node_modules` ignores the entry and gives
no warning. Decision: a key is a package name. A folder key was rejected,
because it stops matching the base when a pull request moves the package
folder.

Each side tries the layouts of a package in this order:

- The base tries the entry of the base configuration, then the entry of the
  working configuration, then the detected layout.
- The head tries the entry of the working configuration, then the detected
  layout.

A configuration without an entry for the package adds no layout. The first
layout that gives a source file wins. An entry `false` ends the order where
it stands, and the side keeps the original target. So a base whose own entry
is `false` keeps its build files, also when the working entry names folders.
An entry with folders is one complete layout, and Mokly adds no detected
folder to it, so the entry shows the whole layout in one place.

Decision: the base tries its own entry, then the working entry, for each
file. Only the base's own entries were rejected, because the pull request
that adds an entry would then lose Changes when its base already imports the
package. One entry for each package was rejected, because a pull request
could then not correct a wrong entry of its base.

The detected layout reads `outDir` and `rootDir` from the package root's
`tsconfig.json` and the configurations that it extends. When both are known
and both stay inside the package root, `outDir` is the build folder and
`rootDir` is its source folder. Otherwise the convention applies: `dist`,
`lib`, `build` and `out` directly under the package root are build folders,
each with the source folder `src`.

An `extends` value is a relative path, an absolute path, or a package name:

- `.` and `..` name the `tsconfig.json` of that folder.
- An absolute path inside a [supplied repository root](./mokly-sidecar-modules.md#source-and-dependency-files)
  names the same relative path on the side being rendered.
- A package name uses the [base file list](./mokly-sidecar-extends.md#base-files)
  of the sidecar, up to the root of the side. A present file ends the lookup
  when every reader selects it. An `exports` target does not end it, and
  neither does the written path in a package with a `tsconfig` field.
- A path below `node_modules` reads the selected installation of the side,
  with the source precedence and the repository mapping of its packages. The
  values of an installed file start from its real folder.

An unreadable reference makes both inherited folders unknown. Later references
and local compiler options can supply them. A reference is unreadable when the
side does not hold its file, when a
[rule of the sidecar](./mokly-sidecar-extends.md#unreadable-chains) makes it
unreadable, or when its possible base files give different folders. A package
name is unreadable while a Yarn PnP file exists on the side in a folder above
the configuration that names it, or above the configuration directory.

A shared reference is `.`, `..`, a value that starts with neither `./` nor
`../`, or a value that leads into `node_modules` or outside the repository.
When a chain with a shared reference gives no source file, Mokly tries the
layout that the chain gives with every shared reference unreadable. This second
read follows a value such as `.config/base` as a relative path.
Decision: a shared configuration often serves only the type check, while a
bundler builds `src` to `dist`. The shared folders alone were rejected, because
such a package would then lose the source that the convention finds.
Decision: possible base files with different folders are unreadable. A choice
by lookup order was rejected, because a wrong choice can load another source.

## Ignored Modules

When Changes runs, Mokly gives one `ignored-module` configuration warning for
each repository file outside `node_modules` that the head loads and a later base
cannot load. These loads count:

- a bundled import, a CSS `@import`, and a module that Node loads for PostCSS
- a stylesheet that a PostCSS plugin reports as an exact file dependency
- a configured renderer, PostCSS module, or local stylesheet, and a local
  stylesheet that a component declares

A reported path through a symbolic link uses the status of its first link.
When a PostCSS load reports both the written path and its target, Mokly checks
both paths separately. It also checks both paths of a configured renderer or
PostCSS module. A bundled import that reaches its file through a symbolic link
outside `node_modules` gives a warning with the written path when Git ignores
the link. In a chain of links, Mokly checks the path at each link. The import
gives no warning when it also finds the file without the link, such as by a
later target of a `paths` pattern or as an installed package. It also gives none
when Mokly cannot tell how the compiler found the file, such as when a Vite
plugin answers the import itself, or when one module imports the file both
through the link and without it with Vite. A link in a nested checkout or
submodule gives no such warning. Two
[spellings of one file](./mokly-git.md#file-listings) give one warning. Changes
runs in `build` and `publish` without `--no-changes`, and in Serve when it
classifies Changes.

| Git status of the file          | Warning                                                                               |
| ------------------------------- | ------------------------------------------------------------------------------------- |
| Tracked                         | None                                                                                  |
| Untracked and unignored         | None                                                                                  |
| Ignored                         | `module {path} is ignored by Git, so a later base cannot load it`                     |
| In an unignored nested checkout | `module {path} is inside the nested repository {dir}, so a later base cannot load it` |
| In a tracked submodule          | `module {path} is inside the submodule {dir}, so a later base cannot load it`         |

`{path}` and `{dir}` are repository-relative POSIX paths. `{dir}` names the
nested checkout or submodule directory. For an ignored file reached by a
package-name import below a subfolder of the package root, Mokly adds
`; set moduleResolution.sourcePackages for {package}` when no `false` entry
ends the layout order. `{package}` is the name in the workspace package's
`package.json`. A configured or declared file never gets this addition,
because no entry can change its path.

A module gives no warning when every load of the file uses Mokly's PostCSS
require by package name and the layout order maps it to a source file that
the outer repository tracks or can add.
[Strict mode](./mokly-build-warnings.md#strict-mode) counts the warning.

A later base reads only the outer repository's commit. The next commit can
include an untracked and unignored file. A nested checkout enters that
commit as a gitlink, which holds only the other repository's commit ID.
