# mokly-catalogue

`mokly-catalogue` loads data-only configuration and prepares the catalogue from
an injected source tree. Depend on it to discover entries, validate authoring
inputs, or classify private sources. `mokly-model` owns the shared data shapes.
`mokly-source-interface` owns file access. Rendering belongs to `mokly-html`
and `mokly-graph`. `mokly-render` supplies JavaScript definitions through the
definition provider boundary.

## Responsibilities

- Resolve `mokly.config.json`, its parts, and the input paths of each part.
- Expand each root without `dir` into the roots of the `main.*` of its part's
  Storybook folder through an injected reader.
- Walk roots once per pass and preserve each matched file's root owner.
- Parse HTML front matter, YAML use cases, Markdown metadata, and folder records.
- Derive paths, flatten variants, validate schemas and props, and resolve flows.
- Keep private source membership separate from public resources.
- Report structured errors and sorted build warnings with source locations.

## What This Crate Does

`Loader` implements `ConfigLoader`. It searches upward or loads an explicit
JSON file. The editor schema ships in `@mokly/mokly/config.schema.json`.
Filesystem checks resolve symlinks and keep local inputs inside the resolved
`repoRoot`.
A configuration has the flat shape, which is one part, or it lists its parts
under `parts`. The paths of a part resolve from its base folder, and
`repoRoot`, `parts[].dir`, `compiler.config`, and package roots resolve from
the configuration directory, under the
[configuration parts contract](../../docs/protocol/mokly-configuration-parts.md).
The `dir` of a root, the `dir` of a part, and a Storybook folder share one
check of existence, traversal, and symbolic links.
Some source trees, such as the base Git tree, report symlinks without
resolving them. In such a tree, a directory setting or package root through a
symlink fails its check, and the `config-invalid` message names the symlink.
Parent segments in a configured path are accepted when their normalized
lexical paths and physical targets stay inside the resolved `repoRoot`. PostCSS path,
suffix, and regular-file checks use the catalogued `config-invalid` diagnostics
before a sidecar starts. Under the Vite adapter, only the lexical `postcss`
checks run, and the field resolves no module. Git root validation belongs to the Git boundary.
The [configuration contract](../../docs/protocol/mokly-configuration.md)
owns the accepted fields, the path rules, and the stylesheet matcher warnings.

`ResolvedConfig::repository_path` returns the repository-relative POSIX path
that a config-relative value names, without `.`, `..`, or empty segments. The
repository root is empty. `ResolvedConfig::part_repository_path` gives the
same form for a value relative to the base folder of a part,
`ResolvedConfig::part_folder` gives the base folder of a part itself, and
`ResolvedConfig::package_roots` gives that form for its field. The file policy, the static output boundary, the sidecar settings,
and base dependency selection read package roots in this form, so a working
tree and a Git tree name the same package root. A symbolic link before `..`
does not change that root, and the manifest check reads only it.

Loading gives each configured module one resolved form, which
`ResolvedModules` holds. It removes `.`, `..`, and empty segments first, as
`repository_path` does. The source tree then resolves that path, and the
resolved form is the repository-relative path of the file that it reaches.
The working tree follows symbolic links, so `link/renderer.tsx` gives
`real/renderer.tsx` when `link` points to `real`. A Git tree resolves no
links, so a module path that it accepts keeps its lexical form.
`ResolvedModules::renderers` holds the resolved renderer of each part, in
configuration order, and none for a part without a renderer.
`ResolvedConfig::part_renderer` returns the resolved renderer of one part, and
`ResolvedConfig::file_renderers` gives each entry module and stories file the
renderer of its part. `ResolvedModules::postcss_modules` holds the resolved
PostCSS module of each part in the same way, and
`ResolvedConfig::part_postcss` returns the module of one part. Validation
messages still repeat the authored values, and the authored inputs still hold
both the lexical and the physical path of each module.

`mokly-render` and `mokly-graph` read each configured module from
`ResolvedModules` in the resolved form. Bundle requests and the module that
each PostCSS request names use that form. `JavaScriptGeneration::root_modules`,
or the `root_modules` of each folder graph, gives the name of each renderer in
the module graph, which render input keys and the stylesheet roots and links of
each renderer use.
Configured and declared stylesheets keep the form of `repository_path`. Their
stylesheet roots and links and the declared stylesheet check use it.

`config_validation::parse` checks `moduleResolution.sourcePackages` with the
shipped schema. It then normalizes the folders of each entry and rejects an
entry that names one build folder twice, with `config-invalid` at the
position of that folder. `SourcePackage` holds one entry: `Disabled` for
`false`, or `Folders`, a map from build folder to source folder.
`ResolvedConfig::source_packages` returns the entries of one configuration.
When `mokly-cli` loads the base configuration of a comparison, it keeps the
working entries beside it in `ResolvedModules.working_source_packages`.
`mokly-render` then passes the entries of each render in the
[layout order](../../docs/protocol/mokly-comparison-packages.md#layout-order).
The [source package rules](../../docs/protocol/mokly-configuration-module-resolution.md#source-packages)
own the accepted values.

`WorkingTree` is the working-tree `SourceTree` adapter. It uses the shared
`dunce` path spelling, so output confinement and input rechecks use matching
paths on Windows too. Its file-object metadata lets static builds detect
equal-byte replacements and symlink retargets after consumer reads.
Configuration aliases retain both private source names when a repository's
parent path is a symbolic link. Discovery compares output and root identities,
so an aliased output directory stays outside the entry inventory.

`Discoverer` implements `Discovery` over `dyn SourceTree`. It skips denied
subdirectories and symlinks. Excluded files remain protected source inputs.
The inventory stores lexical paths, physical aliases, file kinds, and root
ownership. Later stages reuse it instead of walking again.
After the walks, `Discoverer` checks the repository path of each matched
file, also an excluded file, with `mokly_model::paths::is_repository_path`.
Each file that breaks that path rule fails the build with the
`invalid-source-path` issue of the
[path diagnostics](../../docs/protocol/mokly-paths.md#diagnostics).
Preparation applies the same check to the defining module of each JavaScript
definition, including a module that no root matches.

After the walk of each root, `Discoverer` also checks each path that the tree
lists through `SourceTree::non_native_paths`. It applies the rules of the walk
to the path in its Git spelling: the `_folder.json` and Storybook kind rules,
the denied directories, the output directory, the globs, and the owner rule.
The globs match the bytes of the Git name, so a `\` stays a character of a
name on every platform. A matched listed path counts for the empty-root check
as a file that no folder record excludes. The path check covers it with the
walked files, in one UTF-16 order. Discovery reads no folder record in a
directory whose name the host cannot hold, and it adds no pruned directory
below such a directory to the `not searched` list.

A root without `dir` needs the `main.*` of its part's Storybook folder before
discovery. `storybook_roots::expand` replaces each such root with one root for
each `stories` entry, in order. It reads the entries through the injected
`StorybookReader`, which `mokly-render` implements with a sidecar call. The
roots of a part with `storybook.url` also use it for story IDs. Each folder
shares one read in the pass, also when several parts name it. The shared glob compiler handles Storybook's `(a|b)`,
`@(a|b)`, and `?(a|b)` alternatives. It checks path safety without expanding
combinations of alternatives. Each expanded root keeps the index of its
configured root. The overlap error and
`SourcePolicy` name that configured root, and the empty-root check covers all
the roots of one configured root together. An expanded root selects only
stories files. When two entries of one configured root reach the same file or
folder record, the first entry owns it. After all walks of one configured
root, `Discoverer` applies the exclusions of every folder record to every
selected file. A record takes its path from the deepest entry whose directory
holds the record and that owns a story kept below the record's directory.
If no such entry exists, it uses the deepest entry directory that holds the
record. Folder records compare directories by resolved location, as the
overlap check does.

Expansion adds the local files read during root discovery to the authored inputs,
under the reported path
and under the in-repository path that the source tree projects it to, and
`ResolvedConfig::storybook_inputs` gives every observed version and absence
from all loaded folders. Each main record also keeps the dependency directories
that its load used. `ResolvedConfig::storybook_discovery_dependency_directories`
gives the directories of the folders that select sources. `Discoverer` rejects
a root that still needs its `main.*`. See the
[Storybook main file rules](../../docs/protocol/mokly-storybook-main.md).

`Builder` implements `CatalogueBuilder`. It produces `PreparedCatalogue`: a
validated in-memory model, private HTML and Markdown bodies, variant slot
fragments, the element registry, compiled templates and prop validators,
warnings, and the source inventory. The graph fills its private dependency-directory set from
completed bundles. Each prepared generation owns that set. Cache validation
adds no entries.

Preparation checks each parent schema once, when it accepts the definition.
`prop_validators` maps the path of each admitted parent and of each of its
variants to one shared compiled `PropValidator` behind an `Arc`. HTML
composition, transient prop renders, and Serve's live prop requests reuse that
validator. No later step compiles or checks the schema again.

The builder calls `dyn DefinitionProvider` with the resolved configuration for
discovered JavaScript files or a renderer that a part names. Renderer imports join
the private source inventory even without a JavaScript entry. Private
JavaScript recipes retain handles separately from source attribution, saved
React slots, module edges, class-map identity, and the resolved handle table.
Resolution metadata and consumed-module directories remain private watch
inputs, including missing manifest and tsconfig candidates. In Serve, they hold
physical paths, `resolution_roots` names the dependency folder of each, and
`resolution_targets` gives the real path that each file and directory had. An opaque provider lease keeps the bundle alive while a prepared model
or graph uses it. JavaScript diagnostics retain module and export
attribution without invented coordinates.

Declared controls pass the Rust validator. Story control hints do not change
schemas. The [component controls contract](../../docs/protocol/mokly-component-controls.md)
owns control bounds, steps, and the `props-control-bounds` warning. The
[entry props contract](../../docs/protocol/mokly-entry-props.md) owns
binary64 rounding and the `props-unsafe-integer` warning for props, schemas,
and controls. For a component invocation, `mokly-html` reports this warning
during composition, and its message names the component path and the instance
id. Shared schema preparation also normalizes numbers received
through JSON, so JavaScript's decimal spelling keeps its binary64 identity in
the core. Preparation captures explicit control order, schema property order,
or first-seen inferred prop order before it creates canonical lookup maps.
Variants retain that order. Inference exclusions become warnings only after
final path derivation. Runtime failures retain typed terminal categories
across provider boundaries.

A failed semantic definition stays in the preparation pass for path checks
and as a relationship target. Its own body, link, and flow-target checks run
once it is valid. Variant shape checks still run. Props and slots are checked
against a parent only when that parent is valid. Consumer slot checks also
wait for valid component declarations. Shared HTML bodies are checked once,
and their warnings name the parent.

Discovery compiles each HTML body and saved variant slot with `mokly-template`.
It supplies the component registry for value paths and the shared HTML scanner.
`PreparedCatalogue::template_engine` gives the shared engine. The body key is
its repository-relative source path. `SavedSlot::template_name` gives the key
for a saved slot in that file. Variants use the compiled body of their parent.
`PreparedCatalogue::render_template` and `render_saved_slot` render the
compiled bodies with the supplied props. They resolve the rendered text modes
before composition or graph planning parses the output. `saved_slot_location`
maps a decoded slot offset to the location in the original YAML.

Discovery records the registered component calls with literal names in each
entry body and saved slot. It includes calls in branches that use different
HTML text modes. The graph uses these records to plan component dependencies.

Discovery checks forbidden and unknown elements, reserved names, slots, and
viewport values in a markup view with authored byte positions. The view omits
template comments and other bytes that the template lexer discards. Slot checks
use known parents and slot names. Composition checks unresolved slot names
and placeholders in the rendered tree. Discovery reports `html-element` for
a custom element name that a print or statement continues in either a body
or a saved slot. This check applies outside `mokly-`. A saved slot can use
literal custom elements outside the registry. The template
analysis gives free names, prop paths, `mokly-if` types, and unused props.
Literal link checks use the same markup view and report authored attribute
locations.
Prop path checks read declarations in `anyOf` members. Discovery checks a
conditionally assigned name against the prop that it can still read.
Composition checks the rendered page structure, duplicate attributes, and
forbidden elements that template code builds. It reports `html-element` when
template output writes a hyphenated element name outside `mokly-`.
Unknown ignore-wrapper attributes
warn once per shared body and attribute, and their values are ignored. They do not validate
logical links or select component slots. Every consumer of authored-HTML
tokens must call `html_tokens::parse`, which removes these attributes before
validation or link checks. The authored tree parse removes them too. The token
boundary retains the attribute names for warnings and preserves
reserved-navigation evidence and duplicate-attribute errors. Token checks read
each body in the text modes that the HTML tree builder chooses, with scripting
disabled, so the checks and the tree agree on which text is markup.
Typed HTML inputs name each parse purpose. Templates and saved slots create
`AuthoredHtml`, so a caller that holds one of them gets the authored parse.
All other HTML is `DeliveredHtml`. The HTML token boundary returns Mokly-owned
token and span types. Catalogue template scans use this driver for start tags
and text modes. Lowering scans isolated start tags again to retain each
authored attribute, including duplicates. `html_driver::drive` runs html5gum under
the html5ever tree builder for any `DriverSink`: the token checks pass a sink
that records tokens, and `mokly-html` passes its tree arena.
`html_driver::drive_with_observer` runs the same pass and gives each original
token to a `TokenObserver` before the tree builder reads it. One pass can then
build a tree and keep the source evidence that the tree loses, such as
duplicate-attribute errors. The observer gets tokens without the
authored-input filter of `html_tokens::parse`, so a consumer of authored-HTML
tokens still calls that function.
Each text token and each attribute value is a `Spanned` with a `SourceMap`.
The map gives the source byte of each decoded byte, and its `span` is the
source interval that the tokenizer consumed for the value. The map anchors at
html5gum's own chunk ends, so Mokly has no second character-reference decoder.
In a chunk that does not align with its source bytes, such as a character
reference, each decoded byte maps to the first source byte of the chunk. The
token's own `span` stays html5gum's compatibility span, and token checks
use it. Template analysis maps expressions to the opening tag in the authored
body. Diagnostics in a saved slot use the line and column inside the authored
YAML string.
Composition owns literal attribute coercion, rendered document safety, assets,
and anchors. `SourcePolicy` classifies root matches, reserved basenames, and
inventoried inputs in that precedence order, including physical aliases.
Static input membership uses each root's matcher and the directory-name policy.

YAML front matter follows the
[front matter limits](../../docs/protocol/mokly-front-matter-yaml.md).
`yaml_limits::MAX_DEPTH` and `yaml_limits::MAX_ALIAS_NODES` hold the bounds.
The YAML parser reads flow nesting ahead, so flow nesting deeper than 255
levels fails with the parser's own `html-front-matter` message.

Private JavaScript generation metadata carries the sidecar module digest map.
Static builds compare it with captured sources before document callbacks. It
never enters the public catalogue model. Warnings follow the order and
duplicate rules of the [build warnings contract](../../docs/protocol/mokly-build-warnings.md).

## Quick Start

Inject a source tree, the JavaScript definition provider, and the Storybook
reader:

```rust
use std::path::Path;
use std::sync::Arc;
use mokly_catalogue::config::{ConfigLoader, Loader};
use mokly_catalogue::definition_provider::DefinitionProvider;
use mokly_catalogue::discovery::Discoverer;
use mokly_catalogue::preparation::{Builder, CatalogueBuilder, PreparedCatalogue};
use mokly_catalogue::storybook_roots::{self, StorybookReader};
use mokly_source_interface::tree::SourceTree;

fn prepare(
    tree: Arc<dyn SourceTree>,
    definitions: Arc<dyn DefinitionProvider>,
    storybook: &dyn StorybookReader,
    cwd: &Path,
) -> mokly_catalogue::error::Result<PreparedCatalogue> {
    let loader: &dyn ConfigLoader = &Loader { tree: tree.clone() };
    let mut config = loader.load(cwd, None)?;
    storybook_roots::expand(&mut config, tree.as_ref(), storybook)?;
    let builder: &dyn CatalogueBuilder = &Builder {
        discovery: Arc::new(Discoverer { tree: tree.clone() }),
        tree,
        definitions,
    };
    builder.prepare(&config, None)
}
```

## Development

```bash
cargo test -p mokly-catalogue
cargo clippy -p mokly-catalogue --all-targets -- -D warnings
```

Unit tests use unimock at source and description boundaries. Behavior fixtures
use an in-memory source-tree adapter. Integration tests use isolated working
trees for aliases and races. They assert paths, exact diagnostics, source
locations, source protection, aliases, and filesystem races. Consumers enable
the `mock` feature for the public unimock boundaries.
`tests/nesting_depth_tests.rs` re-runs its own test binary to find the deepest
YAML that each path survives on a 2 MiB worker stack. Run it with
`--nocapture` to print the limits, and with `--release` for release builds.

The property test of the source maps over the vendored HTML corpus lives in
[`mokly-html`](../mokly-html/README.md#development) and runs with
`cargo test -p mokly-html --test source_map_corpus_tests`.

### Key Code

- [`src/front_matter.rs`](./src/front_matter.rs) finds front matter delimiters.
  Its `front_matter_name` function reads a top-level YAML name with the
  catalogue's bounded reader.
- [`src/config.rs`](./src/config.rs) defines `ConfigLoader` and `Loader`,
  which find and load the configuration into a `ResolvedConfig`.
  [`src/config_roots.rs`](./src/config_roots.rs) resolves the roots of every
  part from the base folder of their part, and the Storybook folder of each
  part.
- [`src/config_types.rs`](./src/config_types.rs) defines the authored `Config`
  shape, the `ResolvedConfig` that later stages read, and `ResolvedModules`,
  which holds resolved module paths and, beside a base configuration, the
  working `sourcePackages` entries. The
  [configuration contract](../../docs/protocol/mokly-configuration.md#shape)
  gives the accepted forms.
- [`src/config_parts.rs`](./src/config_parts.rs) defines `PartConfig`, one
  part of the parts shape. `ResolvedConfig::parts` gives the parts in
  configuration order, with the flat shape as one part, and
  `ResolvedConfig::part_count` gives their number.
  `ResolvedConfig::part_index_for_root` gives the part of a resolved root, and
  `ResolvedConfig::part_stylesheets` gives the stylesheet rules of one part,
  which apply only to the documents of that part's entries.
- [`src/config_owner.rs`](./src/config_owner.rs) gives
  `ResolvedConfig::owner_part`, the owner part of a configured or declared
  stylesheet, a renderer module, or a preview file from the parts that link
  it, under the
  [owner part rule](../../docs/protocol/mokly-configuration-imported-styles.md#stylesheet-inputs),
  and `ResolvedConfig::setup_folder`, the setup folder of a part.
- [`src/config_postcss.rs`](./src/config_postcss.rs) checks the PostCSS module
  of each part. `ResolvedConfig::owner_postcss` gives the module of the owner
  part of a linked file, and `ResolvedConfig::postcss_setting` names the
  `postcss` setting of a module in its load messages.
- [`src/config_compiler.rs`](./src/config_compiler.rs) defines
  `CompilerConfig`, the `compiler` field, and `ResolvedConfig::compiler`, the
  compiler of a side. Each reader matches on the `CompilerName` that it gives.
- [`src/config_typescript.rs`](./src/config_typescript.rs) generates the public
  `MoklyConfig` type and its parts for `cargo xtask generate-types`.
- [`src/config_validation.rs`](./src/config_validation.rs) provides `parse`,
  which validates the configuration text against the shipped schema and the
  semantic rules, and normalizes the folders of each `sourcePackages` entry.
- [`src/config_inputs.rs`](./src/config_inputs.rs) confines local inputs at
  load and resolves each configured module.
- [`src/config_paths.rs`](./src/config_paths.rs) gives
  `ResolvedConfig::repository_path`, the lexical resolver of config-relative
  paths, and `package_roots` in that form. Its `part_renderer`,
  `file_renderers`, and `part_postcss` accessors return the resolved module paths.
  The shared
  `confined_to_repository` predicate checks configured input paths against the
  resolved repository root, and `DirectorySetting` is the one check of the
  directory settings.
- [`src/config_links.rs`](./src/config_links.rs) provides `link_error`, which
  names the symlink that keeps a failed directory setting or package root from
  resolving.
- [`src/storybook_roots.rs`](./src/storybook_roots.rs) defines
  `StorybookReader`, the boundary that reads the `stories` entries of one
  `main.*`. Its `StorybookStories` result holds the normalized entries,
  input evidence, and dependency directories. `expand` replaces each root
  without `dir` with the roots of those entries and registers each input that the read
  reports, and also the projected in-repository path of each present input.
  `ResolvedConfig::storybook_entries` gives description the normalized entries
  by Storybook folder.
- [`src/storybook_links.rs`](./src/storybook_links.rs) validates the
  published Storybook URL and prepares each story page's catalogue metadata.
  `ResolvedConfig::storybook_folder` gives the Storybook folder of a part: the
  folder that its `storybook` field names, or `.storybook` in its base folder.
  `ResolvedConfig::storybook_url` gives the address of the part's published
  Storybook, and `ResolvedConfig::storybook_folders` gives each stories file the
  folder of its part. `ResolvedConfig::render_key_settings` projects the
  effective folder of each part, without `url`, for render and comparison keys.
- [`src/globs.rs`](./src/globs.rs) compiles shared discovery and watch patterns,
  including Storybook alternatives.
- [`src/discovery.rs`](./src/discovery.rs) defines `Discovery` and
  `Discoverer`, which walk the roots once and return the source `Inventory`.
  [`src/discovery_walk.rs`](./src/discovery_walk.rs) walks one root.
  [`src/discovery_non_native.rs`](./src/discovery_non_native.rs) applies the
  rules of the walk to the paths that `SourceTree::non_native_paths` lists,
  and checks the repository paths of both lists. It repeats the
  root rules of the walk, so a change to one of those rules changes both files.
  [`src/discovery_folders.rs`](./src/discovery_folders.rs) applies exclusions
  and places folder records after all walks of a configured root.
- [`src/preparation.rs`](./src/preparation.rs) defines `CatalogueBuilder` and
  `Builder`, which prepare one validated `PreparedCatalogue` per pass, with
  its shared template engine and `prop_validators`. `Builder::with_preview_mock_scan` takes a scan
  that tells whether a preview file's text calls `sb.mock()`, such as
  `preview_calls_mock` of `mokly-static`. When the Vite adapter is off, the
  builder that it returns scans the selected preview file of the Storybook
  folder of each part with stories. Each preview file that calls `sb.mock()`
  gives one `storybook-mock-without-vite` warning.
- [`src/validate_templates/mod.rs`](./src/validate_templates/mod.rs) compiles
  the HTML bodies and saved slots and retains their registered literal calls.
  [`src/templates.rs`](./src/templates.rs) checks
  their markup and [`src/template_props.rs`](./src/template_props.rs) checks
  the prop reads in their template analysis.
- [`src/props.rs`](./src/props.rs) checks prop declarations and exposes
  `RegisteredElement::is_control_attribute` for composition.
- [`src/template_render.rs`](./src/template_render.rs) renders compiled bodies
  and saved slots. `Template::parse_key` and `PreparedCatalogue::saved_slot_parse_key`
  identify the rendered markup and the authored source that locates it.
- [`src/prepare_definitions.rs`](./src/prepare_definitions.rs) checks defining
  module paths and attaches described JavaScript definitions to preparation.
- [`src/prepare_entry.rs`](./src/prepare_entry.rs) prepares parent and
  variant props. Inference and validation use the same
  [complete props](../../docs/protocol/mokly-entry-props.md#one-model) of the
  parent and of each variant, resolved once.
- [`src/prepare_parent.rs`](./src/prepare_parent.rs) prepares the shared
  schema. It infers the schema from those complete props, or it compiles the
  declared schema and validates those props against it.
- [`src/definition_provider.rs`](./src/definition_provider.rs) defines
  `DefinitionProvider`, the boundary that describes JavaScript definitions.
- [`src/working_tree.rs`](./src/working_tree.rs) defines `WorkingTree`, the
  working-tree `SourceTree` adapter. It also reads native file states as
  `FileStates`.
- [`src/protection.rs`](./src/protection.rs) defines `SourcePolicy`, which
  classifies private sources and their physical aliases.
- [`src/html_input.rs`](./src/html_input.rs) defines `AuthoredHtml` and
  `DeliveredHtml`, the typed parse inputs. `Template::html`,
  `Template::located_html`, and `SavedSlot::html` create authored inputs.
- [`src/html_tokens.rs`](./src/html_tokens.rs) provides `parse`, the one token
  boundary for authored and delivered HTML.
- [`src/html_driver.rs`](./src/html_driver.rs) provides `drive` and
  `DriverSink`, which run html5gum under the html5ever tree builder for the
  checks and for the tree. `drive_with_observer` and `TokenObserver` add a
  reader of the original tokens to the same pass.
- [`src/html_driver_emitter.rs`](./src/html_driver_emitter.rs) defines
  `DriverEmitter`, which forwards the html5gum emitter calls to the driver and
  records the source position of each emitted chunk.
- [`src/html_source_map.rs`](./src/html_source_map.rs) defines `SourceMap`,
  which maps each decoded byte of a text token or an attribute value to its
  source byte and holds the value's consumed source interval.
- [`src/numeric_warnings.rs`](./src/numeric_warnings.rs) provides
  `for_invocation`, which reports each unsafe integer in the props of one
  component invocation, with the component path and the instance id.
- [`src/detail_warnings.rs`](./src/detail_warnings.rs) provides
  `detail_size`, the one builder of the `detail-size` warning, which
  `mokly-static` and `mokly-server` call with the parent's `DetailEntry` of an
  oversized family file.
- [`src/diagnostic.rs`](./src/diagnostic.rs) and
  [`src/error.rs`](./src/error.rs) define the `Code`, `Issue`, and `Warning`
  records and `CatalogueError`. Each quoted value of a catalogue message is
  an escaped input part, with its quotes as fixed text, so its escape, such
  as the `QuotesAndControls` form of the build warnings contract, applies
  after the secret match. `diagnostic::invalid_source_path` builds every
  `invalid-source-path` issue for discovery and preparation.
  `STORY_RENDER_FAILED` identifies a saved story error document.
  The message of an `Issue` or a `Warning` is a `MessageText` of
  `mokly-model`: Mokly's words are fixed parts, and each value is an input
  part. `CatalogueError::text` gives the text of an error in the same form,
  and its `Display` prints the joined text. One Mokly word is an input part:
  the code of a source-tree failure, such as `ENOENT`, which
  `SourceError::code` of `mokly-source-interface` returns, because that
  crate does not depend on `mokly-model`.

### Related Docs

- [Root discovery](../../docs/protocol/mokly-root-discovery.md).
- [Configuration](../../docs/protocol/mokly-configuration.md).
- [HTML screens](../../docs/protocol/mokly-html-screens.md).
- [HTML body templates](../../docs/protocol/mokly-html-templates.md).
- [Front matter YAML](../../docs/protocol/mokly-front-matter-yaml.md).
- [Entry props](../../docs/protocol/mokly-entry-props.md).
- [Component controls](../../docs/protocol/mokly-component-controls.md).
- [Build warnings](../../docs/protocol/mokly-build-warnings.md).
- [Catalogue model and public shapes](../../docs/protocol/mokly-catalogue.md).
- [Rust core architecture](../../docs/architecture/rust-core.md).
