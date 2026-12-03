# Vite Adapter Storybook Mocks

Status: The entries without a Storybook folder still run in the graph of the first Storybook folder, so the mocks of its preview reach them. [Milestone 10 of the configuration parts plan](../../plans/config-parts.md#milestone-10-each-parts-own-vite-setup) gives each part without a folder the app setup of its base folder. With the adapter off, Mokly does not find an `sb.mock()` call yet when a TypeScript wrapper such as `as` surrounds its argument, `sb`, or `sb.mock`, or when `+` joins its module name. The [mock scan item](../../plans/follow-ups/storybook-mock-scan-type-assertions.md) finds the wrapped calls.

This page continues the
[Vite adapter Storybook setup](./mokly-vite-adapter-storybook.md). It defines
the mocks of `sb.mock()` under the adapter, and the warning for these calls
when the adapter is off.

## Mocks

Under Storybook's setup, the `sb.mock()` calls of a folder's preview file
apply as in the folder's own Storybook. A mock reaches every module that Vite
compiles in the graph of the folder, also a shared file and an installed
package that Vite compiles. That graph compiles the stories and the other
JavaScript entries of each part with that folder, under the
[setup rules](./mokly-vite-adapter-setups.md#the-setup-of-each-part). So a
mock also reaches every module that Vite compiles for a screen or another
JavaScript entry of such a part. A mock reaches no module of another graph,
such as the stories of another folder or the entries of a part with an app
setup, under the [folder graph rules](./mokly-vite-adapter-folder-graphs.md).
Storybook's own rules find the calls and give the mock of each module:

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
the [optional file](./mokly-vite-adapter-storybook.md#the-optional-file).
Decision: the project chooses the packages that compile in Vite, because a
Vite compile of each importer of a mocked module fails for a CommonJS
importer.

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

## Related Docs

- [Vite adapter](./mokly-vite-adapter.md) and
  [Vite adapter Storybook setup](./mokly-vite-adapter-storybook.md)
- [Vite adapter folder graphs](./mokly-vite-adapter-folder-graphs.md)
- [Build warnings](./mokly-build-warnings.md)
- [Render sidecar](./mokly-sidecar.md)
