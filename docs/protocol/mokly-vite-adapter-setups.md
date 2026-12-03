# Vite Adapter Setups

Status: Mokly does not accept `parts` yet, and `storybook` is still a root field. [Milestone 3 of the configuration parts plan](../../plans/config-parts.md#milestone-3-parts-shape-and-path-bases) builds the parts and their base folders, and [Milestone 4 of the configuration parts plan](../../plans/config-parts.md#milestone-4-storybook-folder-on-the-part) moves the field to the part. Each graph still runs one renderer for every part. [Milestone 7 of the configuration parts plan](../../plans/config-parts.md#milestone-7-renderer-of-each-part-in-vite-graphs) runs the renderer of each part in the graph of its setup. The entries without a Storybook folder still run in the graph of the first Storybook folder when the catalogue has one, and the app setup still loads the Vite config of the configuration directory. [Milestone 10 of the configuration parts plan](../../plans/config-parts.md#milestone-10-each-parts-own-vite-setup) gives each part its own setup.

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

Decision: each part has its own setup, so the stories of a part compile as its
own Storybook compiles them, and the entries of a part without a Storybook
folder compile as its own Vite app compiles them. Parts with one setup share
one graph, so each module loads once in that graph. Rejected: the app setup
for every catalogue, a setup file that the project writes, and two setups for
one part.

## The App Setup

The app setup of a folder uses the first Vite config file in that folder in
Vite's file name order. Vite's defaults apply when there is no file. Mokly
loads the same ES module and CommonJS config files as Vite's default loader.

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

## Related Docs

- [Vite adapter](./mokly-vite-adapter.md)
- [Vite adapter Storybook setup](./mokly-vite-adapter-storybook.md) and
  [folder graphs](./mokly-vite-adapter-folder-graphs.md)
- [Vite adapter inputs](./mokly-vite-adapter-inputs.md)
- [Configuration parts](./mokly-configuration-parts.md)
- [Storybook stories](./mokly-storybook.md)
