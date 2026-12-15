---
title: "Styles"
description: "Use consumer CSS, CSS Modules, runtime styles, and a PostCSS configuration."
section: "authoring"
order: 10
---

## Import CSS

Import a stylesheet from an entry or a component it uses.
Mokly builds the imported stylesheet and adds its link to the document head.
A renderer returns React content and adds no stylesheet links itself.

```tsx
import "./button.css";

export function Button() {
  return <button className="button">Continue</button>;
}
```

A stylesheet imported by the renderer of the entry's part comes before the
entry's imported stylesheet.
Configured shared and scheme-specific sheets come before these imported sheets.
A page receives no automatic stylesheet links. Link its own CSS in the complete
document.

Each [part](/docs/authoring/config/#parts) has its own renderer. Every screen,
component, and story page of a part links the CSS that its part's renderer
imports, with or without the Vite adapter. This includes an HTML screen with
no React content. An HTML entry can use a React component of another part as a
custom element. Its page then also links the renderer CSS of that part, after
the CSS of its own part. The links of other parts follow the order of the
parts in the configuration, so the global rules of a later part win.

Without the Vite adapter, Mokly removes the stylesheets of the renderer of the
entry's part from the entry's JavaScript imports and its `@import` chain. With
the [Vite adapter](/docs/authoring/vite/), you can also import stylesheets such as
`.scss` files. Mokly removes the renderer's stylesheets only from JavaScript
imports. A renderer stylesheet imported with `@import` appears again in the
entry's imported CSS.

Mokly removes a CSS Module from the entry only when the renderer's bundle
scopes it under the same path. If the renderer reaches the file through
another path, such as a package link, or Vite inlines it as plain CSS, the
entry keeps its own scoped copy, so its class names still match.

For CSS shared by a Storybook folder's stories, see
[Style stories from the preview](/docs/authoring/storybook/#style-stories-from-the-preview).

In generated stylesheet and asset routes, Mokly replaces a leading `.` in
each path segment with `dot-`. For example, the stylesheet bundle for
`.storybook/preview.tsx` uses `styles/dot-storybook/preview.tsx.css` under
`static/mokly-generated/`.

With several Vite setups, each setup can bundle its own copy of a renderer
stylesheet. The first copy uses the route of the renderer module. Each later
copy gets a route that names its setup. For a Storybook setup, the route names the Storybook
folder. For the app setup of a part, it names the part's base folder and
`vite-app`, such as `styles/apps/site/vite-app/src/renderer.tsx.css`. In these
routes, a folder name that cannot form a route, such as `@acme`, becomes `x~`
and the hexadecimal bytes of the name, such as `x~4061636d65`. A base folder at
the repository root becomes `x~`.

## CSS Modules

A `*.module.css` import provides a class map.

```tsx
import styles from "./card.module.css";

export function Card() {
  return <section className={styles.card}>Overview</section>;
}
```

Without the Vite adapter, Mokly scopes class names, IDs, keyframes, and
animation references with a stable hash of the stylesheet's repository-relative
path. A CSS content edit does not change that path hash.

Without the adapter, use `:global(...)` to keep a selector global. Same-file
composition can name an earlier local class. Global composition is allowed.
Cross-file composition, authored `:import`, `:export`, and `@value` are errors.

With the [Vite adapter](/docs/authoring/vite/), Vite builds the class map.
A file such as `card.module.scss` is also a CSS Module. Use `composes` to
include a class from another file.

Mokly supplies the class map before it runs entry modules. The class names
match the delivered CSS. Add an ambient `*.module.css` declaration
in your application when its TypeScript setup needs one.

## Assets

Use stylesheet-relative font and image URLs. Mokly validates the files and
copies them into the static build's resource closure. Source files stay in
your repository. Rendered output stays in memory until `build --out` writes it.

```css
.card {
  background-image: url("./cover.webp");
}
```

Keep file and directory names URL-safe. Use `url(...)` around a local image
inside `image-set()`. Root-absolute URLs are not portable.
Remote HTTP(S), data, and fragment URLs keep their meanings.

A document link fails if it points to a file that a stylesheet transform
reports as a dependency. With Vite, a link also fails if it points to a file
that `composes` reads. See [private stylesheet inputs](/docs/authoring/vite/#private-stylesheet-inputs)
for fixes.

## Import images, fonts, and media

This asset delivery works with or without the [Vite adapter](/docs/authoring/vite/).
Import an image, font, or media file from your component.
Use the imported value in `src`, `srcset`, `poster`, `href`, or a `style` `url()`.
Mokly delivers the file.
Mokly gives each document a working relative URL to the file.
The imported value is an asset token, not a URL that code can fetch during a render.

```tsx
import logo from "./logo.png";

export function Logo() {
  return <img src={logo} alt="Company logo" />;
}
```

Code can append a `?query` or a `#fragment` to the imported value.
Use a `#fragment` to select an icon from an SVG sprite.

A `data:` URL in a rendered `src` or `href` fails the build.
Use an import that delivers the file, or a relative URL to a public file.

These file extensions work as asset imports.
Extension matching is case-sensitive.

- Images: `.apng`, `.avif`, `.bmp`, `.cur`, `.gif`, `.ico`, `.jfif`, `.jpeg`,
  `.jpg`, `.jxl`, `.pjp`, `.pjpeg`, `.png`, `.svg`, and `.webp`.
- Fonts: `.eot`, `.otf`, `.ttf`, `.woff`, and `.woff2`.
- Audio: `.aac`, `.flac`, `.m4a`, `.mp3`, `.ogg`, `.opus`, and `.wav`.
- Video: `.mov`, `.mp4`, and `.webm`.
- Other files: `.pdf`, `.vtt`, and `.webmanifest`.

Keep file and directory names URL-safe.
Use only letters, digits, dots, underscores, tildes, and hyphens in each path segment.
A name with a space fails the build.

In Serve, an edit to an imported file updates the views that use it.
Changes shows the views that reference the changed file.

## Consumer PostCSS

With the [Vite adapter](/docs/authoring/vite/), Mokly does not use the `postcss`
field. For Vite's default CSS transformer, use the PostCSS config that Vite
loads.

Without the adapter, name a module in the `postcss` field of a part. The path
is relative to the part's base folder. In a flat configuration, set `postcss`
at the top level, relative to `mokly.config.json`. Mokly supplies PostCSS.
Install the plugins in your repository.

```json
{
  "postcss": "postcss.config.mjs"
}
```

```sh
npm install --save-dev @tailwindcss/postcss autoprefixer
```

```js
// postcss.config.mjs
import tailwindcss from "@tailwindcss/postcss";
import autoprefixer from "autoprefixer";

export default {
  plugins: [
    tailwindcss({ base: import.meta.dirname, optimize: false }),
    autoprefixer(),
  ],
};
```

The default export contains an ordered plugin array, or a record of package
names and option objects. `map` is accepted and ignored. Other configuration
keys fail. Mokly emits no source maps.

Local helper imports keep their source locations. Plugin packages run unbundled
from your dependencies, so native bindings and package-relative files work.
Plugins are reused within a generation and start fresh for another generation.
Plugin file and directory dependency messages supply the watch inputs.

For Tailwind, prefer `source(none)` with explicit `@source` paths. This keeps
scans inside authored source trees. Use `@reference` when a CSS Module needs
Tailwind context without another emitted copy.

Each part's module transforms the CSS that the part's mockups and stories
import. A configured stylesheet, a declared stylesheet, a renderer, or a
preview file that only one part uses takes the module of that part. When
several parts use the same file, Mokly picks one of them:

1. The part with the deepest root that holds the file.
2. When no root of these parts holds the file, the part with the deepest setup
   folder that holds it. The setup folder is the parent of the part's
   Storybook folder, or the part's base folder when it has no Storybook
   folder.
3. Otherwise, the first of these parts in the configuration.

When two parts tie at step 1 or 2, the first of them in the configuration
wins. Mokly transforms the file once, with the module of the part that it
picks.

With or without the Vite adapter, import shared CSS from the renderer.
If Mokly must prune the file from an entry, use a JavaScript import in
that entry. With the Vite adapter, an `@import` of the same file keeps a
second copy in the entry's CSS.

## Runtime styles

Mokly collects styles from supported React Native Web, Emotion, and
styled-components registries, and from rendered `style` elements. The core puts
those rules in the document head before linked sheets. Use the renderer for
your product's providers. A custom styling library can return `style` elements
with its React tree.

## Loader choices

Only the default compiler applies these asset loaders.
For Vite, see [Module settings](/docs/authoring/vite/#module-settings).

A `file` loader in `moduleResolution.loaders` gives your code an asset token.
Mokly delivers the file and replaces the token with a relative URL in each
rendered document. Use `file` for `.txt` or the
[asset types listed in this guide](/docs/authoring/styles/#import-images-fonts-and-media).
The build fails if Mokly applies `file` to any other type.

Other configured asset loaders replace file delivery for their extensions.
Use `binary` or `text` to read the file's bytes or text during a render.
A `.txt` import gives its text by default.

An import attribute overrides a configured loader, including `file`.
For example, `with { type: "text" }` gives your code the file's text.
A CSS import stays a stylesheet even with an import attribute.
Only `empty` can override `.css` or `.module.css` handling.
The `.css` override opts out of plain CSS and CSS Modules. The `.module.css`
override opts out of CSS Modules alone.

With the Vite adapter, these stylesheet loader choices
apply to JavaScript imports of every supported stylesheet language.

## Configure stylesheet rules

Add ordered route rules to the `stylesheets` field of a part. Local
stylesheet paths are relative to the part's base folder, which is the
directory of `mokly.config.json` in a flat configuration. A rule matches the
entry's `path/index.html`, before viewport and color-scheme suffixes are
added.

```json
{
  "stylesheets": [
    {
      "match": "account/**",
      "stylesheets": ["design/base.css", "$componentStylesheets"],
      "lightStylesheets": ["design/light.css"],
      "darkStylesheets": ["design/dark.css"]
    },
    { "match": "**", "stylesheets": ["design/base.css"] }
  ]
}
```

The first matching rule of the entry's part applies. The rules of other parts
never apply, and two parts can use the same `match`. Shared links come first. The scheme's links
follow them. An HTTP or HTTPS URL stays external and is never fetched during
a build. A page and a Markdown document receive no configured links. A page
links its own CSS; a Markdown document uses Mokly's document styles.

A rule links its sheets into every entry that it applies to. Keep a rule for
CSS that all of those entries need, such as fonts. Import other CSS from the
module of the screen or component that uses it, so that it loads only in the
entries that import it. Some CSS needs a rule because a module cannot import
it. An HTML screen or component has no module, so a rule gives it its CSS. A
sheet for one color scheme loads from `lightStylesheets` or `darkStylesheets`.
An import names a local file, so an HTTP or HTTPS stylesheet loads from a rule.

In Changes, the comparison details name the bundle that holds each changed
rule. A configured or declared local stylesheet is a bundle of its own.
CSS that an entry, a renderer, or a Storybook preview imports belongs to
that module's bundle.

With the [Vite adapter](/docs/authoring/vite/), configured and component-declared
local stylesheets must use a lowercase suffix that Vite supports. For example,
use `Action.css`, not `Action.CSS`. Without the adapter, Mokly accepts `Action.CSS`.

With the adapter, if the source path does not end in `.css`, Mokly adds `.css`
to the output path. For example, `design/base.scss` becomes
`styles/design/base.scss.css` in the generated output.

## Place component styles

A JavaScript component can declare its public stylesheet list. Write each
local path relative to the base folder of the component's part. The document
links the files of components that actually render, in first-render order.
`$componentStylesheets` places those links among shared links. Without the
marker, they follow shared links and precede scheme-specific links. A file
listed by both configuration and a component links once.
