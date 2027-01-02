# Vite Adapter Setups

Status: Some Vite configs load in Mokly but fail in Vite. Mokly can find a file that a config imports through the path settings of a `tsconfig.json` or `jsconfig.json`, and Vite's default loader does not use these settings. The config import mapping item (`plans/follow-ups/vite-config-tsconfig-mapping.md`) decides whether Mokly keeps this. The error of a failed setup can name the caller of a module that an earlier setup loaded, or of some generated modules. The cached and generated module item (`plans/follow-ups/vite-setup-error-misses-cached-and-generated-modules.md`) records the fix. Each `import` of an ES module that a plugin loads through Node counts as one that runs while the module starts, also an `import()` that runs later. The late import item (`plans/follow-ups/vite-es-module-late-imports-count-as-start-imports.md`) decides this rule.

This page continues the [Vite adapter contract](./mokly-vite-adapter.md). It
defines the setup of each part, the app setup, and the command, the mode, and
the Vite root of each setup. The
[folder graph rules](./mokly-vite-adapter-folder-graphs.md) define the compile
of a catalogue with two or more setups.

## The Setup Of Each Part

Each [part](./mokly-configuration-parts.md) of the configuration of a side has
one setup:

- A part with a [Storybook folder](./mokly-storybook.md#storybook-folders) has
  [Storybook's merged Vite setup](./mokly-vite-adapter-storybook.md#storybooks-merged-setup)
  of that folder.
- A part without a Storybook folder has the app setup of its
  [base folder](./mokly-configuration-parts.md#paths).

Parts with one setup share it. So the parts with the same Storybook folder
share the setup of that folder, and the parts without a folder that have the
same base folder share the app setup of that folder. The entry modules, the
stories files, and the renderer of a part compile with the setup of the part.
The selected preview file of a folder compiles with the setup of that folder.
The [optional file](./mokly-vite-adapter-storybook.md#the-optional-file) can
change each setup.

A catalogue with one setup has one module graph, which compiles every entry
module, stories file, renderer, and selected preview file. A catalogue with two
or more setups has one graph for each setup, under the
[folder graph rules](./mokly-vite-adapter-folder-graphs.md#folder-graphs).
Every graph of a side uses one React runtime. The
[evaluation rules](./mokly-vite-adapter.md#evaluation-and-one-react-runtime)
say how a setup selects it, and the
[folder graph rules](./mokly-vite-adapter-folder-graphs.md#the-graph-of-each-file)
say which setup selects it when the parts have two or more setups.

When the Storybook folder of a setup changes while Mokly transforms the files
of one published stylesheet, Mokly transforms all of them once more, so that
they use one setup. When the folder changes again during that second run, Mokly
publishes the result, which can mix two setups, and the next build transforms
the files again.

Decision: each part has its own setup, so the stories of a part compile as its
own Storybook compiles them, and the entries of a part without a Storybook
folder compile as its own Vite app compiles them. Parts with one setup share
one graph, so each module loads once in that graph. Rejected: the app setup
for every catalogue, a setup file that the project writes, and two setups for
one part.

## The App Setup

The app setup of a folder uses the first Vite config file in that folder in Vite's file name order.
Vite's defaults apply when there is no file. Mokly loads the same ES module and CommonJS config files as
Vite's default loader. As in Vite, a module hook of the project can answer each import of a config.

## Command, Mode, And Root

Mokly loads each setup with Vite's command `serve` and Vite's mode
`development`. Unless the process sets `NODE_ENV`, it is `development` for
each setup load, transform, evaluation, and render, also after a restore. The
esbuild path keeps the inherited value. Unless the setup sets a root, the Vite
root is the parent of the setup's Storybook folder, or the base folder of the
part for the app setup of a part without a Storybook folder.

Decision: one command and one mode give one render behaviour for Serve,
`build`, and both sides. The development JSX runtime also gives invocation
source. A Vite command and mode that follow the Mokly command were rejected.

## The Load Of The PostCSS Config

Vite starts to load the PostCSS config when it makes its server, and it does not
wait for the end. Mokly waits for the end of that load before it uses the setup.
So the evidence of the setup holds the same files in each load: each repository
file that the config imports while it loads, and each lookup of its plugins. An
edit of such a file loads the setup again.

A config can write a file while it loads, and import that file. A file that
changed after the setup started to load the config is no input of the setup, and
a later edit of it does not load the setup again. This is also true for a file
that an author saved in this short time, until the next load of the setup. A
write after the end of the load is a change like [each other write of the
setup](./mokly-vite-adapter-inputs.md).

`tsx` loads a TypeScript config and the files that it imports, and a setup can
also call `tsx` itself. Each such file is an input under its own name, without
the query that `tsx` adds to it. When a setup calls the `require` of `tsx`, such a
file that changed after the setup started is no input.

A file that `tsx` loads can import a package whose files are TypeScript, such as
a workspace package. Node first loads the package without `tsx`, and other code
shares that copy. When Node cannot load the package, `tsx` compiles it, as it
does in Vite. Then the files that ran before the failure can run again.

A config that fails to load fails only the stylesheets that need it. Mokly waits
at most 10 seconds for a config that does not end, and at most 1 second when
another setup uses that config again. Then the setup goes on with the files that
the load read until then.

Decision: Mokly waits for the load, so equal builds give equal
[document keys](./mokly-shell-delivery.md#document-keys). Rejected: a setup
without the files of this load, because Serve then misses an edit of a file that
the config imports. Rejected: a second load by Mokly, because a config can have
effects.

## Files That A Plugin Loads Through Node

A plugin of the setup can load a repository module with `require` or `import()` while it handles a
stylesheet, a JavaScript module, or a generated module. It can also load one through a module without
a file, such as one of a `data:` address. These files are then inputs:

- the module that Node loads, and each repository module that it loads while it starts. A file that
  a resolve hook of the project only looks up is no input. Each query of an ES module has its own imports;
- for a workspace package that a name or a `#` import selects, also the `package.json` that selects the module;
- for a path or a `#` import, also the `package.json` whose `main` or `imports` decides, and each path
  to these files through a link;
- for a path or a `#` import that gives no file, the `package.json` that the lookup read, and each
  candidate as an absent file.

A file that a plugin loads for a stylesheet is an input of each stylesheet whose transform used it,
also when Node keeps the module from an earlier stylesheet. A file that a plugin loads for a module
is an input of each entry, like a file that a plugin reports for one. It stays an input until the
sidecar process ends, because a plugin can keep the value in a variable.

Node keeps a module for the life of the process. So in Serve, an edit of such a file replaces the
sidecar process, as the [input rules](./mokly-vite-adapter-inputs.md#inputs-and-serve) say. An edit
does not load the setup again for a stylesheet that did not use the file. A document can still link
to such a file, because it is no protected source.

A file that a plugin or the config writes during the request, before a plugin loads it, is an output
and no input. For a stylesheet, so is each [expected write](./mokly-watch-runtime.md#changes-during-a-vite-request).
When a plugin writes the file after its use, the input of a `build` is the state that Node loaded.

A plugin can load the module that it transforms again with a new query, as in `import(id + "?t=1")`.
An edit of that module then keeps the process, because the new query loads the new bytes. A file that
a plugin reads itself while it handles a module is an input only when the plugin reports it.

Decision: the file is an input of the stylesheet. Rejected: an input of the whole setup, because an
edit would then load the setup again for every stylesheet. Rejected: a protected source like a file
that a plugin reports, because a document can then no longer link to it. Decision: for modules, the
file is an input of each entry. Rejected: an input of only the modules whose transform loaded it,
because Serve and Changes then miss an edit when another module gets the value from a variable.

## Files That A Setup Finds With `require.resolve`

A setup can find a file with `require.resolve` and read it itself. Mokly does not see that read. So
each repository file that the call finds while the setup loads is an input of the setup, and also
each name that the call tried before it. An edit of the file, a new target of a link to it, or a new
file at such a name loads the setup again.

A setup can also write such a file:

- A file that is gone when the setup has loaded is no input.
- A write after the call fails no request, and neither does a new file at a name that
  the call tried. In Serve it follows the [rule for a change during a
  request](./mokly-watch-runtime.md#changes-during-a-vite-request), because Mokly
  cannot tell it from a save of the author. In `build` it changes nothing.
- After a request that changed a file, a new file at a tried name starts no rebuild,
  because a setup can create another name in each load.
- A file that changes while the setup loads moves no render input key, because a
  setup can write another text in each load.

A file that a config also loads with `require` or `import` must keep its state after
that load. Otherwise, the setup fails as changed during the compile.

A package that only a package root has is found too, such as a PostCSS plugin that a config names as
text. Before Node 24.15, a resolver that the project installs after the start of the setup gets the
error of Node first.

Decision: the found file is an input, because a setup normally reads it. This also applies to a
module of a page, such as the target of an alias, so an edit of it renders each page again. A setup
that needs only the path can use `path.resolve`. Rejected: only the files that the setup loads as
modules, because Serve and Changes then miss an edit of a data file. Rejected: no input when a page
imports the file, because the setup can read its text too, and the page is then out of date.

## Folders That A Setup Searches

A config, a module that it loads, and a plugin can call `require.resolve` with `paths`. The call
then gives the answer of Node for these folders, as in `vite build`. So a folder without the package
gives the error of Node, also when the folder of the caller has the package. Each supported Node
release gives the same answer. A call without `paths` starts at the folder of the caller.

A project can replace the resolver of Node, for example for an alias. Its resolver can answer
`require` and `require.resolve` with the name of a builtin module, such as `fs`, or with another
name that is no file. The setup then gets that module or that name, as in `vite build`.

## File URLs

Vite gives some imports the development URL of a file. Examples are
`import url from "./worklet.js?url"` and a worker import with
`?worker&url`. Mokly keeps this URL, with its base path and its query, but
it replaces the absolute path of the checkout:

- For a file inside the Vite root, the URL has the path from that root, such as
  `/src/worklet.js`.
- For each other file, the URL is `/@fs/` and the path from the repository root,
  such as `/@fs/shared/worklet.js`.

When the Vite root is a folder above the repository, a path from that root holds the name of the
checkout folder. A setup with its own `server.origin` keeps Vite's URL, also with the path of the
checkout, because a page can load the file from the server at that origin. Mokly serves no file at
these URLs. An import of a file with an asset type follows the [asset
rules](./mokly-imported-assets.md#imported-types), and a `url()` inside a stylesheet value follows
the [stylesheet rules](./mokly-vite-adapter-styles.md#stylesheet-values).

Decision: a file outside the Vite root has the same URL in each checkout, so
Changes does not list a page only because it reads the base from another folder.
Rejected: Vite's own `/@fs/` URL, because it holds the absolute path of the
checkout.

## Setup Failures

A setup fails when its config does not load, when Vite rejects one of its
settings, or when a hook of its plugins throws while Vite starts. The message
has the form `{place}: {plugin}: {message}`, with the installed Vite version and
the tested range. `{plugin}` is `vite` when no plugin is known. `{place}` names
what the author can correct:

- the file that the error itself names in its `id` or its `loc`, or else the
  module of the setup whose code threw. A module of the setup is a config file,
  the optional file, Storybook's `main.*`, or a repository module outside
  `node_modules` that one of them loads. The message names the source of a
  generated module when its source map gives a repository file. When the calls that
  led to the error go through more than one module of the setup, the message names
  the one closest to the error;
- without such a file, what gave the setup: the Vite config file, or the
  Storybook folder of a setup that `storybook()` or that folder gives. When the
  [optional file](./mokly-vite-adapter-storybook.md#the-optional-file) changes
  the setup that `app()` or `storybook()` gave it, or returns another object,
  the optional file;
- `Vite setup` for a failure that has none of these places, such as a failure of
  a setup without a Vite config file.

A Storybook setup that does not load follows its
[own rule](./mokly-vite-adapter-storybook.md#storybooks-merged-setup) instead.

A setup fails with the same message when a stylesheet transform is the first
request that starts it. Decision: that message does not name the stylesheet,
because an edit of the stylesheet cannot correct the setup.

## Related Docs

- [Vite adapter](./mokly-vite-adapter.md)
- [Vite adapter Storybook setup](./mokly-vite-adapter-storybook.md) and
  [folder graphs](./mokly-vite-adapter-folder-graphs.md)
- [Vite adapter inputs](./mokly-vite-adapter-inputs.md)
- [Configuration parts](./mokly-configuration-parts.md)
- [Storybook stories](./mokly-storybook.md)
