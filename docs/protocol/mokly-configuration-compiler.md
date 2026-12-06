# Compiler Configuration

Status: Mokly does not accept `compiler` yet. The top-level `vite` field still selects the compiler: `true` or an object turns the Vite adapter on, and the `config` field of the object names the optional file. [Milestone 3 of the configuration parts plan](../../plans/config-parts.md#milestone-3-parts-shape-and-path-bases) builds the `compiler` field.

Continuation of [Mokly Configuration](./mokly-configuration.md). This page
defines the `compiler` field, which selects the compiler of a catalogue.

## The `compiler` Field

A compiler compiles the JavaScript of the entry modules, the stories files,
the renderers, and the preview files of a side, and it selects the transform
of each local stylesheet. The top-level `compiler` field selects the one
compiler of the catalogue. It serves every
[part](./mokly-configuration-parts.md#catalogue-wide-fields), and each side of
a comparison reads it from its own configuration.

The value is a compiler name, or an object whose `name` field holds the
compiler name and whose other fields hold the options of that compiler. The
names are:

- `"mokly"`: Mokly's own compiler, the esbuild path of the
  [sidecar bundling rules](./mokly-sidecar.md#bundling). The PostCSS module of
  each part transforms the stylesheets of that part, under the
  [PostCSS module rules](./mokly-configuration-imported-styles.md#postcss-module).
  This compiler has no options.
- `"vite"`: the [Vite adapter](./mokly-vite-adapter.md), which compiles with
  the project's own Vite setup. Its one option, `config`, names the
  [optional file](./mokly-vite-adapter.md#selecting-the-adapter).

Without the field, Mokly uses `"mokly"`. These two configurations turn the
Vite adapter on, the second with an optional file:

```json
{ "compiler": "vite" }
```

```json
{ "compiler": { "name": "vite", "config": "mokly.vite.config.ts" } }
```

The object form needs `name`. A name other than `"mokly"` and `"vite"`, and an
option that the named compiler does not have, such as `config` beside
`"name": "mokly"`, fail with `config-invalid` and name the setting. The
shipped schema rejects the same values, so that an editor shows the error.

The field is a bundle setting. A change to it gives a new generation and moves
every [render input key](./mokly-watch.md#invalidation-through-the-render-graph).

Decision: one field names the compiler of the catalogue, as a name for the
common case or as an object with the options of that compiler. So a later
compiler adds one name and its own options, and it needs no second switch.
The name `"mokly"` was chosen over `"esbuild"`, because Mokly accepts no
esbuild options or plugins. Rejected:

- a switch for each compiler, because its off value names no compiler, and a
  later compiler would need a second switch and a rule for two switches that
  are both on;
- an object keyed by the compiler, because an object with two keys would
  select two compilers;
- the settings that only Mokly's own compiler uses inside its object, because
  `packageRoots`, `sourcePackages`, and the stylesheet opt-outs of `loaders`
  serve both compilers, and the `postcss` module of each part cannot move into
  a top-level field;
- a name beside a separate field of options for each compiler, because the
  options of a compiler that is not selected then need a warning or a new
  rejection;
- the optional file as a field of each part, because one optional file serves
  every setup of the catalogue, under the
  [optional file rules](./mokly-vite-adapter-storybook.md#the-optional-file).

## Related Docs

- [Mokly configuration](./mokly-configuration.md) and
  [configuration parts](./mokly-configuration-parts.md)
- [Vite adapter](./mokly-vite-adapter.md)
- [Render sidecar](./mokly-sidecar.md)
