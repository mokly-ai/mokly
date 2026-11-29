# Vite Adapter Storybook Setup

Status: When the roots name several Storybook folders, the rule that Mokly calls the optional file only once for each folder is not available yet. The stylesheets of the renderer and the configured and declared stylesheets still use a setup without a folder, which calls the optional file once more. Their setup waits for decision 18e-7, and the [Storybook setup documentation milestone](../../plans/storybook-support.md#milestone-30-storybook-setup-on-vite-documentation) writes its answer. Under `@storybook/nextjs-vite`, a folder whose parent is not the source root does not get the Next.js dotenv values of its parent yet. When its `main.*` gives no `nextConfigPath`, Next.js loads the config and the dotenv files of the source root. A relative `nextConfigPath` also resolves from the source root. The [Next.js plugin directory item](../../plans/follow-ups/nextjs-vite-config-root.md) fixes both cases.

This page continues the [Vite adapter contract](./mokly-vite-adapter.md). It
defines Storybook's setup under the adapter, the optional file, the mocks of
`sb.mock()`, and the file writes and the telemetry of Storybook in the sidecar.
The [folder graph rules](./mokly-vite-adapter-folder-graphs.md)
define a catalogue whose roots name several
[Storybook folders](./mokly-storybook.md#storybook-folders).

## Storybook's Merged Setup

Under the adapter, each Storybook folder of the roots has Storybook's merged
Vite setup. Mokly loads it with Storybook's own preset loader, from the
presets that the folder's `main.*` gives: its framework, its addons, and its
own presets. As in Storybook's Vite builder, the setup starts from the Vite
config of the folder's parent, or from the file that the `viteConfigPath`
builder option names, and it adds the plugins of the `viteCorePlugins`
presets. Then each `viteFinal` hook of the presets changes the setup, in
Storybook's order. The Vite root of the setup is the parent of the folder, as
in the folder's own Storybook. A relative `viteConfigPath` also resolves from
that parent, where the folder's own Storybook starts by default. The presets
get the configuration type `DEVELOPMENT`, which matches the command and the
mode of the [setup rules](./mokly-vite-adapter.md#the-setup). The
[input rules](./mokly-vite-adapter-inputs.md#inputs-and-serve) name the
inputs of this setup.

A root without the `storybook` field uses the default `.storybook` folder when
that folder exists, under the
[Storybook folder rules](./mokly-storybook.md#storybook-folders). The default
folder turns on Storybook's merged setup, as a folder that the field names
does. A project that wants the app setup returns `app()` from the
[optional file](#the-optional-file).

Decision: the default folder selects Storybook's merged setup, as a named
folder does, because its stories already get its preview, and stories must
match Storybook. Storybook's setup only for a root's `storybook` field was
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
  reads for the source root.
- Each other `env` preset, such as one of `main.*`, an addon, or the
  framework, then sets its values in Storybook's preset order.
- After the presets of a folder load, the process environment is the same as
  before.

A read of one `import.meta.env.STORYBOOK_{name}` value gives the value of the
folder. Each other read of `import.meta.env`, also a read of the whole object,
gives the value that Vite gives for the setup of the folder, such as its
`VITE_*` values and `MODE`. Under `@storybook/nextjs-vite`, Next.js loads
dotenv files for the setup of each folder. The Next.js config of the setup
reads these values. The env values that the framework defines for the stories
of the folder hold them too, and no values of another folder.

Decision: each folder gets the values that its own Storybook reads when it
runs from its package, and the `env` presets keep their values. Rejected: one
set of values from the source root for every folder, Vite's values without
Storybook's env plugin, which drop the values of `env` presets, and a process
for each folder.

Decision: Vite builds `import.meta.env` for each setup, and only the reads of
named `STORYBOOK_*` values get Storybook's values. Storybook's definition of
the whole object was rejected for the server, because it hides the `VITE_*`
values and `MODE` of each folder, and an object read then gives each value in
extra quotes.

## The Optional File

`vite.config` names the optional file. Its default export comes from
`defineMoklyVite` of `@mokly/mokly/vite`. Mokly calls the default export once
for each setup: once for a catalogue with one Storybook folder or none, and
once for each Storybook folder when the roots name several. Each call gets one
object with these fields:

- `storybookFolder` is the absolute path of the setup's Storybook folder in the
  source root of the side, or `undefined` without a folder.
- `app()` loads the app setup: the Vite config of the folder's parent, or of
  the configuration directory without a folder.
- `storybook()` loads the merged Storybook setup of the folder. Without a
  folder, it fails, and `bundle` fails with `bundle-failed`.

Each loader loads its setup only when the default export calls it. Each call
returns one setup. That setup compiles every module that its entries import,
also a module that the entries of another folder import too.

Decision: the optional file lets a project avoid a broken Storybook release
in each folder, and a catalogue with one folder keeps one call. Storybook's
merged setup without the optional file was rejected.

## Mocks

Under Storybook's setup, the `sb.mock()` calls of a folder's preview file
apply as in the folder's own Storybook. A mock reaches every module that Vite
compiles for the stories of the folder, also a shared file and an installed
package that Vite compiles. With one Storybook folder, one
[setup](./mokly-vite-adapter.md#the-setup) compiles every JavaScript entry. So
a mock also reaches every module that Vite compiles for a screen or another
JavaScript entry. A mock reaches no stories of another folder, under the
[folder graph rules](./mokly-vite-adapter-folder-graphs.md). Storybook's own
rules find the calls and give the mock of each module:

- A `__mocks__` file that Storybook's rules find for the mocked module
  replaces that module. As in Storybook, the real path of the resolved file
  selects where the rules look. For a file in a `node_modules` folder, they
  look in the `__mocks__` folder of the Vite root under the package name. For
  each other file, and for an absolute specifier, they look in the
  `__mocks__` folder beside the file.
- Without such a file, an automock replaces each export, or a spy wraps each
  export when the call asks for spies.

Automocks and spies work in Node, as in Storybook's browser runtime. A sidecar
keeps one spy registry for its process. So `clearAllMocks()` of
`storybook/test` clears the spies of every folder.

Storybook's automock transform cannot transform every module. An example is a
module with an `export *` declaration. A module that Storybook cannot automock
runs without a mock, as in the folder's own Storybook, and no spy records its
calls. A `__mocks__` file of such a module works, because it replaces the
module.

Decision: Storybook's own mock rules apply, so stories render with the mocks
of their own Storybook. A Mokly copy of `sb.mock()` was rejected. Decision:
one spy registry serves every folder of a process. A registry for each folder
was rejected, because it needs a change to Storybook's test library.

An installed package that a preview's `sb.mock()` names compiles through the
setup of the folder, also when the setup would give it to Node. So the mock
can reach it. The mock applies to the file that the setup of the folder
resolves for the package name in Mokly's server environment, also when
Storybook's browser resolution gives another file. So an automock wraps the
server build of the package, whose exports can differ from its browser build
in rare packages.

An automock or a spy of a CommonJS package fails to evaluate, because Vite
cannot run a CommonJS file in its module runner. The failure is
`bundle-failed`, as for every other
[evaluation failure](./mokly-sidecar.md#bundling). A `__mocks__` file of such
a package works, because it replaces the package.

Decision: a mocked package compiles in Vite, because a package that Node
loads gets no plugin of the setup, and so no mock. A Node loader hook was
rejected, because Node keeps one copy of a package for the process, so its
mock would reach the stories of every folder.

Decision: the mock follows the package name to the file of the server, as
`storybook dev` does for a package that it pre-bundles. So the mock reaches
each tested package shape, and the server keeps the file that Node can run.
Rejected: a rule that both resolutions give one file, a warning when they
differ, the browser file for each mocked package, which can fail in Node, and
a choice for each package.

No plugin of the setup sees an import inside an installed package that Node
loads. So a mock does not reach an import of the mocked module inside such a
package. A project can compile such a package in Vite with `ssr.noExternal` in
the [optional file](#the-optional-file). Decision: the project chooses the
packages that compile in Vite, because a Vite compile of each importer of a
mocked module fails for a CommonJS importer.

When the optional file returns `app()` for a Storybook folder, the setup has
no mock plugins. So the `sb.mock()` calls of the folder's preview file have no
effect, and Mokly gives no warning. The
[`storybook-mock-without-vite`](#mocks-without-the-adapter) warning applies
only when the Vite adapter is off. Decision: an `app()` setup gives no warning
for the calls, because a new warning under the adapter fails a `--strict`
build.

### Mocks Without The Adapter

When the Vite adapter is off, `sb.mock()` calls have no effect. Mokly finds
the `sb.mock()` calls of each selected preview file without running the file,
as Storybook's builders find them. Each preview file with at least one call
gives one `storybook-mock-without-vite` configuration
[warning](./mokly-build-warnings.md#record). Its subject is the configuration
file. Its message is:

```text
preview file {preview} calls sb.mock(), which has no effect without the Vite adapter. Turn on the Vite adapter, or remove the sb.mock() calls.
```

`{preview}` is the JSON-quoted repository-relative path of the preview file,
such as `".storybook/preview.ts"`. The
[strict rule](./mokly-build-warnings.md#strict-mode) counts the warning.

Decision: Mokly finds the calls without running the preview file, because the
preview file does not run before the bundle. A Mokly copy of `sb.mock()` on
the esbuild path was rejected, because Storybook's own plugins give
`sb.mock()` under the adapter.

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
  [Vite adapter inputs](./mokly-vite-adapter-inputs.md), and
  [Vite adapter folder graphs](./mokly-vite-adapter-folder-graphs.md)
- [Storybook stories](./mokly-storybook.md) and
  [Storybook story setup](./mokly-storybook-setup.md)
- [Build warnings](./mokly-build-warnings.md)
- [Render sidecar](./mokly-sidecar.md)
