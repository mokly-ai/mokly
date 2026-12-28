---
title: "Vite"
description: "Use your project's Vite setup to compile JavaScript and stylesheets for the catalogue."
section: "authoring"
order: 13
---

## Enable the adapter

Install Vite 8 in the project that contains `mokly.config.json`.
Vite is an optional peer dependency of `@mokly/mokly` with no version range.
The `@mokly/mokly` README names the oldest Vite 8 release that the adapter supports.
Mokly uses the project's installation.

```sh
npm install --save-dev vite@^8
```

Set `compiler` to `"vite"` in `mokly.config.json`:

```json
{
  "compiler": "vite"
}
```

To name an [optional setup file](/docs/authoring/vite/#choose-a-setup-file),
use the object form `{ "name": "vite", "config": "mokly.vite.config.ts" }`.
Omit `compiler`, or set it to `"mokly"`, to use Mokly's default compiler.
One compiler serves every part of the catalogue.

Start the catalogue:

```sh
npx --no-install mokly serve
```

## Use the project setup

Each [part](/docs/authoring/config/#parts) of the catalogue has one Vite
setup. It compiles the part's mockups, stories, and renderer, and their
imports.

- A part with a Storybook folder uses Storybook's merged Vite setup of that
  folder. The default `.storybook` folder counts. See
  [Use the Storybook Vite setup](/docs/authoring/storybook/#use-the-storybook-vite-setup).
- A part without a Storybook folder uses the app setup of its base folder: the
  first `vite.config.*` file that Vite finds in that folder. Vite's defaults
  apply if there is no Vite config file. In a flat configuration, the base
  folder is the directory of `mokly.config.json`.

Parts with the same Storybook folder share its setup. Parts without a
Storybook folder that have the same base folder share its app setup. With
several setups, each setup compiles the entries of its parts and their
imports with its own aliases, plugins, and environment values.

Files in a workspace package keep the path aliases of the package's own
Storybook folder, such as `@/`, also when another setup compiles them. That
setup still resolves each import that names a package, such as `lodash`. An
app setup gives its aliases to no other package.

The setup uses command `serve` and mode `development` for every Mokly
command, including Serve and `build`.

Aliases, plugins, and `import.meta.env` values from `.env` files apply to
mockups, components, renderers, and stories.
Queries such as `?raw` work as in `vite dev`.
A stylesheet import with `?raw` or `?inline` gives its text and applies no CSS.
An asset import with `?inline` gives a `data:` URL.
That URL fails the build in a rendered `src` or `href`.
SVGR's `?react` imports use the project's SVGR plugin.

Mokly uses one `react` and one `react-dom` installation across the catalogue.
With several setups, the setup of the first part in the configuration whose
files Mokly compiles selects both installations. To select a different
installation, add a `react` or `react-dom` alias to `resolve.alias` in the
selected setup.
Without a matching alias, Mokly uses the project's installation.

Under Storybook's merged setup, the file that Vite resolves for the server
is the target of an [installed package mock](/docs/authoring/storybook/#mocks).

In Changes, the base side reads Git-tracked env files from the base commit.
Both sides share local values from untracked env files in the working tree,
such as a Git-ignored `.env.local`. A new env file you add to Git supplies
values only to the working-tree side. Changes can show the effect of those
values.

## Choose a setup file

Set `compiler.config` to a file path relative to `mokly.config.json`.

```json
{
  "compiler": { "name": "vite", "config": "mokly.vite.config.ts" }
}
```

In that file, pass a setup function to `defineMoklyVite` from
`@mokly/mokly/vite`. Export the result as the default export.
Mokly calls the function once for each setup of the parts: once for each
Storybook folder, and once for each app setup. Parts that share a setup share
one call. The function receives these values:

- `storybookFolder` is the absolute path of the setup's Storybook folder, or
  `undefined` for an app setup.
- `setupFolder` is the absolute path of the folder where the setup starts:
  the parent of the Storybook folder, or the part's base folder for an app
  setup.
- `app()` loads the Vite config of `setupFolder`.
- `storybook()` loads the merged setup of the Storybook folder. For an app
  setup, it fails the build.

Return `app()` to use the app's Vite config for every setup.

```ts
import { defineMoklyVite } from "@mokly/mokly/vite";

export default defineMoklyVite(({ app }) => app());
```

Use `setupFolder` to treat one setup differently. This example uses the app
setup for the Storybook folder of a package named `legacy`, and the default
setup everywhere else.

```ts
import { basename } from "node:path";
import { defineMoklyVite } from "@mokly/mokly/vite";

export default defineMoklyVite(
  ({ setupFolder, storybookFolder, app, storybook }) =>
    storybookFolder && basename(setupFolder) !== "legacy" ? storybook() : app(),
);
```

Use `storybook()` to change the merged setup of a Storybook folder. For
example, remove a top-level Vite plugin named `browser-only-plugin`. If the
catalogue also has an app setup, check `storybookFolder` first.

```ts
import { defineMoklyVite } from "@mokly/mokly/vite";

export default defineMoklyVite(async ({ storybook }) => {
  const setup = await storybook();
  return {
    ...setup,
    plugins: setup.plugins?.filter(
      (plugin) =>
        !(plugin && "name" in plugin && plugin.name === "browser-only-plugin"),
    ),
  };
});
```

Each side of Changes reads `compiler.config` and the setup file from its own
source tree.

## Module settings

Vite resolves JavaScript imports when you enable the adapter. Its setup
replaces these `moduleResolution` fields in `mokly.config.json`.

- `aliases`
- `conditions`
- `mainFields`
- `resolveExtensions`

Mokly reports a `vite-replaced-setting` warning for each field you set from
this list, even with an empty list or map. Mokly reports the same warning
for `loaders` only if it has a key other than `.css` or `.module.css`.
Remove the field or keys named in the warning, or move the settings to your
Vite setup. A build with `--strict` fails on `vite-replaced-setting`.

`packageRoots` still selects dependency roots.
The project's Vite setup resolves imports first, including its aliases.
If it cannot find a package, Mokly also checks `node_modules` under each
configured `moduleResolution.packageRoots` directory.
This lookup applies to Serve, `build`, and both sides of Changes.

Set the `.css` loader to `"empty"` to skip JavaScript imports of stylesheets
in every supported language. Set the `.module.css` loader to `"empty"` to skip
only CSS Module imports in those languages.
See [configuration](/docs/authoring/config/).

## Imported styles

The project's Vite setup transforms local stylesheets. Mokly reports a
`vite-replaced-setting` warning for each part that sets `postcss`. In a
configuration with `parts`, the warning names the part, such as
`parts[1].postcss`. Remove the field or move your PostCSS settings to the Vite
setup.

A stylesheet that the part's JavaScript imports compiles with the setup that
compiles its importer. A configured or declared stylesheet, which no
JavaScript imports, compiles once with the setup of one part that links it.
The [consumer PostCSS](/docs/authoring/styles/#consumer-postcss) section
says how Mokly picks that part.

Vite applies its `css` options and the stylesheet's preprocessor. The default
CSS transformer also uses the PostCSS config that Vite loads. Vite runs
stylesheet transforms from plugins such as `@tailwindcss/vite`.

Import, configure, or declare local stylesheets with these lowercase suffixes,
as in your project's own Vite build:
`.css`, `.scss`, `.sass`, `.less`, `.styl`, `.stylus`, `.pcss`, `.postcss`,
and `.sss`. Install the preprocessor in your project as you do for `vite dev`.
For example, install `sass` to use `.scss` files.

For stylesheets that JavaScript imports, an entry bundle leaves out files that
the renderer of its part already delivers in the setup of that part. A preview
bundle leaves out files that the renderers of the parts with its folder
deliver. A stories file's bundle also skips JavaScript imports of files that
its preview already delivers. Vite inlines
local `@import` rules, so those rules can include the same CSS in a later bundle.

An earlier stylesheet can `@import` a CSS Module, and Vite then inlines it as
plain CSS. The story or entry that imports the same module from JavaScript
still keeps its own scoped copy, because its class names need the scoped
selectors.

For a configured or component-declared local stylesheet, Mokly adds `.css`
to the output path if the source path does not end in `.css`. For example,
`design/base.scss` becomes `styles/design/base.scss.css` in the generated
output. Relative `url()` values still work. Mokly delivers the assets as it
does without the adapter.
See [styles](/docs/authoring/styles/).

### CSS Modules

A `.module.` stylesheet in any of these languages is a CSS Module. For
example, `card.module.scss` provides a class map. Vite scopes the module
and supports `composes` from another file.

With Vite's default CSS transformer, `css.modules` options such as
`localsConvention` apply. A `.module.css` file gets the same scoped class names
as it does without the adapter.

With `css.transformer: "lightningcss"`, set CSS Modules options in
`css.lightningcss.cssModules`. Scoped names follow `mokly_[hash]_[local]` and
differ from the names without the adapter. In Changes, both sides get the same
names if they use the same transformer and keep the same stylesheet paths
and local class names.

### Private stylesheet inputs

Files that a stylesheet transform reports as dependencies stay private, with
or without the adapter. This includes files that Tailwind reports after a scan.
With the adapter, files that `composes` reads also stay private. A document
fails to build if it links to one of these files as a public file.

If the error says the Vite setup reported the file, exclude it from the
plugin's sources. For Tailwind, use `@source not "../images/logo.svg";` with
a path relative to the stylesheet.

For a file that only `composes` reads, the error names the CSS Module.
Link to the module's delivered stylesheet or keep a separate public copy.

## Development changes

Mokly writes no file into the project when it loads and runs the Vite setup,
including Storybook's merged setup.
Vite runs without a dev server, hot reload, or dependency pre-bundling.
Mokly's Serve command serves the catalogue and watches its inputs.

Serve reloads the Vite setup when a Vite config file, the optional setup file,
a file either one imports, or an env file changes. It also reloads after edits
to Storybook's `main.*` file or a loaded preset. Serve reloads when you add,
change, or remove a PostCSS config file that Vite looks up.

Serve renders again when a file that the stylesheet transform reports as a
dependency changes. This includes files that `composes` uses.

For other files that your setup or its plugins read directly, add a
`rebuild` rule in `watch.rules`. Serve reloads the Vite setup when a file
that matches the rule changes. Use paths relative to the repository root.
For example, add this rule to `mokly.config.json` if your Vite config reads
`config/theme.json` with `fs`.

```json
{
  "watch": {
    "rules": [{ "action": "rebuild", "paths": ["config/theme.json"] }]
  }
}
```

## Build errors

If Mokly cannot load the project's `vite` package, the build fails.
The error names `vite`. Check that the project installs a supported Vite 8 release.

If the Vite setup does not start, the error names the file to correct, such as
`vite.config.ts` or a file that it imports. An example is a setting that Vite
rejects. With a Storybook setup, the error can name the Storybook folder.

When Vite cannot transform or resolve a JavaScript module, the error names
the module and the plugin.
The error also shows the installed Vite version and the tested range.
Check the named import or plugin in the project's Vite setup.

If Vite cannot transform a stylesheet, the build fails with this message:

```text
Vite plugin {plugin} failed for {stylesheet}: {detail}; fix the Vite setup or the stylesheet
```

If the plugin reports a location in your repository, the error shows the file,
line, and column. For example, an imported Sass partial can appear as
`src/_colors.scss:2:7`. Without a location, the error names the stylesheet.

A configured or component-declared stylesheet such as `Action.CSS` fails with
the detail `Vite reads only a lowercase stylesheet suffix`. Use a lowercase
suffix.
