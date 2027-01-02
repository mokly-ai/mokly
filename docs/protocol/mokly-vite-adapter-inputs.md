# Vite Adapter Inputs

Status: Under a `NODE_ENV` such as `staging`, the Next.js Storybook setup reads the `production` env files, which are not inputs of the setup yet. Serve then misses their edits, and the base side does not apply its precedence rules to them. The Next.js env files item (`plans/follow-ups/nextjs-dotenv-other-node-env.md`) decides which env files are inputs. The lookup directory rule does not cover two cases yet, so Serve can rebuild without end when plugins write a new file into such a directory in each compile. The shared directory item (`plans/follow-ups/module-hook-and-stylesheet-writes-loop-serve.md`) covers a directory that a module and a stylesheet share. The uncached stylesheet item (`plans/follow-ups/uncached-stylesheet-writes-loop-serve.md`) covers stylesheets that the stylesheet cache cannot keep. An edit of a `next.config.ts` file does not reload the setup yet when a plain Vite config creates the Next.js plugin. The Next.js config item (`plans/follow-ups/next-config-lookup-any-setup.md`) decides how the setup records that file. Serve does not see yet that a new file wins an import that Vite maps through the `paths` of a `tsconfig.json`, until the Vite tsconfig paths item (`plans/follow-ups/serve-misses-a-better-file-behind-a-vite-tsconfig-path.md`) makes it an input. When a plugin of a later Storybook folder writes a package file that an earlier folder looked for and did not find, Serve keeps the old file on the page of the earlier folder, until the later Storybook folder item (`plans/follow-ups/serve-keeps-an-old-package-after-a-later-storybook-folder-writes-it.md`) repairs it. Some modules that the setup makes and removes still fail the build, such as a module that the `main` of a removed folder selects, and an edit of a source gives no reload when the module names it in a source map that Mokly cannot read. The removed module item (`plans/follow-ups/vite-removed-module-forms-that-still-fail.md`) decides whether Mokly accepts these forms.

This page continues the [Vite adapter contract](./mokly-vite-adapter.md). It
defines the inputs of a Vite compile, how Serve rebuilds, and the setup of the
base side.

## Inputs And Serve

These files are inputs of a Vite compile, present or absent:

- the Vite config file of each setup, the optional file, and the files that
  they import;
- for each import of a file by these configs: each candidate that the lookup
  tries before the file that it selects, and the links on the written path;
- the `package.json`, `tsconfig.json`, and `jsconfig.json` files that decide
  these lookups, or the module format of a config or of a file that it imports;
- the `next.config.*` candidates in the configuration directory and in the root
  of each setup, because a config can create the Next.js plugin itself. For a
  Next.js project of a Storybook folder, also each candidate from the project's
  directory up to the source root;
- the Vite config candidates of the
  [app setup](./mokly-vite-adapter-setups.md#the-app-setup) of each part
  without a Storybook folder: each config file name that its lookup probes in
  the base folder of the part;
- the env files that Vite reads for each setup: `.env`, `.env.local`,
  `.env.development`, and `.env.development.local` in the `envDir` of the
  setup;
- each candidate Storybook folder of the parts, also the default `.storybook`
  in a part's base folder when it is absent: the directory that it selects, or
  its absence with its `main.*` candidate names, and each link on the way;
- for each Storybook folder whose
  [Storybook setup](./mokly-vite-adapter-storybook.md#storybooks-merged-setup)
  Mokly loads: the `main.*` file and its other candidate names, the files that
  `main.*` imports, the preset modules that Storybook's preset loader loads,
  and the `.env` files that Storybook's env loader can read;
- each `__mocks__` file that Storybook's rules can find for a mocked module
  under the [mock rules](./mokly-vite-adapter-storybook.md#mocks);
- the PostCSS config candidates of Vite's own lookup: each file name that the
  lookup accepts, such as `postcss.config.js` and `package.json`, in each
  directory that the lookup can reach;
- the files that a `watch.rules` entry with the `rebuild` action matches,
  under the [watch rules](./mokly-watch.md#watch-inputs), except the sources,
  modules, and stylesheet inputs that Mokly already classifies;
- the [state files of the installation](./mokly-vite-adapter-packages.md);
- each file that a setup [finds with
  `require.resolve`](./mokly-vite-adapter-setups.md#files-that-a-setup-finds-with-requireresolve);
- each file that a plugin of the setup loads with `this.load` or reports with `this.addWatchFile`
  while Vite transforms a module, also when an import makes the file a module of the graph.

A change to one of them causes a rebuild, reloads the setup, and moves the [render input
key](./mokly-watch.md#invalidation-through-the-render-graph) of every entry that the setup compiles.
A file that starts or stops matching a `rebuild` rule is also a change. In Serve, Mokly prepares
again before publication when a rule match stops being a source, module, or stylesheet input.
Mokly's watcher drives rebuilds. Each change that makes a setup transform again in the same process
first reaches the `watchChange` hooks and the watcher listeners of the plugins of each setup, once.
A `bundle` request never uses a transform of older bytes than the bytes that the graph reports.

In Serve, a change to an input that reloads a setup, such as `main.*`, a preset module, a Vite
config file, or an env file, replaces the sidecar process before the setup loads again. So does a
change to a file that a plugin transforms with `transformRequest`, to a [file that a plugin loads
through Node](./mokly-vite-adapter-setups.md#files-that-a-plugin-loads-through-node), or to a
compiler option, or a field that selects one, in a file that decides the layout of an imported
workspace package. There, the [rule for a change during a
request](./mokly-watch-runtime.md#changes-during-a-vite-request) also applies. A change to another
file that only a stylesheet transform reads keeps the process. Decision: a new process. Rejected: a
reload in one process, because Storybook, Node, and Vite then keep what they loaded.

The `bundle` and `transformViteCss` requests of a side use the same setups while these inputs stay
unchanged. A change to the entry files or to the stories files does not reload a setup. When a file
moves to a root of another part, the file compiles with the setup that the [setup
rules](./mokly-vite-adapter-setups.md#the-setup-of-each-part) give its new part.

A setup stores whether the last `bundle` request that used it has stories files. A `bundle` request
that changes this value, such as with the first stories file or without the last one, makes the
setup transform every module again. The setup does not load again. A `transformViteCss` request
keeps the stored value. Decision: the setup keeps the value of the last `bundle` request, because a
`transformViteCss` request carries no stories files. Rejected: a setup key with the value of each
request, because each stylesheet transform after a bundle with stories would then load the setup
again.

A file that a plugin hook transforms with `transformRequest` is an input too, with each file that
the transform loads. A `bundle` request also reports these files of the earlier `bundle` requests of
its setup in the same process, also when its entries do not use them. A `transformViteCss` request
reports the transformed files of the earlier stylesheets, with the stylesheets that they import,
except after an [expected write](./mokly-watch-runtime.md#changes-during-a-vite-request). So one
edit can render a page again that does not use the file, and its render input key can depend on the
earlier requests. Decision: these files stay inputs, because a plugin can keep their text in memory,
and Mokly cannot see a later use. Rejected: only the files that the request transforms, because
Serve then misses an edit. Rejected: a new process for other entries, because each restarts Vite.

Each setup uses one snapshot of the bytes or absence of each dotenv candidate. The evidence of a
setup describes what its loaders read, at each read: the bytes of a file, and the result of each
lookup candidate. Mokly compares it with the files after the setup loads, at the end of each
compile, and before it uses the setup again. A compile fails with the changed input's name when they
differ. Exception: when an import of a config finds no file and a later import in the same load
finds it, a new sidecar process loads the setup one more time, because a config can create such a
file itself. A file whose read Mokly cannot see, such as a `rebuild` match, keeps its state from
before the load instead. A new file that no lookup of the config can select does not reload the
setup. Module digests also describe the bytes that their transforms used.

A module that a setup writes, loads, and then removes is no input. Some tools, such as
`bundle-require`, compile a TypeScript config in this way. The text of the module is part of the
evidence, without its name and the folder of the checkout. The repository files that its source map
names are inputs. When a PostCSS config loads the module, its text counts only with a source map,
because a config can write another text in each load. A module that another process saves or deletes
still fails the compile.

When Vite reads a present dotenv file, or Storybook its `main.*`, in a way that Mokly does not see,
the sidecar reports the file with a [`diagnostic` event](./mokly-sidecar.md#transport). An edit of
that file while the setup loads can then stay unseen. It sends the same event for a config import
through a TypeScript configuration whose `extends` chain it cannot read. A new file that takes over
that import can then stay unseen.

A `bundle` or `transformViteCss` request has as lookup inputs only the files and directories that
the lookups of its own imports probe, and the lookups of its setup. A module that Vite keeps from an
earlier request counts with the lookups of its transform. So these lookup inputs do not depend on
the requests before it: an edit to a `package.json` that only JavaScript imports read does not
transform a stylesheet again. A lookup directory is an input through the names of its files. It is
each directory where a new file can win the lookup:

- for a path that names no file exactly, such as `@/base` or a folder with an index file, the
  directory that holds the path, and the directory at the path when the file is not next to it;
- for a stylesheet import of a package, the same directories of the local path that wins over the
  package. A package root counts only when the lookup gets to it.

The names are from before the first lookup in the directory. For a module that Vite keeps, they are
from the start of the request. So a file that appears later fails no request, and the next check
finds it. A plugin can write a new file there in each compile. So when the directory also changed
during the last bundle, or the last request for the same stylesheet, in any sidecar process, the
names are from the end. They leave out a new file at a path that the lookup tries, one time for each
name until a request changes nothing there. The transforms of a build that share a directory follow
this rule together: a change rebuilds each stylesheet that saw other names, once until a build
changes none. Decision: Serve rebuilds once more after such a write. Rejected: a failed compile,
because a file that lands at the start then ends Serve.

These files are also lookup inputs, present or absent, because each can win the next lookup. A file
that appears later counts as absent until the next check:

- for a JavaScript or stylesheet import of a package, the files that can win in
  [its copies](./mokly-vite-adapter-packages.md#nearer-copies-of-a-package);
- for a CSS `@import` of a path from the root, such as `/theme.css`, that a
  source file supplies, the file at exactly that path in the public directory of
  the setup. The file is an input of the request, not of its setup. When a
  request finds a file that is newer than the setup, a new sidecar process
  answers the request, because Vite lists the public files only when a setup
  loads. This also holds when no source file supplies the path, and when a
  public file that an earlier request read is gone. Each public file that a
  stylesheet imports is an input with each CSS transformer.

A place that a link puts outside the allowed roots, or that cannot be read, is not a lookup input
and fails no request. A package that a plugin loads is a setup lookup, as the plugin can keep it.
Each file that decides the [source layout](./mokly-comparison-packages.md#workspace-package-sources)
of an imported workspace package is a lookup input too, also when no layout matches. It has its
state at the lookup, or at the end after an [expected
write](./mokly-watch-runtime.md#changes-during-a-vite-request).

Decision: each request keeps its own lookup inputs. Rejected: one list for each setup, because an
input of one request then renders the others again, and the inputs depend on the request order.
Rejected: no directories for a stylesheet, because Serve then keeps old CSS after a local file takes
over a package import.

Equal setup inputs use equal render identities on both sides. Their logical names and digests
determine identity independently of the physical read paths.

Vite looks up a PostCSS config unless `css.postcss` is an inline object or `css.transformer` is
`lightningcss`. Only a candidate inside the source root or a selected dependency root is an input.
Vite does not load a PostCSS config file outside these roots, and the sidecar reports such a file
with a [`diagnostic` event](./mokly-sidecar.md#transport). The files that a config [imports while it
loads](./mokly-vite-adapter-setups.md#the-load-of-the-postcss-config) are inputs too.

Decision: the PostCSS config candidates are inputs without a watch rule, and a
`rebuild` rule makes an input of a file that the setup reads and that is not in the
list above. Rejected: a record of every file that the setup reads, because Vite reads
some files in native code, and the record then misses them. Rejected: inputs for the
PostCSS config only, because Serve then misses an edit of another file.

A plugin's report of a file outside the source root and the selected dependency
roots is skipped with a sidecar [`diagnostic`
event](./mokly-sidecar.md#transport). For a report inside those roots, Mokly
keeps each regular file or absent path. It skips each other existing path, such
as a directory, with a diagnostic event. Serve does not watch a skipped path. A
`watch.rules` entry with the `rebuild` action can rebuild after edits below a
reported directory. Each file that the setup reports for a stylesheet is also a
protected input under the [stylesheet
rules](./mokly-vite-adapter-styles.md#stylesheet-transforms). Each file that a
plugin loads or reports while Vite transforms a module is a bundler file input
of the [source
inventory](./mokly-source-protection.md#complete-source-inventory).

Each file that a `composes` of a CSS Module reads is an input of that CSS
Module, also when no plugin reports the file. A change to the file has the same
effect as an edit of that CSS Module. Such a file is also a protected input under the
[stylesheet rules](./mokly-vite-adapter-styles.md#stylesheet-transforms).

A file that a plugin of the setup writes is a watched change like any other
edit. Decision: no exception for these writes, apart from a file that a plugin
writes and then loads through Node. Plugins keep the consumer build's trust.

## The Base Side

The base side compiles JavaScript and transforms stylesheets with the base
commit's setups in its extraction. Each setup comes from the base
configuration's own parts, `compiler` field, optional file, Vite config files,
and Storybook folders, all from the base commit. So each base entry compiles
with the setup of its part in the base configuration, in either
[shape](./mokly-configuration-parts.md#shapes). The `rebuild` rules of the base
configuration match files of the base commit. `vite` resolves through the base side's selected
installation, under the [dependency tiers](./mokly-comparison.md#sides). The
imports of installed packages in the setup and every bare import of a base
module resolve the same way.

An env candidate keeps its own logical path. An absolute path that enters the
working checkout, such as an absolute `envDir`, gives the candidate at the
repository path where it enters. A link outside the checkout and the link of a
workspace package in `node_modules` can lead there. Each `.env` file that
Storybook's env loader can read is an env candidate too. The base resolves
committed symbolic links at any component of that path, including `envDir`.
Both sides can read a target outside the repository. The base applies the following
precedence rules to the final target.

- A file that the base commit holds comes from the base commit.
- A file that the base commit lacks and the Git index of the working tree
  holds is absent, because the branch adds it.
- Each other file comes from the working tree, present or absent.

Vite and Storybook's env loader merge and expand the values of these files the
same way on both sides.
The working-tree reads used by the base setup take part in the
[freshness checks](./mokly-base-preparation.md#freshness-checks) before it
reuses a kept base. An env read outside the configured `envDir` contributes
only to freshness unless the file qualifies as another setup input. Reads
that only the base side makes add no [watch input](./mokly-watch.md#watch-inputs).
An edit to such a file shows in Changes after the next classification.

Decision: the base side reads from the working tree each env file that Git
tracks on neither side. A value that only such a file sets then gives no false
change, for example a value in a Git-ignored `.env.local`. Each branch edit of
a tracked env file still shows. Rejected: every env file from the base commit,
because of those false changes. Rejected: tracked env files only, on both
sides, because Serve then ignores values that `vite dev` uses.

## Related Docs

- [Vite adapter](./mokly-vite-adapter.md) with its [stylesheets](./mokly-vite-adapter-styles.md),
  [setups](./mokly-vite-adapter-setups.md), and [Storybook setup](./mokly-vite-adapter-storybook.md)
- [Watched catalogue development](./mokly-watch.md)
- [Render sidecar](./mokly-sidecar.md)
- [Tree comparison](./mokly-comparison.md) and [base preparation](./mokly-base-preparation.md)
