# Imported CSS Configuration

Status: Mokly does not accept `parts` yet, so a configured path resolves from the configuration directory. [Milestone 3 of the configuration parts plan](../../plans/config-parts.md#milestone-3-parts-shape-and-path-bases) resolves it from the base folder of its part. One PostCSS module still transforms every stylesheet. [Milestone 9 of the configuration parts plan](../../plans/config-parts.md#milestone-9-postcss-module-of-each-part) transforms each delivery root with the module of its owner part. A stylesheet that a PostCSS plugin inlines through its own package lookup bypasses the layout order. See the [PostCSS package import follow-up](../../plans/follow-ups/postcss-inlined-package-imports.md).

Continuation of [Mokly Configuration](./mokly-configuration.md). The
[imported stylesheet contract](./mokly-imported-styles.md) owns delivery and
the [error catalogue](./mokly-imported-styles-errors.md) owns diagnostics.

## Stylesheet Inputs

Three inputs supply CSS to a composed screen or component document. Mokly
bundles every local delivery root:

- the configured `stylesheets` rules of each part: local paths, relative to
  the [base folder](./mokly-configuration-parts.md#paths) of the part, or
  HTTP(S) URLs, with the scheme-specific lists and the `$componentStylesheets`
  marker of the [configuration contract](./mokly-configuration.md#shape);
- stylesheets that entry modules, the renderers of the parts, and the
  [preview files](./mokly-storybook.md#storybook-folders) of stories import, which the
  [sidecar](./mokly-sidecar.md#bundling) reports in the module graph and the
  core delivers under the imported stylesheet contract;
- component-declared local stylesheet roots under the
  [component stylesheets contract](./mokly-component-stylesheets.md).

A local stylesheet, its `@import` chain, and its `url()` assets are
transformed by the PostCSS module of the owner part of their
[delivery root](./mokly-imported-styles.md#roots-collection-and-deduplication),
when that part sets `postcss`, then bundled under the
[bundling rules](./mokly-imported-styles.md#bundling). The owner part of an
entry module root or a stories file root is the part of its file. In a
configuration with one part, that part is the owner part of every delivery
root. Under the
[Vite adapter](./mokly-vite-adapter-styles.md#stylesheet-transforms), the
project's Vite setup transforms each local stylesheet in place of a PostCSS
module. Serve answers the bundle from memory, and `build` writes it into `--out`.
Nothing is written into the repository. The
[renderer stylesheet contract](./mokly-rendering.md#renderer-stylesheets)
owns the complete stylesheet list of a document and its order, including
delivery without a configured rule and how pages link CSS. The styles a
sidecar render produces are not stylesheet inputs; they enter the document
head as owned style elements under the
[comparison contract](./mokly-comparison.md#style-ownership).

## PostCSS Module

`postcss` optionally names the PostCSS module of a part, a local module inside
`repoRoot`, relative to the [base folder](./mokly-configuration-parts.md#paths)
of the part. The core inventories its local imports as watched stylesheet
inputs. Each module runs in the sidecar's `processCss` call, in a fresh
isolated module context per explicit PostCSS context id, with consumer plugin
packages loaded unbundled
from the side's selected `node_modules`. Requests carry the source root,
repository roots, and resolution settings. Repository-owned presets use the
side's mapped source copy; installed plugin packages remain unbundled. PostCSS 8-compatible arrays include
instances, uncalled creators, plain functions and `{ postcss: fn }` objects;
ordered package-name records are also accepted. ESM imports and CommonJS
`require()` use their respective Node resolution conditions. The call returns
the transformed text and the plugin-reported file and directory dependencies,
which the core watches. The complete module format, loading, transform and
dependency contract is
[Imported Stylesheet PostCSS](./mokly-imported-styles-postcss.md).

## Loader Boundaries

Mokly owns `.css` and `.module.css` handling. Under the Vite adapter, this
handling also covers Vite's other stylesheet languages, such as `.scss` and
`.module.scss`. At the `.css` and `.module.css` keys,
`moduleResolution.loaders` accepts only `"empty"`: `.css` skips both plain
and module CSS, while `.module.css` skips only module CSS and its class map.
Under the [Vite adapter](./mokly-vite-adapter.md#replaced-settings), these
opt-outs cover every stylesheet language.
Opted-out CSS stays inventoried as a watched source. Without the adapter, the
[JavaScript asset import rules](./mokly-imported-assets.md#imported-types) say
when a `file` loader at another key delivers the file and when it fails the
bundle. A consumer `css` loader on any
extension is rejected at config validation because it would emit an
undelivered sibling stylesheet; rename the input to `.css` or use a
JavaScript-safe loader. Configured and component-declared local stylesheets and PostCSS inputs
are protected authored sources: they are never served as files, and they
cannot escape their side's source root through symlinks. Package CSS and
JavaScript inside selected dependency roots are also allowed under the
[sidecar module rules](./mokly-sidecar-modules.md), with stable dependency
names and no catalogue source attribution.
Authored public CSS enters a document only through the
[referenced asset closure](./mokly-public-closure.md).

## Workspace Package Imports

Mokly applies the
[workspace package source rule](./mokly-comparison-packages.md#workspace-package-sources)
to CSS `@import` targets after it selects the package export or main field.
CSS tries the same [layout order](./mokly-comparison-packages.md#layout-order)
as JavaScript, with the entries of `moduleResolution.sourcePackages`. A base
that starts no sidecar uses the same order. The mapped stylesheet keeps its
`.css` extension.
