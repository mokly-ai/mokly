# mokly-css

`mokly-css` prepares stylesheet delivery for Mokly. Depend on it to bundle
local CSS, scope CSS Modules, deliver opaque CSS assets, and attribute changed
public stylesheet rules. `mokly-graph` owns cache keys and resource routes.
`mokly-render` supplies consumer PostCSS through the sidecar. `mokly-compare`
calls the matching and attribution functions for Changes.

## Responsibilities

- Resolve each root's local import closure through `dyn ImportResolver`.
- Prune renderer-owned imports before consumer processing.
- Scope local CSS Module names with repository-path hashes.
- Bundle on `lightningcss` without minification or target lowering.
- Deliver Vite-transformed CSS without a second import walk or scoping.
- Rewrite local URLs and retain opaque asset identities and digests.
- Return parsed source bytes, opaque input metadata, and importing-source attribution.
- Collect unoptimized rules and diff occurrences without losing declaration order.
- Match selectors on composed-document arenas with a conservative keep list.
- Trace changed design tokens to the rules and `style` attributes that read them.
- Join equal rule copies and filter nested own-page matches before attribution.
- Cache parsed sheets by content under an explicit retained-byte bound.

## What This Crate Does

`Compiler` implements `dyn StylesheetBundler`. It receives `dyn SourceTree`,
`dyn ImportResolver`, and `dyn CssProcessor`. `IdentityProcessor` handles a
catalogue without consumer plugins. A sidecar adapter implements the same
processor boundary for PostCSS. It receives the stylesheets that earlier roots delivered and
returns plugin provenance and directory watch recipes beside the transformed
text. The graph protects those inputs and reports plugin-specific recovery
actions. Selected dependency roots keep their logical `node_modules` names.

`SourceResolver` implements `ImportResolver`. Imports share aliases, package
roots, and the other resolution settings with the JavaScript graph under the
[imported styles contract](../../docs/protocol/mokly-imported-styles.md). The
core supplies configured package roots as ordered logical dependency
directories. Imports inside a logical dependency root try package-local
`node_modules`, then siblings at that root, then the mapped authored
ancestors. This keeps package CSS and JavaScript on the same copy.
`Package` reads each package manifest with esbuild's rules. It removes a
leading byte order mark, takes the first value of a repeated field, and counts
an empty main field as absent. The path of a main field starts at the package
folder, so `./` names that folder and loads its `index.css`. It decodes only the fields that a lookup asks
for. `package_exports` selects the target of a
package export with esbuild's rules from the ordered entries that `Package`
keeps.
Workspace package stylesheets can resolve to sources in the selected tree.
See [workspace package sources](../../docs/protocol/mokly-comparison-packages.md#workspace-package-sources).
`Resolution.source_packages` carries the `sourcePackages` entries of each
configuration in the
[layout order](../../docs/protocol/mokly-comparison-packages.md#layout-order),
with `None` for `false`. `SourceResolver` returns `CssError::WorkspaceImport`
when lookup by package name reaches a missing target below a subfolder of
the package root. An entry of `false` suppresses the hint when lookup
reaches it. The public `workspace_package_name` finds the
package `name` of a target on one side. `mokly-compare` uses it for the
`ignored-module` warning.

The same contract owns the `styles/` and `assets/` delivery routes. URLs keep
query and fragment suffixes. Public resources never read private CSS inputs by
their authored paths.

`vite::bundle` delivers the stylesheets of one root that the
[Vite adapter](../../docs/protocol/mokly-vite-adapter-styles.md) transformed.
A `dyn vite::Transform` from `mokly-render` gives it each `vite::Stylesheet`:
the CSS, the class map of a CSS Module, the digests of its inputs, and the
importer of each input that no plugin reported. It runs
no import walk and no CSS Modules scoping. It rejects a stylesheet that changed
during the transform and a local `@import` that remains. It rewrites and
delivers each local `url()` as `Compiler` does. It records the digest of each
input in `Bundle::dependency_digests`. An input outside `node_modules` with an
importer goes into `Bundle::imported_by`. Any other input outside
`node_modules` goes into `Bundle::plugin_inputs`, with the transformed
stylesheet as its origin. `mokly-graph` adds both kinds to the source
inventory as protected inputs.

`modules::scope` returns CSS and sorted class exports from the one naming rule
of the [CSS Modules contract](../../docs/protocol/mokly-imported-styles-modules.md).
The map is suitable for the sidecar's CSS Modules table. Plain CSS has no map.
Declaration-list at-rules retain their values. An independent token check
rejects scoping that changes anything beyond local names and the module
scope and composition syntax. Declaration-only at-rules such as `@font-face`
end a non-custom statement at its first `{}` block, as postcss does. A nested
at-rule keeps its prelude as authored, except the keyframes name and an
`@scope` selector.

The renamer, the module check, and the token check share one statement reader.
It takes each statement's start and kind from cssparser's own rule parsers. So
all three scanners agree with `lightningcss` on each statement that
`lightningcss` keeps, with two exceptions. In the declaration-only at-rules
above, kept text can read as other statements. Outside a style rule, an
`@-moz-document` block reads as the block of a style rule. `lightningcss`
parses it as a rule list there, as it parses `@media`.

Before each stylesheet statement, the reader skips the HTML comment tokens
`<!--` and `-->`, as cssparser does. Text that `lightningcss` drops or rejects
can read as other statements. For example, in a rule list such as the
stylesheet or a keyframes block, a `;` also ends a statement for the reader,
but cssparser ends a style rule or a keyframe only at its `{}` block.

`rule_collection::collect` returns a complete rule list or a whole-sheet parse
failure. `rules::diff` cancels equal occurrences before pairing declaration
edits. `rule_matching::match_document` uses Servo `selectors` against both
available document arenas. It keeps every element that a resolved selector
matches. An unresolved selector keeps no elements.
A rule change that changes only custom properties is a token change. Each
parsed source has a reader index from each custom property name to the rules
that read it through `var()`, so the matching looks up only the changed names
and the names that read them. The reader matches stand for the matches of the
token change, under [CSS token tracing](../../docs/protocol/mokly-css-token-tracing.md).
Deep documents follow the `:has()` rule of the
[attribution rules](../../docs/protocol/mokly-css-attribution-rules.md), with
the depth bound in `rule_matching::MAX_HAS_TREE_DEPTH`. `MatchTree` preserves
parsed element relationships and component containment. The HTML adapter
keeps ignored-region content, marked `ignored`, and omits inert template
contents. Matching skips ignored elements as targets. `ContainmentPath` shares
immutable parent links between elements, copied matching trees, embedded
documents, and detached match proof. Every source keeps physical containment.
Owned proof also keeps the shared supplier path for its nested filter. Linked
and ownerless proof retain no supplier path. Callers read
`MatchProof::regions()` for physical ancestry. Physical and supplier links
share exact instance identities, so repeated component paths cannot make a
receiving copy look like the supplying instance.

`attribution::observe` and `attribution::observe_owned` detach the matches of
one stylesheet before the caller releases its documents. They keep a selector
only when it is unresolved or has a match, and a rule only when it keeps a
selector. When a call has changed rules but keeps none, it keeps one marker
rule: the stylesheet, the identity `(None, None)`, and no selector. The marker
proves no match, owner, or own page. It only marks its stylesheet as examined.
A whole-sheet parse failure keeps its unresolved observation. A kept selector
keeps one match proof for each distinct chain: the region link and, in an
owned call, the input link. Elements of one component region share one region
link, so they keep one proof. The rules of one call share one `Arc<str>`
stylesheet route. `RuleObservation.identity` is an `Arc<RuleIdentity>`, so a
caller can give equal identities one copy. `OwnPageMatches` keys on that
shared identity.

`attribution::attribute` joins equal rule observations, collects unfiltered
own-page matches, and filters nested components before one record reduction.
Owned head styles, ownerless head styles, and linked CSS share that reducer.
Kept own-page source paths remain separate from published ownership records.
Callers use those paths for direct preview states and dependency reasons.
When no rule gives an examined source a record, that source has one
empty-selector `excluded` record. Unresolved proof takes precedence for the
same selector and source.
`inline_attribution` uses the linked observation boundary for ownerless head
rules. `observe_owned` retains the declared owner and supplier filter.
Declared owners claim physical instances even when their own pages have no
match. Ownerless rules require catalogue-wide own-page proof, as linked CSS
does. The
[CSS change attribution contract](../../docs/protocol/mokly-css-attribution.md)
owns the published evidence.

`MemoryParsedCss` shares equal bytes across paths and sides. Its eviction
changes work only. Evidence retains each source's public route.

`MemoryReferenceCache` keeps the `syntax::references` result of each distinct
text, keyed by its SHA-256 digest, within a byte bound. Each result equals a
direct scan. A text that cannot hold a reference returns an empty list without
a lookup. Its eviction changes work only.

Opaque assets use `Bundle.assets` records with logical paths, confined source
identities, SHA-256 digests, and input aliases. `Bundle.inputs` retains parsed
CSS only, under each link name and physical name of a file. `Bundle.delivered`
holds the one path under which the CSS holds each stylesheet. The graph checks asset streams against these digests at delivery.
CSS `url()` accepts only the stylesheet asset types. JavaScript imports also
accept additional types for images, media, and documents.
Stylesheet delivery and document asset tokens share the portable path rule.
It rejects empty path segments, including an empty selected dependency-root index.

`Bundle.read_evidence` retains distinct observed and late input versions.
Combining stylesheets preserves both kinds without overwriting earlier
witnesses. Plugin dependency inputs use digests, separate from parsed CSS
bytes. They keep source protection and graph invalidation without retaining
file bodies.

`lightningcss` recurses once per nesting level, so compilation, bundling, CSS
Modules scoping, and rule collection stop at its nesting limit. That limit
depends on the nesting form and the build profile. Every measured form
survives at least 32 levels on a 2 MiB worker stack, far more than authored
stylesheets nest.

## Quick Start

```rust
use mokly_css::error::Result;
use mokly_css::modules;

fn scope_card() -> Result<()> {
    let (css, exports) = modules::scope("ui/card.module.css", ".card { color: red }")?;
    assert!(exports["card"].starts_with("mokly_"));
    assert!(css.contains(&exports["card"]));
    Ok(())
}
```

## Development

```bash
cargo test -p mokly-css
cargo clippy -p mokly-css --all-targets -- -D warnings
```

Tests use unimock at source, resolver, and processor boundaries. Graph
integration tests verify complete delivery with real authored fixtures.
`tests/nesting_depth_tests.rs` re-runs its own test binary to find the deepest
CSS that each Mokly scanner and pipeline survives on a 2 MiB worker stack. Run
it with `--nocapture` to print the limits, and with `--release` for release
builds.

`src/_tests_/token_grammar_tests.rs` checks that the shared statement reader
reads the block of each block at-rule as `lightningcss` parses it. Its one
listed exception is an `@-moz-document` block outside a style rule. The test
also fails when that exception no longer differs.

### Key Code

- [`src/compiler.rs`](./src/compiler.rs) defines `Compiler`, the
  `StylesheetBundler` that reads, transforms, scopes, and bundles one root.
- [`src/vite.rs`](./src/vite.rs) defines `Transform`, the boundary that
  supplies Vite's result for one stylesheet, and `bundle`, which validates and
  delivers the transformed stylesheets of one root.
- [`src/delivery_record.rs`](./src/delivery_record.rs) defines
  `DeliveryRecord`, the stylesheets that earlier roots delivered and that a
  `StylesheetRoot` excludes. It holds a plain stylesheet by its physical file
  and a CSS Module by the path of its class map.
- [`src/types.rs`](./src/types.rs) defines the `StylesheetBundler` and
  `CssProcessor` boundaries and the `StylesheetRoot` and `Bundle` records.
  `StylesheetBundler::settle` runs after the last root of a build.
  `StylesheetRoot::postcss` names the PostCSS module of the owner part of a
  root.
  `ViteStylesheetFolder` names the owner of the Vite setup that transforms a
  root: the folder graph that imports it, or the owner part of a stylesheet
  that no graph imports. A `PrefixedRenderer` root, the renderer copy of a
  later graph, carries the name of its graph and its `ViteRouteSetup`: the
  Storybook folder of the graph, or the base folder of its app setup. Its
  route writes that folder before its module path, and `vite-app` after the
  base folder of an app setup, under the folder route rule of the
  [imported styles contract](../../docs/protocol/mokly-imported-styles-graph-routes.md#routes-of-later-graphs).
- The stylesheet asset types and the unsupported-extension list come from
  [`mokly-content-types`](../mokly-content-types/src/lib.rs).
- [`src/paths.rs`](./src/paths.rs) supplies the shared portable path rule
  for stylesheet routes, asset delivery, and document asset tokens.
  `paths::escape_segment` writes a route segment as `x~` and the lowercase
  hexadecimal of its UTF-8 bytes, the escape of a folder segment of a later
  renderer route that cannot form a route. The repository root, the base
  folder of an app setup with one empty segment, becomes `x~`.
- [`src/resolver.rs`](./src/resolver.rs) defines `ImportResolver` and
  `SourceResolver`, which resolve imports through the injected source tree.
  `Resolution::stylesheet_extensions` gives the extensions that an import without
  an extension tries, as esbuild does.
  `ImportResolver::workspace_source` names the source that replaces a built
  file of a workspace package.
- [`src/file_lookup.rs`](./src/file_lookup.rs) defines `FileLookup`, which
  selects the file that a resolved path names: the file, the file with an
  extension, or, for a folder, the entry files of its `package.json` and then its
  index files.
- [`src/own_package.rs`](./src/own_package.rs) defines `OwnPackage`, which finds
  the package that holds a stylesheet, for an import of that package by its own
  name. It also tells whether a TypeScript configuration can map the import,
  because an installed file then stays first.
- [`src/import_start.rs`](./src/import_start.rs) defines `Starts`, which
  gives where an import starts: the places beside its stylesheet, and the file
  whose folders hold the packages. An import starts from the real path of the
  stylesheet. The start from the written path can name the same file.
- [`src/import_lookup.rs`](./src/import_lookup.rs) looks an import up from both
  starts, and chooses the file. The real path decides. The written path gives the
  name of the same file, and a package that the real path does not give.
- [`src/asset_lookup.rs`](./src/asset_lookup.rs) finds the file that a `url()`
  names, from the real path of its stylesheet. The Vite adapter does not use it,
  because it writes each URL from the name of the stylesheet.
- [`src/package_copy.rs`](./src/package_copy.rs) keeps the copy of a package that
  an asset route can name, when the real path gives an equal copy of the
  same version.
- [`src/package.rs`](./src/package.rs) defines `Package`, the reader of a
  package's `name`, main fields, and `exports`. Only the `extends` lookup in
  `workspace_extends.rs` reads a manifest without it, because it follows the
  `extends` lookup of the sidecar, where the last value of a repeated field
  counts.
- [`src/compile_lookups.rs`](./src/compile_lookups.rs) defines `CompileLookups`,
  the watch paths and the reported folders that `CssError::Repairable` adds to
  another failure.
  `mokly-render` adds them, and Serve watches them until the next good candidate.
- [`src/import_names.rs`](./src/import_names.rs) defines `ImportNames`, which
  renames selected imports before a stylesheet processor runs and restores the
  authored names after it.
- [`src/resolution.rs`](./src/resolution.rs) defines `Resolution`, the
  settings that CSS shares with the sidecar's module graph, with the
  `sourcePackages` entries in layout order.
- [`src/workspace_sources.rs`](./src/workspace_sources.rs) checks for a matching
  source when a package target names a build file. It tries the
  `sourcePackages` entries of the package, then the detected layouts. It also
  provides `workspace_package_name`.
- [`src/workspace_tsconfig.rs`](./src/workspace_tsconfig.rs) reads the layout
  folders of a package from its `tsconfig.json` chain.
  [`src/workspace_extends.rs`](./src/workspace_extends.rs) lists the files that
  an `extends` value can select, as `extendsCandidates` of the sidecar does, and
  [`src/workspace_files.rs`](./src/workspace_files.rs) finds each file in the
  sources or in the selected installation. The sidecar and this crate share the
  cases of `tests/fixtures/workspace-sources.json`.
- [`src/modules.rs`](./src/modules.rs) provides `scope` and `scoped_name`, the
  CSS Modules renamer.
- [`src/rule_collection.rs`](./src/rule_collection.rs) and
  [`src/rules.rs`](./src/rules.rs) provide `collect` and `diff`, which read a
  complete rule list and pair the changed rules.
- [`src/rule_matching.rs`](./src/rule_matching.rs) provides `match_document`,
  which matches changed selectors against a `MatchTree` from
  [`src/match_tree.rs`](./src/match_tree.rs).
- [`src/attribution.rs`](./src/attribution.rs) provides `attribute`, which
  reduces page observations into an `Attribution` with rule evidence.
- [`src/parsed_cache.rs`](./src/parsed_cache.rs) defines `ParsedCssCache` and
  `MemoryParsedCss`, the byte-bounded parsed sheet cache.
- [`src/reference_cache.rs`](./src/reference_cache.rs) defines
  `ReferenceCache` and `MemoryReferenceCache`, the byte-bounded cache of
  reference scans.
- [`src/error.rs`](./src/error.rs) defines `CssError`, the typed stylesheet
  failure with authored diagnostics. `CssError::text` gives its text as a
  `MessageText` of `mokly-model`, with Mokly's words as fixed parts and each
  value as an input part, and its `Display` prints the joined text.
  `CssError::diagnostic` gives the same text for each failure that has a
  catalogued text, with the crate tag as a part that does not print. One list
  of Mokly's words is an input part: the hint of the supported asset
  extensions, which `stylesheet_extensions` of `mokly-content-types` writes,
  because that crate does not depend on `mokly-model`.

### Related Docs

- [Imported styles](../../docs/protocol/mokly-imported-styles.md).
- [CSS Modules](../../docs/protocol/mokly-imported-styles-modules.md).
- [CSS assets](../../docs/protocol/mokly-imported-styles-assets.md).
- [PostCSS boundary](../../docs/protocol/mokly-imported-styles-postcss.md).
- [Vite adapter stylesheets](../../docs/protocol/mokly-vite-adapter-styles.md).
- [Package selection](../../docs/protocol/mokly-comparison-packages.md).
- [CSS change attribution](../../docs/protocol/mokly-css-attribution.md).
- [CSS attribution rules](../../docs/protocol/mokly-css-attribution-rules.md).
- [CSS token tracing](../../docs/protocol/mokly-css-token-tracing.md).
- [Rust core architecture](../../docs/architecture/rust-core.md).
