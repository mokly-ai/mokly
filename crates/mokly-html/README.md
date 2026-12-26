# mokly-html

`mokly-html` composes HTML screens, components, and pages for the Mokly Rust
core. Depend on it for HTML5 trees, template rendering, Markdown documents,
and the JavaScript fragment boundary. `mokly-catalogue` prepares definitions.
`mokly-graph` schedules renders and validates their asset closures.

## Responsibilities

- Parse HTML through a package-owned HTML5 arena and keep owned, thread-safe trees.
- Read delivered HTML and XML files for document references.
- Coerce component attributes with the shared prop schemas.
- Render authored HTML and saved slots through the catalogue's template engine.
- Resolve template value handles, `mokly-if` results, viewports, slots, and ignore scopes.
- Attach instance, slot, root, and ignore regions as tree nodes.
- Adapt catalogue controls and rewrite logical links to portable URLs.
- Render Markdown and apply its independent final safety allowlist.
- Rebuild the root JavaScript request of a store-served view without
  composing it, through the same builders as a fresh render.

## What This Crate Does

`HtmlComposer` implements `dyn Composer` over a prepared catalogue and an
injected `dyn FragmentRenderer`. It renders screen, component, and page bodies
as text before parsing them. Each saved slot renders with its supplier's props.
The tree pass resolves typed prop values and visibility results. Viewport
selection stays in that pass. The
[template contract](../../docs/protocol/mokly-html-templates.md) defines these rules.
Literal integer component attributes use the same binary64 rounding as saved
props. Numeric `enum`, `const`, and `oneOf` coercion returns the same rounded
values. Each component element and each authenticated JavaScript component
instance, including a nested React invocation, reports `props-unsafe-integer`
for each unsafe integer in its props. The subject of this invocation warning is
the rendered entry, and its message names the component path and the instance
id.
Named slots retain their supplier's value handles and owner. A repeated slot
has one logical input and multiple physical ranges. A component's own page
has the root range `r-0` and no root marker.

The [prepared roots and root requests](./prepared-roots.md) page covers the
own root that a Serve background view prepares before composition, the root
request builders that every path shares, and the trait defaults.

`parse::html` reads HTML through the catalogue's shared HTML driver with
scripting disabled. The catalogue checks and the template parse use the same
driver. Authored parses remove unknown ignore-wrapper attributes. The template
parse maps each element, output failure, and traced parser error to its
authored file, line, and column.
The template parse keeps verified value handles as element annotations and
keeps the authored `$path` in each attribute. The plaintext repair carries
these annotations and source locations by serialized start tag. Parser
reports for the authored body come from its first parse.
The parse cache shares rendered trees and output checks across documents and
threads. It holds at most 32 MiB and evicts the least recently used tree first.
Its key covers the source identity, the parse mode, the rendered text, its
output spans, and the verified handle sites with their restored attribute
values. A macro can emit the same rendered text and spans with a different
path. Concurrent requests for one key share one parse. Each composition gets
its own tree and resolves values from its current render's handle table.
A deferred value-path error reports the authored attribute location when
composition reads the prop or condition. A saved slot uses its supplier's YAML
source for that location.
Delivered parses keep every authored attribute. Composition
re-parses its output as delivered HTML. Usage and comparison use that
browser tree. Split instance, slot, and ignore regions lose their regions.
A re-owned instance with a colliding identity also loses its region. The
`html-foster-parented` warning names the component element and parent; shared
body warnings use the parent entry once across its variants.

`delivered_document::read` selects markup by the file's inferred media type
and decodes UTF-8 and UTF-16 byte-order marks. It reads HTML and unknown
types as HTML. For XML types it also visits the XML elements with their
namespace URIs and local names. It skips files of other known types.

Tree conversion, composition, serialization, metadata repair, cloning,
structural equality, debugging, and destruction use explicit work stacks.
A 100,000-level document uses an ordinary caller or worker thread. Prop data
and schemas retain their separate bounded validation contract.
Link-control adaptation keeps one stack of ancestor features. It copies no
ancestor lists or child subtrees while it walks the document.

The [serialization and normalization](./serialization.md) page covers the
serializer's text modes, `plaintext`, nested `noscript` elements, the parser
context, and the plaintext check of the normalization reparse.

`tree::Node` has explicit region nodes. Comparison consumes those nodes.
Sidecar style elements carry typed per-rule owner annotations through HTML
reparsing. Assembly retains the original style text and delivery grouping;
comparison reads the separate metadata.
Authored attributes cannot create these trusted records. The public annotation
types have no serde decoding implementation; private comparison codecs own
their in-process mirror records.
`serialize::html` writes instance and slot comments for the frame probe.
The authored HTML sink removes ordinary unknown ignore-wrapper attributes when
it creates elements. The delivered sink keeps those attributes until
composition filters them, with the same rule, directly after it parses callback
HTML and before any other step reads them. Callback documents
use the delivered parser, but the browser does not receive the wrapper nodes.
The shared driver gives authored elements their source locations before HTML
table repair. Diagnostic identities do not expose discarded values.
Catalogue preparation reports `html-ignore-attribute` once per shared body
and attribute. For a page callback document, composition reports this warning
for the attributes that it removes, once per page and attribute, with the
page's `entry` subject. The
[HTML screens contract](../../docs/protocol/mokly-html-screens.md#links-and-markers)
defines which wrapper the message names. Composition reports these warnings
before the page and source checks run, so a later failure keeps them. Those
checks read the first driver pass of the callback HTML. The plaintext repair
pass does not feed them. Unknown
attribute values are not evaluated. Strict builds fail on these warnings.
Reserved navigation names are not unknown attributes: composition keeps them,
as the authored parse does, and reserved navigation metadata keeps its
existing check. In callback output, a duplicate navigation attribute, such
as `href`, fails with `duplicate navigation attribute <name>`, and any other
duplicate attribute fails with `duplicate attribute <name> in consumer output`.
The template parse checks duplicate attributes in bodies and saved slots.
It also checks the rendered structure of a page and forbidden elements
produced by a template. It reports `html-element` for a hyphenated tag name
outside `mokly-` that template output writes. A component call uses a literal
tag name that the component registry holds.
Ignore scopes resolve during composition. Ignore and link comments do not
reach the output. Fragment markers require authenticated input and placement records. The
provider returns those records separately from consumer HTML. The core
checks exact payloads, parent relationships, complete consumption, and returned
instance props against each component schema in Rust. A private
adapter-output placement lets the core attach the component root inside
consumer renderer wrappers. Only instance and slot markers reach served bytes.

`markdown::LinkResolver` classifies source-relative links before rendering.
`links::rewrite` returns logical references for cross-view anchor validation
by the graph. The crate performs no direct filesystem access or writes.
The graph rewrites closed asset tokens whose paths are portable. It uses
document-relative URLs in the final tree. Replacement does not depend on the
generation's asset membership. Collected style text and attribution records
receive the same URLs. Comments and tokens with non-portable paths stay unchanged.

Each rendered Markdown document inlines one package-owned stylesheet. It
starts with one `@font-face` rule for each face that the viewer delivers,
Geist and Geist Mono, whose address is relative to the document's own route,
so `markdown::render` takes that route. The two fixed parts follow. The first,
`src/document_palette.css`, holds the colours and font stacks of the Light and
Dark documents as custom properties; it is generated from the Canvas palette
of `@mokly/ui`, which the shell draws in. The second, `src/document.css`,
holds the hand-kept typography, which reads them. `safety::validate` accepts
only the stylesheet of the document's own route. The
[closure contract](../../docs/protocol/mokly-public-closure.md#referenced-closure)
gives the face rule.

## Quick Start

```rust
use mokly_catalogue::html_input::DeliveredHtml;
use mokly_catalogue::template_types::Template;
use mokly_html::{parse, serialize};

let tree = parse::html(DeliveredHtml::fragment("<main><p>Hello &amp; welcome</p></main>"));
assert_eq!(serialize::html(&tree), "<main><p>Hello &amp; welcome</p></main>");

let template = Template {
    source_path: "specs/home.screen.html".into(),
    source: "<main>Hello</main>".into(),
    body: "<main>Hello</main>".into(),
    body_offset: 0,
    page: false,
};
let authored = parse::html(template.located_html());
assert_eq!(serialize::html(&authored), "<main>Hello</main>");
```

## Development

```bash
cargo test -p mokly-html
cargo test -p mokly-graph --test render_tests
cargo clippy -p mokly-html --all-targets -- -D warnings
```

Do not edit `src/document_palette.css`. Change the palette in `packages/ui`,
run `npm run palette:generate` from the repository root, and commit the
result; `npm run palette:check` fails while the file differs from the
palette. The Markdown document snapshots of both test commands above show
each change of either stylesheet part.

Enable `mock` for the unimock fragment and composer boundaries. Unit tests
mock impure boundaries. Graph integration fixtures exercise complete rendered
document snapshots, assets, and eviction.
The native HTML sweep fixture covers front matter, template spacing, variants,
named and repeated slots, ignore scopes, link controls, and resource closure.
The link-control tests cover the ancestor and descendant placement matrix.

The parser differential test reads the tracked inputs in
`tests/fixtures/differential`. It requires each tree to equal html5ever's own
parse without positions, and it keeps each position table as an `insta`
snapshot. When a parser change moves a position on purpose, rerun the test
with `INSTA_UPDATE=always` and review each changed `.snap` file.

The html5lib tree-construction corpus in `tests/fixtures/html5lib` is test
data from html5lib-tests commit `9329e64`, the last commit before that corpus
moved to web-platform-tests, under its MIT license. Each corpus input must
parse as a document and as a `body` fragment to html5ever's own tree, and each
recorded position must name its own start tag. The corpus has no duplicate
attributes and no text that a CDATA section reorders, so the tracked fixtures
cover those steps. Neither directory is part of the crate build.

The integration test `tests/source_map_corpus_tests.rs` reads both directories
and checks the `mokly-catalogue` source map of each text token and attribute
value. Each map must be monotonic and stay inside its source interval, and each
aligned byte must equal its source byte or be an LF from a CR.

### Key Code

- [`src/composition.rs`](./src/composition.rs) defines `Composer` and
  `HtmlComposer`, which compose a screen, component, or page from a
  `ComposeRequest` into a `Composed` document. `Composer::prepare_root` and
  `Composer::compose_prepared` split a Serve background view at its own root
  fragment. `Composer::can_prepare_root` answers, without a `ComposeRequest`,
  whether `prepare_root` can prepare an entry. `Composer::record_served`
  passes the root JavaScript request of a store-served view to the fragment
  boundary without composing it. An HTML template entry records nothing.
- [`src/story_failure.rs`](./src/story_failure.rs) composes a saved story
  error document with its own style element, an empty root region, and a route warning.
- [`src/fragment.rs`](./src/fragment.rs) defines `FragmentRenderer`, the
  JavaScript fragment boundary, with its `FragmentRequest` and `Fragment`
  records. A failed story fragment carries its export ID, name, and reason.
  `FragmentRenderer::record_served` records a request without a render.
- [`src/tree.rs`](./src/tree.rs) defines `Node`, `Element`, and `Region`, the
  owned HTML5 tree with explicit composition regions.
- [`src/embeds.rs`](./src/embeds.rs) names the elements that load another
  document. `embedded_document` gives the document that a browser loads for one
  element. The embed scan of static output and the CSS evidence of
  `mokly-compare` use this rule. `holds_embed_markup` finds any of the elements,
  or a `base` element, in a tree, for the before document writes of the view
  pass.
- [`src/parse.rs`](./src/parse.rs) provides `html`, which parses authored or
  delivered HTML through the catalogue's shared driver with scripting disabled.
  The input type chooses the parse. Its crate-private `consumer` parses
  callback HTML once and returns the tree with the `SourceChecks` of that pass.
- [`src/delivered_document.rs`](./src/delivered_document.rs) provides `read`,
  which visits the markup trees of a delivered file for reference scans.
- [`src/pipeline/runner.rs`](./src/pipeline/runner.rs) runs that driver with
  the tree arena and applies the plaintext repair. It gives an optional token
  observer the original input only, so the repair pass cannot replace the
  source evidence.
- [`src/parse_cache.rs`](./src/parse_cache.rs) holds the shared rendered-body
  cache. `ParseCache::register` gets a cached tree or joins a pending parse.
  `ParseRequest::wait` completes the request. [`src/parse_capacity.rs`](./src/parse_capacity.rs)
  charges the allocations that a tree and its diagnostics retain.
- [`src/source_checks.rs`](./src/source_checks.rs) defines `SourceChecks`, the
  token observer that records the page structure and first markup violation.
  It runs on rendered templates and callback HTML. The public `validate` and
  `page` functions run checks over their own token pass.
- [`src/html_sink.rs`](./src/html_sink.rs) implements the html5ever
  `TreeSink` and the `DriverSink` hooks for the tree arena.
- [`src/serialize.rs`](./src/serialize.rs) provides `html`, which writes
  deterministic document bytes with the instance and slot markers.
- [`src/source_locations.rs`](./src/source_locations.rs) renders catalogue
  templates and locates their parsed elements and errors in authored source.
- [`src/props.rs`](./src/props.rs) provides `coerce` and `validate` for
  component props. The same validation applies to typed values and literal
  attributes after coercion.
- [`src/links.rs`](./src/links.rs) provides `rewrite` and `references`, which
  turn logical links into portable URLs and anchor records.
- [`src/template_routes.rs`](./src/template_routes.rs) provides `inputs` for
  planning logical destinations with the props of each HTML component call.
- [`src/controls.rs`](./src/controls.rs) provides `adapt`, which validates and
  adapts link-control roots.
- [`src/markdown.rs`](./src/markdown.rs) defines `LinkResolver` and `render`,
  the Markdown renderer with injected link resolution.
- [`src/document_style.rs`](./src/document_style.rs) builds the stylesheet that
  `render` inlines for a route: the viewer's face rules at that route's
  address, then the fixed parts.
- [`src/document_palette.css`](./src/document_palette.css) and
  [`src/document.css`](./src/document.css) are the generated colours and font
  stacks and the hand-kept typography of that stylesheet.
- [`src/safety.rs`](./src/safety.rs) and [`src/url_safety.rs`](./src/url_safety.rs)
  hold the final Markdown allowlist and the URL policy of composed documents.
- [`src/error.rs`](./src/error.rs) defines `HtmlError`, the typed composition
  failure with its authoring diagnostics.
  [`src/error_text.rs`](./src/error_text.rs) gives `HtmlError::text` and the
  text of its internal error as a `MessageText` of `mokly-model`: the crate
  tag and Mokly's words are fixed parts, and each value is an input part.
  Their `Display` prints the joined text.

The [prepared roots](./prepared-roots.md#key-code) and
[serialization](./serialization.md#key-code) pages name more entry points.

### Related Docs

- [HTML screens](../../docs/protocol/mokly-html-screens.md).
- [Render graph and cache](../../docs/protocol/mokly-runtime.md#render-graph-and-cache).
- [HTML components](../../docs/protocol/mokly-html-components.md).
- [Markdown documents](../../docs/protocol/mokly-documents.md).
- [Link controls](../../docs/protocol/mokly-link-controls.md).
- [Comparison tree](../../docs/protocol/mokly-comparison.md).
- [Document safety](../../docs/protocol/mokly-document-safety.md).
- [Rust core architecture](../../docs/architecture/rust-core.md).
