# Vite Adapter Storybook Setup

Status: CI tests only Storybook 10.6.2, the floor of the tested Storybook range `^10.6.2`, and no newer Storybook 10 release. The version range item (`plans/follow-ups/vite-version-range-ci.md`) decides how CI tests the newest release of the range.

This page continues the [Vite adapter contract](./mokly-vite-adapter.md). It
defines Storybook's setup under the adapter, the fonts of `next/font`, the
optional file, and the file writes and the telemetry of Storybook in the
sidecar. The [folder graph rules](./mokly-vite-adapter-folder-graphs.md)
define a catalogue whose parts have several setups, such as several
[Storybook folders](./mokly-storybook.md#storybook-folders).

## Storybook's Merged Setup

Under the adapter, each Storybook folder of the parts has Storybook's merged
Vite setup. Mokly loads it with Storybook's own preset loader, from the
presets that the folder's `main.*` gives: its framework, its addons, and its
own presets. As in Storybook's Vite builder, the setup starts from the Vite
config of the folder's parent, or from the file that the `viteConfigPath`
builder option names, and it adds the plugins of the `viteCorePlugins`
presets. Then each `viteFinal` hook of the presets changes the setup, in
Storybook's order. The Vite root of the setup is the parent of the folder, as
in the folder's own Storybook. A relative `viteConfigPath` also resolves from
that parent, where the folder's own Storybook starts by default. Under
`@storybook/nextjs-vite`, that parent is also the default folder of the
Next.js project. A `nextConfigPath` in `main.*` selects the folder of that
path instead, and a relative one resolves from the parent too. The presets
get the configuration type `DEVELOPMENT`, which matches the command and the
mode of the
[setup rules](./mokly-vite-adapter-setups.md#command-mode-and-root). The
[input rules](./mokly-vite-adapter-inputs.md#inputs-and-serve) name the
inputs of this setup.

A `main.*` file or a preset can also [write a file that it finds with
`require.resolve`](./mokly-vite-adapter-setups.md#files-that-a-setup-finds-with-requireresolve).
Mokly sees when they read such a file through `fs`, also through a stream or an
open file. So the file must keep its state after the read, as a file that they
load. Otherwise, the setup fails as changed during the compile.

A part without the `storybook` field uses `.storybook` in its
[base folder](./mokly-configuration-parts.md#paths) when that folder exists.
The default folder turns on Storybook's merged setup, as a folder that the
field names does. Both follow the
[`main.*` rules](./mokly-storybook-main.md#the-main-file). A project that wants
the app setup returns `app()` from the [optional file](#the-optional-file).

Decision: the default folder selects Storybook's merged setup, as a named
folder does, because its stories already get its preview, and stories must
match Storybook. Storybook's setup only for a part's `storybook` field was
rejected.

When Mokly cannot load the Storybook setup of a folder, `bundle` fails with
`bundle-failed`, as for every setup that does not
[load](./mokly-vite-adapter.md#loading-vite). An example is a framework that
does not use Storybook's Vite builder. The message names the folder and says
that the optional file can return `app()`. When Storybook's preset loader
fails, the message also names the installed Storybook version and the tested
Storybook range, `^10.6.2`. Decision: such a folder fails under the rule in
force, and the message names the way out. A new error was rejected.

Mokly removes Storybook's browser-only plugins from the setup, such as the
plugins of Storybook's browser entry, docgen, globals, and build statistics.
Decision: a render in Node does not need these plugins. Keeping every plugin
of Storybook's setup was rejected.

Under Storybook's setup, Vite's server environment also resolves imports with
the conditions that Storybook's setup gives its browser environment:
`storybook`, `stories`, and `test`. Decision: a package's `storybook` export
then resolves as in Storybook. Vite's server conditions alone were rejected,
because a story could then import another file than in its own Storybook.

### Storybook Env Values

The stories of each folder get the `STORYBOOK_*` values of their own
Storybook:

- The values of a folder are the `STORYBOOK_*` values that Vite loads for the
  folder's parent, as for a Vite build of that directory.
- They replace only the `STORYBOOK_*` values that Storybook's common preset
  gives.
- Each other `env` preset, such as one of `main.*`, an addon, or the
  framework, then sets its values in Storybook's preset order.
- Storybook's common preset also loads the dotenv files of the folder's parent,
  and not those of the source root, into the process environment. Storybook's
  loader reads them in its own order, and it keeps each value that the process
  already has. The parent supplies these files also when it has no
  `package.json`, where the folder's own Storybook can read those of the
  installation instead. The later hooks of the presets, such as `viteFinal`, read these
  values under every framework.
- After the presets of a folder load, the process environment is the same as
  before.

A read of one `import.meta.env.STORYBOOK_{name}` value gives the value of the
folder. Each other read of `import.meta.env`, also a read of the whole object,
gives the value that Vite gives for the setup of the folder, such as its
`VITE_*` values and `MODE`. Under `@storybook/nextjs-vite`, Next.js then loads
the dotenv files of the [Next.js project](#storybooks-merged-setup) of each
folder. A value that Storybook's loader read from the folder's parent wins over
these files, also in their references to other values. So in development, a name
in both `.env.development` and `.env.local` of the parent has the value of
`.env.development`, as in the folder's own Storybook. The Next.js
config of the setup reads these values. The env values that the framework
defines for the stories of the folder hold them too, and no values of another
folder.

Decision: each folder gets the values that its own Storybook reads when it
runs from its package, and the `env` presets keep their values. Storybook's
own loader reads the files, so its order and its syntax hold. Rejected: one
set of values from the source root for every folder, Vite's values without
Storybook's env plugin, which drop the values of `env` presets, a process
for each folder, and a copy of the file order of Storybook's loader.

Decision: Vite builds `import.meta.env` for each setup, and only the reads of
named `STORYBOOK_*` values get Storybook's values. Storybook's definition of
the whole object was rejected for the server, because it hides the `VITE_*`
values and `MODE` of each folder, and an object read then gives each value in
extra quotes.

### Next.js Fonts

Under `@storybook/nextjs-vite`, the font modules of `next/font/google` and
`next/font/local` have a server form. Each gives the font object of the
folder's own Storybook, with fields such as `className`, `variable`, and
`style`. Mokly names a `next/font/local` font from the
[logical name](./mokly-sidecar-modules.md#source-and-dependency-files) of each
of its font files and from its font options. So the class names and the font
family of a local font are equal in every checkout folder and on both sides of
Changes.

Decision: a local font takes its name from logical names, because identical
inputs give identical bytes and the checkout folder is not an input. The names
of Storybook's development server were rejected, because they hash the
absolute path of each font file.

The font CSS reaches each document through
[style collection](./mokly-sidecar.md#style-collection), which keeps each
`@font-face` rule that a render uses, also for a font that the render uses
only through its `style` object. Each font file of `next/font/local` is a
delivered [asset](./mokly-imported-assets.md#asset-urls-in-documents). The CSS
of a Google font comes from the fetch of the framework's plugin, so a compile
that loads it needs the network, as in the folder's own Storybook. Its font
files stay on Google's origin. So a
Mokly Cloud publication (`docs/protocol/cloud/catalogue-delivery.md#headers-and-cache`),
whose policy loads fonts only from its own origin, shows the fallback font.

Decision: the font CSS goes through style collection, which already filters
the CSS of style libraries and replaces asset tokens in it, so each document
shows the font of its own Storybook with no file write. Rejected: the failure,
and a fallback font with a warning, with or without a time limit on the fetch,
because the warning fails `--strict`. Also rejected: a stylesheet for the
fetched CSS, Google's font files as Mokly assets, and a cache of fetched
fonts, because each needs a new kind of stylesheet, asset, or cache, CSS only
from the mocked font responses of Next.js, which each project must give, and
a server form inside the framework's plugin, which waits for a Storybook
release.

## The Optional File

`compiler.config` names the optional file. Its default export comes from
`defineMoklyVite` of `@mokly/mokly/vite`. Mokly calls the default export once
for each setup of the parts, under the
[setup rules](./mokly-vite-adapter-setups.md#the-setup-of-each-part): once for
each Storybook folder of the parts, and once for each app setup. Each call
gets one object with these fields:

- `storybookFolder` is the absolute path of the setup's Storybook folder in the
  source root of the side, or `undefined` without a folder.
- `setupFolder` is the absolute path, in the source root of the side, of the
  folder whose Vite config `app()` loads: the parent of the setup's Storybook
  folder, or the base folder of the part for an app setup. A setup that
  several parts share has one `setupFolder`.
- `app()` loads the app setup: the Vite config of `setupFolder`.
- `storybook()` loads the merged Storybook setup of the folder. Without a
  folder, it fails, and `bundle` fails with `bundle-failed`.

Each loader loads its setup only when the default export calls it. Each call
returns one setup. That setup compiles every module that its entries import,
also a module that the entries of another setup import too.

Decision: the optional file lets a project avoid a broken Storybook release
in each folder, and a catalogue with one setup keeps one call. Storybook's
merged setup without the optional file was rejected.

Decision: each call names the folder of its setup in `setupFolder`, so one
optional file can change each setup in its own way, also two app setups.
Rejected: no new field, because the file then changes every app setup in the
same way, and the base folder of an app setup only, because a Storybook setup
then has no value. Rejected: a list of the base folders of the parts that use
the setup, which is harder to match than one path, and an optional file or a
value for each part, because a setup that several parts share then needs a
rule that picks one of them.

## Mocks

The [Storybook mock rules](./mokly-vite-adapter-storybook-mocks.md) define how
the `sb.mock()` calls of a preview file apply under Storybook's setup, and the
warning for these calls when the Vite adapter is off.

## Writes And Telemetry

Mokly's use of Storybook writes no file, as the
[sidecar rules](./mokly-sidecar-modules.md#authoring-and-evaluation) require.
This rule covers the load of Storybook's merged setup and its presets, the
[mocks](#mocks), and, also when the adapter is off, the load of Storybook's
portable stories and each read of `main.*`. So the sidecar creates no
Storybook cache folder, and the Storybook framework of a folder changes no
file of the project, such as a lockfile or a PostCSS config file. When the
preset of `@storybook/nextjs-vite` would repair a PostCSS config whose
`plugins` field lists plugin names, Mokly makes the same repair in memory and
gives the repaired config to Vite. This holds wherever that preset enters the
setup, also as a preset of another framework. The config file and its imports
stay compile inputs.

Storybook's telemetry is off in the sidecar, also when the environment or
`main.*` turns telemetry on, and when a preset sends a telemetry event. This
holds also for a forced event from an ES module or a CommonJS preset. So the
sidecar sends no Storybook telemetry. Mokly changes no value of `process.env`
to turn telemetry off, so the presets and the stories read the values that the
process got, such as `STORYBOOK_DISABLE_TELEMETRY`.

## Related Docs

- [Vite adapter](./mokly-vite-adapter.md),
  [Vite adapter setups](./mokly-vite-adapter-setups.md),
  [Vite adapter inputs](./mokly-vite-adapter-inputs.md), and
  [Vite adapter folder graphs](./mokly-vite-adapter-folder-graphs.md)
- [Storybook stories](./mokly-storybook.md) and
  [Storybook story setup](./mokly-storybook-setup.md)
- [Build warnings](./mokly-build-warnings.md)
- [Render sidecar](./mokly-sidecar.md)
