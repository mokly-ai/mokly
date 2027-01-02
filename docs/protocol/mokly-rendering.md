# Rendering And Document Assembly

This contract defines how the Rust core turns one view of an entry into a
document: the boundary between the core and the sidecar, the renderer modules,
and document assembly. The
[renderer stylesheet contract](./mokly-renderer-stylesheets.md) owns the
stylesheet list of a document and its order, the
[HTML screens contract](./mokly-html-screens.md) owns the template language,
the [sidecar contract](./mokly-sidecar.md) owns the JavaScript renders, the
[comparison contract](./mokly-comparison.md) owns ownership and ignore
regions, and the [artifact path contract](./mokly-artifact-paths.md) owns the
routes. Public-resource eligibility follows
[source protection](./mokly-source-protection.md) and the
[referenced closure](./mokly-public-closure.md).

## Rendering Boundary

The core composes every document in memory and owns its tree. It renders HTML
screens, HTML components, `.page.html` pages, and Markdown documents without
JavaScript. JavaScript runs only in the sidecar: `renderScreen` renders a
React screen, `renderComponent` one React component instance, `renderStory`
one story, and `renderPage` one `definePage` callback. A render returns an
HTML fragment, the styles the render produced, the resources the renderer
declared, and warnings. The core parses the fragment with a spec-compliant
HTML parser, reads its comment markers into ownership and ignore regions, and
grafts the tree in. [Document assembly](#document-assembly) writes the
instance and slot markers again around every composed region. The core memoizes every fragment
under the render graph of the
[architecture page](../architecture/rust-core.md#render-graph). A page render
returns a complete document instead, and the core applies the
[page contract](./mokly-pages.md) to it.

The [sidecar render records](./mokly-sidecar-render-records.md#results) define
the fragment shape. The fragment boundary carries logical instance and slot records and authenticated marker placements. Each placement names its
payload and its physical enclosing marker. The provider captures these
records from Mokly's API wrappers, independently of consumer HTML. The core
checks them against the parsed comments, including parent relationships,
before grafting. A consumer comment cannot create a placement record. These
records are private rendering data and never enter served document bytes.
The authenticated adapter-output placement lets the core put a component's
root range inside consumer renderer wrappers. The core consumes that private
placement and writes no root or output marker.

Every screen and component is a render over props under the
[entry props contract](./mokly-entry-props.md); a variant is a props set.
The core renders one document per view, that is per viewport and colour
scheme that the entry enables. Light is the canonical scheme. A page and a
Markdown document have no viewport axis.

Mokly depends on no consumer component library, React Native Web, product
tokens, or app components. `@mokly/mokly` declares `react` and `react-dom`
`>=19.0.0` as peer dependencies and ships no private runtime. The sidecar
resolves both from the side's configuration directory through that side's
module resolution settings and bundles every entry module, stories file,
and the renderer module of each part into one graph with one React instance,
under the [bundling rules](./mokly-sidecar.md#bundling). The same holds when
Mokly is installed locally and when npx fetches it into its cache; the
`renderer` and `postcss` modules of each part resolve from the
[base folder](./mokly-configuration-parts.md#paths) of their part, never from
the temporary directory or the npx cache.

## Renderer Module

The optional `renderer` field of a
[part](./mokly-configuration-parts.md#part-fields) names one consumer module,
the renderer of the part. The sidecar bundles it with the entry modules. It
calls its default export around every React screen render and every React
component render of the part, including a component that an HTML screen uses.
A render belongs to the part of the module that exports its screen or
component. So a component that an HTML screen of another part uses renders
with the renderer of its own part. A component that a React screen renders
through its `Component` member renders inside the render of that screen. A
story renders through Storybook's own decorators, and a page keeps its own
document, so neither is wrapped.

Decision: each screen or component render uses the renderer of its own part,
also when a document of another part embeds the component. In the same way, a
component of another Vite graph renders with the renderer of its own graph.
The renderer of the document's part was rejected, because the embedded
component then renders without the providers of its own product.

The module is consumer code: it installs a theme provider, collects React
Native Web styles, injects product fonts, or establishes other render context.
It has one synchronous default export with this contract:

```ts
import type { ReactNode } from "react";
import type { ColorScheme, Viewport } from "@mokly/mokly";

interface RenderInput {
  colorScheme: ColorScheme;
  entry: { kind: "screen" | "component"; path: string; title: string };
  node: ReactNode;
  props: Readonly<Record<string, unknown>>;
  viewport: Viewport;
}

interface RenderResult {
  node: ReactNode;
  resources?: readonly string[];
}

export default function render(input: RenderInput): ReactNode | RenderResult;
```

- `node` is the entry's render over the props of the entry or the variant;
  `props` repeats them. The renderer returns the node it wants rendered,
  normally `node` inside its providers. It returns no HTML string and no
  document; the sidecar renders the returned node to a fragment.
- Styles that the render produces reach the document through
  [style collection](./mokly-sidecar.md#style-collection): a style registry
  the sidecar knows, or `<style>` elements in the returned tree. Their owner
  is the rendered component, or the entry for a whole-screen render.
- `resources` names repository-relative public files that the document uses
  without a reference the parser can read, such as a font that a script of
  the renderer loads. Each enters the referenced closure as a seed with the
  entry as owner, after the same checks as a document link; a seed grants no
  access and supplies no CSS evidence.
  A seed that names a `.css` file still enters the closure and raises the
  `stylesheet-owner` warning for the view: `renderer resource "<path>" is a
stylesheet and supplies no CSS evidence. Import the CSS or declare it in
stylesheets instead.` A stylesheet reaches the CSS evidence only through an
  import or a `stylesheets` declaration.
- The renderer reads `colorScheme` and `viewport` to select its theme and
  layout. It cannot write the `html` element, the head, or the stylesheet
  links. Mokly owns no product theme state.
- A configured renderer must default-export a function. A missing or invalid
  default export fails with `renderer default export must be a function`.
  A renderer that throws or returns a value that is not a React node fails
  the render with `render-failed` under the sidecar contract.

An error of Mokly's own code fails the render of a screen, a component, a page,
or a story with the first such error. Mokly's own code includes the `Component`
wrapper of a registered component, `MockLink`, `mockLink`, and `ReviewIgnore`.
The render fails also when the error never leaves the author's code: when a
`Suspense` boundary shows its fallback in place of the error, when the author's
code catches it, or when it stays in a nested `renderToStaticMarkup` call. The
rule covers all synchronous work of the render, also an event listener that runs
in another async context. A helper in such a listener belongs to the render that
runs, so a valid link works there, and an error names the entry of that render.
A listener that an earlier compile left in the process keeps the definitions of
that compile. Its content shows in the render without an error, unless the
render fails for one of two reasons: a helper in it finds no render of its own
compile, or the page holds a `mockLink()` result of that compile. Each of these
two messages ends with these words: "the code can belong to an earlier compile,
so remove its event listener when the module runs again". A failure with another
cause does not have these words. For a story, the rule covers the React render,
not its loaders and hooks. An error of the author's own code inside a `Suspense`
boundary keeps the fallback, under the [instance rules](./mokly-instances.md).
An error that a getter in the props of one of these helpers throws is an error
of the author's own code. So is an error of a getter in the props of a story
component, or in the props of an element that those props hold.

Decision: a caught error of Mokly's own code fails the render too, because it
names a fault of the catalogue, and the fallback would hide that fault.

## Document Assembly

The core assembles one document per view from the composed tree; nothing is
written into the repository:

- `<!doctype html>`, an `html` element with `style="color-scheme: light"` or
  `style="color-scheme: dark"`, and a head with the UTF-8 charset meta, the
  viewport meta, the entry title, the collected style elements as
  `<style data-mokly-owners>` elements under
  [style ownership](./mokly-comparison.md#style-ownership), and the stylesheet
  links of the [renderer stylesheet contract](./mokly-renderer-stylesheets.md).
  The body holds the composed fragment. A consumer sets a root
  class, a theme attribute, or a `lang` through the renderer's wrapper
  element or the screen body.
- Component instances, slots, and ignore regions are node annotations of the
  tree under the [comparison contract](./mokly-comparison.md#markers); ignore
  scopes are resolved during composition and leave nothing in the output.
  Served and built documents keep the instance and slot markers of the
  comparison contract and embed no catalogue data.
- After composition the core adapts `to` controls under the
  [link control contract](./mokly-link-controls.md), rewrites every complete
  or relative `mock:<path>[#fragment]` value in `href` and `data-nav-href`
  under the [navigation contract](./mokly-navigation.md), and validates
  links, anchors, and resources under
  [link validation](./mokly-link-validation.md) and the
  [referenced closure](./mokly-public-closure.md), where a relative reference
  resolves against the document's route. A logical `href` is valid
  only on a native HTML or SVG link; a document with an activatable catalogue
  link rejects `<base href>`. A Markdown document also passes
  [document safety](./mokly-document-safety.md).
- The core records the entry's usage, resource evidence, and instance
  identities from the attached regions into the catalogue model; the
  [shell delivery contract](./mokly-shell-delivery.md) delivers them in the
  entry detail.
- The document is serialized once. Identical inputs give identical bytes on
  every platform; `documentKey` is the document node's key, the hash of those
  inputs, and exists before the render. Serve answers
  `/static/mokly-generated/<route>`, `build` writes
  `static/mokly-generated/<route>` into its output directory, and the base
  side of a comparison renders the base commit's sources through the same
  path. The [artifact path contract](./mokly-artifact-paths.md) names the
  routes.

A build warning that a render raises, such as a link control tier or a
foster-parented component element, follows the
[build warning record](./mokly-build-warnings.md); it never enters the
document bytes.

## Related Docs

- [Render sidecar](./mokly-sidecar.md)
- [HTML screens, pages, and use cases](./mokly-html-screens.md)
- [HTML components](./mokly-html-components.md)
- [Renderer stylesheets](./mokly-renderer-stylesheets.md)
- [Imported stylesheet delivery](./mokly-imported-styles.md)
- [Rust core architecture](../architecture/rust-core.md)
- [Data flow](../architecture/rust-core.md#data-flow)
