# Vite Adapter Inputs

Status: Mokly does not accept `parts` or `compiler` yet, so each side still reads the top-level `vite` field. `storybook` is still a root field, and a root without it uses `.storybook` in the repository root. [Milestone 3 of the configuration parts plan](../../plans/config-parts.md#milestone-3-parts-shape-and-path-bases) builds the parts and the `compiler` field on both sides, and [Milestone 4 of the configuration parts plan](../../plans/config-parts.md#milestone-4-storybook-folder-on-the-part) moves the field to the part, with the default folder in the base folder of the part. A part without a Storybook folder does not have the app setup of its base folder yet, so the Vite config and env candidates of a base folder are inputs only when that folder is the configuration directory. [Milestone 10 of the configuration parts plan](../../plans/config-parts.md#milestone-10-each-parts-own-vite-setup) gives each such part its app setup, with these inputs on both sides. Under a `NODE_ENV` such as `staging`, the Next.js Storybook setup reads the `production` env files, which are not inputs of the setup yet. Serve then misses their edits, and the base side does not apply its precedence rules to them. The [Next.js env files item](../../plans/follow-ups/nextjs-dotenv-other-node-env.md) decides which env files are inputs.

This page continues the [Vite adapter contract](./mokly-vite-adapter.md). It
defines the inputs of a Vite compile, how Serve rebuilds, and the setup of the
base side.

## Inputs And Serve

These files are inputs of a Vite compile, present or absent:

- the Vite config file of each setup, the optional file, and the files that
  they import;
- the Vite config candidates of the
  [app setup](./mokly-vite-adapter-setups.md#the-app-setup) of each part
  without a Storybook folder: each config file name that its lookup probes in
  the base folder of the part;
- the env files that Vite reads for each setup: `.env`, `.env.local`,
  `.env.development`, and `.env.development.local` in the `envDir` of the
  setup;
- each candidate Storybook folder of the parts, also the default `.storybook`
  in a part's base folder when it is absent: the directory that the candidate
  selects, or its absence, and the `main.*` candidate names of an absent folder;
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
- each file that a plugin of the setup loads with `this.load` or reports with
  `this.addWatchFile` while Vite transforms a module, also when an import
  makes the file a module of the graph.

A change to one of them causes a rebuild, reloads the setup, and moves the
[render input key](./mokly-watch.md#invalidation-through-the-render-graph) of
every entry that the setup compiles. A
file that starts or stops matching a `rebuild` rule is also a change. In
Serve, Mokly prepares again before publication when a rule match stops being
a source, module, or stylesheet input. Mokly's watcher drives rebuilds. Each
change that makes a setup transform again in the same process first reaches
the `watchChange` hooks and the watcher listeners of the plugins of each
setup, once. A `bundle` request never uses a transform of older bytes than the
bytes that the graph reports.

In Serve, a change to an input that reloads a setup, such as `main.*`, a
preset module, a Vite config file, or an env file, replaces the sidecar process
before the setup loads again. A change to a file that only a stylesheet
transform reads keeps the process. Decision: a new process loads the setup
again, because Storybook's preset loader and Node keep each module that they
loaded, so a second load in one process gives the old setup. A reload in the
same process was rejected for that reason.

The `bundle` and `transformViteCss` requests of a side use the same setups
while these inputs stay unchanged. A change to the entry files or to the
stories files does not reload a setup. When a file moves to a root of another
part, the file compiles with the setup that the
[setup rules](./mokly-vite-adapter-setups.md#the-setup-of-each-part) give its
new part.

A setup stores whether the last `bundle` request that used it has stories
files. A `bundle` request that changes this value, such as with the first
stories file or without the last one, makes the setup transform every module
again. The setup does not load again. A `transformViteCss` request keeps the
stored value. Decision: the setup keeps the value of the last `bundle`
request, because a `transformViteCss` request carries no stories files. A
setup key with the value of each request was rejected, because each
stylesheet transform after a bundle with stories would then load the setup
again.

Each setup uses one snapshot of the bytes or absence of each dotenv candidate.
The config record includes the file selection probes and the bytes consumed
by the config bundle. A compile fails with the changed input's name
if those observations differ from the final setup snapshot. Module digests
also describe the bytes that their transforms used.

Equal setup inputs use equal render identities on both sides. Their logical
names and digests determine identity independently of the physical read paths.

Vite looks up a PostCSS config unless `css.postcss` is an inline object or
`css.transformer` is `lightningcss`. Only a candidate inside the source root
or a selected dependency root is an input. Vite does not load a PostCSS config
file outside these roots, and the sidecar reports such a file with a
[`diagnostic` event](./mokly-sidecar.md#transport).

Decision: the PostCSS config candidates are inputs without a watch rule, and a
`rebuild` rule makes each other file that the setup reads an input. Rejected:
a record of every file that the setup reads, because Vite reads some files in
native code, and the record then misses them. Rejected: inputs for the PostCSS
config only, because an edit to another file that the setup reads then shows
only after Serve restarts.

A plugin's report of a file outside the source root and the selected
dependency roots is skipped with a sidecar
[`diagnostic` event](./mokly-sidecar.md#transport). For a report inside those
roots, Mokly keeps each regular file or absent path. It skips each other
existing path, such as a directory, with a diagnostic event. Serve does not
watch a skipped path. A `watch.rules` entry with the `rebuild` action can
rebuild after edits below a reported directory. Each file that the setup
reports for a stylesheet is also a protected input under the
[stylesheet rules](./mokly-vite-adapter-styles.md#stylesheet-transforms).

Each file that a `composes` of a CSS Module reads is an input of that CSS
Module, also when no plugin reports the file. A change to the file has the
same effect as an edit of that CSS Module. Such a file is also a protected
input under the
[stylesheet rules](./mokly-vite-adapter-styles.md#stylesheet-transforms).

A file that a plugin of the setup writes is a watched change like any other
edit. Decision: Mokly makes no exception for these writes. The plugins of the
setup keep the consumer build's trust, as PostCSS plugins do.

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

An env candidate keeps its own logical path. Each `.env` file that
Storybook's env loader can read is an env candidate too. The base resolves
committed symbolic links at any component of that path, including `envDir`. Both sides
can read a target outside the repository. The base applies the following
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

- [Vite adapter](./mokly-vite-adapter.md) and
  [Vite adapter stylesheets](./mokly-vite-adapter-styles.md)
- [Vite adapter setups](./mokly-vite-adapter-setups.md) and
  [Storybook setup](./mokly-vite-adapter-storybook.md)
- [Watched catalogue development](./mokly-watch.md)
- [Render sidecar](./mokly-sidecar.md)
- [Tree comparison and changes](./mokly-comparison.md)
- [Base source and dependency preparation](./mokly-base-preparation.md)
