# mokly-model

`mokly-model` owns pure data contracts for the Mokly Rust core. Use it when a
crate must encode canonical JSON, validate props, or share types with the
React viewer. Every other core crate that writes or reads a public shape
depends on it. It has no internal crate dependency and performs no file IO.

## Responsibilities

- Own the independent format numbers in `versions`. The
  [format inventory](../../docs/protocol/mokly-format-versions.md) lists them.
- Own shared output shapes, output file admission, and one pure marker writer
  for build and publish.
- Encode canonical JSON with recursive UTF-16 key order, no whitespace between
  tokens, explicit empty values, omitted absent optionals, and a final LF.
- Validate the JSON Schema 2020-12 prop profile and complete JSON props with
  one validator on `jsonschema`.
- Own the review result, change snapshot, in-memory comparison records, and
  removed-preview shape.
- Generate the TypeScript declarations of the `@mokly/model` package.
- Own the host origin rule that Serve's `--host-origin` option, the
  `hostOrigin` of the link's exchange answer, and the origin check of the
  `mkc-config` cloud configuration share.

## What This Crate Does

`PropValidator::compile` checks keyword placement, closed objects, primitive
choices, bounds, required keys, and the draft metaschema. `validate` rejects
unknown props without coercion or defaults. Both operations enforce 64 nesting
levels and 10,000 visited values. Diagnostics keep the entry, variant, and an
exact JSON Pointer. HTML uses `html-front-matter` or `html-attribute`.
JavaScript and stories use `component-schema` or `component-props`.

`output` defines the ownership marker, upload metadata, repository identity,
and finalized static output. `Artifact` holds the destination, typed ownership
entries, and optional upload metadata. The static writer and the upload
client use `Ownership::bytes` to serialize the marker. Both
`mokly-static` and `mokly-publish` use these shapes without a dependency on
each other. The marker parser checks persisted ownership before an existing
output directory can be replaced. The publication client reuses the finalized
inventory and checks upload file-count and file-size limits.
`output::semver::mokly_version` checks one `moklyVersion`: an exact SemVer of at
most 255 UTF-8 bytes, with no bound on a numeric identifier. Upload metadata
and the CLI version of the link both check with it.

`Paths::insert_file` checks the portable path and the 64 MiB regular-file
limit. It also rejects exact, case, and directory-prefix collisions with
admitted paths and the marker path. An `AdmissionError` names the rejected
path. `Paths::insert` checks paths alone when the writer reserves a name or
admits a file whose size it already checked.

Canonical encoding preserves array order. Each shape owner supplies the entry
kind/path order, authored variant order, instance/slot key order, and region
tree order. Authored tags and steps keep their order. Navigation projection
and validation use explicit work stacks. Navigation nodes clone, format for
debugging, and drop without recursive ownership operations. The HTML depth
guarantee does not extend the JSON reader or prop-schema nesting contracts.

`ts-rs` derives declarations from the Rust shapes. Its configuration maps all
large integer types to TypeScript `number`, because JSON readers use numbers. It supports recursive
schemas and Serde field names without a second hand-written type model.
`typescript::generate` returns deterministic source. `cargo xtask generate-types`
writes the schema module to `packages/model/src/generated/model.ts` and the
catalogue types to `packages/model/src/generated/catalogue/`, one declaration
per file. The [`@mokly/model`](../../packages/model/README.md) package ships
them. `catalogue::CatalogueModel` is private in-memory state. `SourceLocation`
coordinates are one-based; a zero line or column means the coordinate is
unavailable. JavaScript diagnostics can use the module and export instead. The public
roots are `CatalogueReadModel`, `DeploymentFileV1`, `EntryDetailV4`, and
`LiveDescriptorV3`.
Their readers gate the version before decoding payload fields.
Entry detail carries `controlOrder` for screens and components. It lists every
editable key once, in declaration order, independently of canonical object keys.
Detail validation checks that list against the index's controls.
Index validation checks private fields, paths, variants, trees, schemas, tagged props, flow
membership, removed metadata, snapshot identities, the base commit of ready
Changes, and generation roots.
Ready component and view eligibility follows the same kind rules as the viewer,
including removed component parents.
Detail validation checks the current or historical fence, field placement
by kind, and canonical tagged props in usage and input-change records.
The optional detail-root `reasons` uses the review result's reason shape and
order. A view's `state` and `ignoredIds` travel with its `resourceEvidence`,
and `before` names the base side of a ready current screen or component.
Ready included entries carry it even when their usage workspace is unavailable.
The generated detail view also carries the optional `sameDocument` marker
defined by the [entry detail contract](../../docs/protocol/mokly-shell-delivery.md#entry-detail).
`ReadError::Contract` carries a typed `ContractViolation`. Version failures
print the supplied integer or explain its absence.

Receivers use `readers::index_lenient` and `readers::detail_lenient` before
accepting an upload. These readers check versions, known field types,
relationships, and union field placement. They ignore additive unknown
fields in public records. Prop schemas still reject unknown keywords.
The readers inspect the original JSON for private evidence and unsafe public
paths before they discard unknown fields. The privacy walk permits authored
props and schema property names. It limits visits to 5,000,000. It limits the
depth of the record structure to 128 levels. Authored prop data takes the
256-level depth bound of the JSON decoder instead, because its tagged form
nests deeper. The existing `index` and `detail` readers stay strict and reject
unknown fields through their re-encode comparison.

`detail_context::read` validates a current detail against its installed index.
It checks identity, deployment, revision, kind, exact views, and reason presence
against ready included membership in the matching index record.
`usage_context::validate` checks recorded props against component schemas,
recomputes the shared props, instance, and slot keys, and checks references,
cycles, input order, locations, and physical ranges. It also checks each slot
name against the declared slots of the receiving component. An instance of a
stories entry, whose index record carries `story`, skips the schema check and
accepts every slot name. Historical callers supply
the component schemas of the base catalogue. A structural detail read alone
cannot validate relationships that need this context.

`UsageSchemas` compiles each used component schema once per publication.
`detail_context::validate_with` shares that cache across its details and views.

`projection` selects current public fields explicitly. It builds the tree,
index, and pending details from a validated model and the graph's input keys.
`projection_usage` derives complete workspace consumers from ready usage. It
omits workspace lists while their inputs are pending or unavailable.
`namespace` owns the fixed deployed directory names and their generated
TypeScript constants, and `FONT_FACES`, the paths of the viewer's two faces,
which the Markdown renderer, the closure, the viewer assets, and the comparison
generation copies all read. `shell::html` supplies the same data-free shell
stub to Serve and the static writer.

`review` and `review_affected` define direct reasons, view states, and complete
usage chains. A comparison keeps the review result in memory and publishes its
facts through the index and the entry details. `review_order` supplies
canonical order for producers. Comparison producers retain current variants
before base-only variants, exact `previousPath` on moved pairs, and UTF-16
order for reason targets. Snapshot producers retain base-authored variant
order. The comparison trusts these records from the same Mokly version.
Component identity impact can come from an included parent or variant. An
actual-instance `implementation` reason does not alter own view states.

`material` owns the catalogue, historical snapshot, props, instance, and slot digest preimages.
`routes` owns Rust artifact routes and portable relative URL operations,
including comparison generation, snapshot-side, and removed-preview paths.

`inference::infer` builds a closed schema from one list of
[complete prop sets](../../docs/protocol/mokly-entry-props.md#one-model). A
top-level key is required when every set contains it.
`data::merge_props` replaces top-level keys only. `wire_props` and `wire_decode`
encode and decode tagged public props, including negative zero. Derived controls
use the same binary64 values as the core. Plain prop decoding rounds integers
outside JavaScript's safe integer range before validation and inference.
Catalogue and invocation boundaries report `props-unsafe-integer` warnings.
Derived controls
follow schema choices, labels, bounds, and zero-based number steps.
Derived selects keep the first of repeated `enum` values. They omit every
`oneOf` constant that matches more than one member, because the validator
rejects that value. Numeric options compare by value, so `1` and `1.0` count
as the same value.
`controls::with_bounds` supplies the narrowed schema for temporary prop checks.
`runtime_diagnostic` carries expected runtime categories across adapters.
`RuntimeDiagnostic::build_cancelled` gives the diagnostic of a cancelled
build, with the words `BUILD_CANCELLED`, which each crate that reports a
cancelled build prints.

`message_text::MessageText` holds the text of a diagnostic or an error as
fixed words of Mokly's source code and input values. Each fixed word is a
`fixed::Fixed`, which only the `fixed!` macro builds, from string literals. A
Mokly crate gives each word that it picks from a closed set, such as a
diagnostic code or the kind word of a warning subject, as a `Fixed` from its
own `fixed!` call, such as `DiagnosticCode::as_fixed`. A computed newtype of
the CLI is only for a value that no Mokly crate writes as a literal, such as
the version that `env!` gives or `CLAUDE_VERSION` of the agent runner.

`host_origin::HostOrigin` holds one valid host origin, under the rules of
[the option](../../docs/protocol/mokly-serve-host.md#the-option) of Serve.
Its `FromStr` parser is its only constructor. Serve's `--host-origin` option
and the link check of the exchange answer both parse with it, so they admit
the same values. The cloud crate `mkc-config` also parses the serialized form
of each of five configured origins with it: the app, API, site, GitHub API and
GitHub web origins. The parser refuses a value with one of three `HostOriginError`
variants:

- `Invalid`: the value is not `{scheme}://{host}[:{port}]` with a host, or it
  is a `file:` origin, or it breaks another rule of the option, or its
  serialized origin does not parse to itself.
- `Wildcard`: the parsed host is `*` or holds `*`.
- `Separator`: the parsed host holds `;` or `,`.

The parser checks `*` before `;` and `,`. A value keeps only its serialized
origin, such as `https://app.example` for `HTTPS://App.Example:443`. For
`http`, `https`, `ws`, `wss`, and `ftp`, that is the ASCII serialization of
the origin that the URL parser gives: the scheme and the host in lower case, a
Unicode host in its `xn--` form, and no default port. For any other scheme,
the URL parser gives an opaque origin. So the parser builds
`{scheme}://{host}[:{port}]` from the parsed scheme, host, and port, with the
host in ASCII lower case, because Chromium and WebKit send such a host in
lower case. The parser then parses the serialized origin a second time with
the same rule. It refuses the value with `Invalid` when that pass fails or
gives another form, so each reader of the same version that parses a
serialized origin gets the same origin back. `as_str` and `Display` give the
serialized origin, and `Serialize` writes it as a plain JSON string.

## Quick Start

The crate stays unpublished. An external receiver uses a Git dependency
pinned to a reviewed, merged commit. Replace `{commit}` with that commit id:

```toml
[dependencies]
mokly-model = { git = "https://github.com/mokly-ai/mokly", rev = "{commit}" }
```

Read a current detail with the receiver API, then check its index context:

```rust
use mokly_model::{detail_context, readers};
use mokly_model::readers::ReadError;

fn receive(index_json: &str, detail_json: &str) -> Result<(), ReadError> {
    let index = readers::index_lenient(index_json)?;
    let detail = readers::detail_lenient(detail_json)?;
    detail_context::validate(&detail, &index)
}
```

Encode canonical JSON:

```rust
use mokly_model::canonical;
use mokly_model::error::Result;
use serde_json::json;

fn encode() -> Result<()> {
    let value = json!({"z": [], "a": {}});
    let bytes = canonical::to_string(&value)?;
    assert_eq!(bytes, "{\"a\":{},\"z\":[]}\n");
    Ok(())
}
```

## Development

```bash
cargo test -p mokly-model
cargo xtask generate-types
```

A snapshot test of canonical JSON shows the bytes through
`canonical_view::pretty`. It returns an indented view only when the bytes are
canonical, so the view still pins every byte. Tests of other crates enable it
with the `test-support` feature in their dev-dependencies.

### Key Code

- [`src/versions.rs`](./src/versions.rs) holds every independent format
  number, such as `CATALOGUE_INDEX` and `ENTRY_DETAIL`.
- [`src/canonical.rs`](./src/canonical.rs) provides `to_string`, the
  canonical JSON encoder, and `detail_preimage`, the zeroed canonical bytes
  shared by detail hashing and Serve publication.
- [`src/canonical_view.rs`](./src/canonical_view.rs) provides `pretty`, the
  readable snapshot view of checked canonical JSON, under `test-support`.
- [`src/validation.rs`](./src/validation.rs) defines `PropValidator`, the one
  validator for the `PropSchema` profile of
  [`src/prop_schema.rs`](./src/prop_schema.rs) and for complete props.
- [`src/catalogue.rs`](./src/catalogue.rs) defines `CatalogueModel`, the
  private in-memory catalogue that the projection reads.
- [`src/deployment.rs`](./src/deployment.rs) defines `DeploymentFileV1`, the
  static deployment identity file.
- [`src/public_index.rs`](./src/public_index.rs) and
  [`src/public_detail.rs`](./src/public_detail.rs) define the public roots
  `CatalogueReadModel`, `EntryDetailV4`, and `LiveDescriptorV3`.
- [`src/public_records.rs`](./src/public_records.rs) defines the index
  entry records, including `CatalogueStory` for Storybook components.
- [`src/storybook.rs`](./src/storybook.rs) defines `StorybookEntry`, the
  normalized entry that the sidecar and catalogue discovery share.
- [`src/projection.rs`](./src/projection.rs) provides `index` and
  `pending_details`, which project a validated model into public records.
- [`src/readers.rs`](./src/readers.rs) provides the strict readers `index`,
  `deployment`, `detail`, and `live`, which gate the format number before
  they decode a payload. `index_lenient` and `detail_lenient` provide the
  receiver's additive-field readers with privacy checks.
- [`src/nullable.rs`](./src/nullable.rs) defines `Nullable`, a required public
  field whose value can be null, such as `comparisonUrl`. Every decoder
  rejects its absence, and TypeScript declares it as `T | null`.
- [`src/public_privacy.rs`](./src/public_privacy.rs) inspects the original
  JSON of a lenient read for private evidence and unsafe public paths, before
  decoding drops the unknown fields.
- [`src/public_decode/`](./src/public_decode/) decodes each tagged union of the
  public records through a raw record, so both reader modes reject the fields
  of another variant.
- [`src/review.rs`](./src/review.rs) and [`src/snapshot.rs`](./src/snapshot.rs)
  define `ReviewResultV8` and `CatalogueChangeSnapshotV4`.
- [`src/output/artifact.rs`](./src/output/artifact.rs) defines `Artifact`, the
  finalized destination and its ownership and upload metadata.
- [`src/output/ownership.rs`](./src/output/ownership.rs) parses and serializes
  the shared ownership marker.
- [`src/output/paths.rs`](./src/output/paths.rs) defines `Paths`, the shared
  portable-path, collision, and file-size check.
- [`src/output/semver.rs`](./src/output/semver.rs) provides `mokly_version`,
  the `moklyVersion` rule of the upload manifest and the link.
- [`src/typescript.rs`](./src/typescript.rs) provides `generate` and
  `catalogue_modules`, which return the declarations that
  `cargo xtask generate-types` writes.
- [`src/shell.rs`](./src/shell.rs) provides `html`, the data-free shell stub
  that Serve and the static writer share.
- [`src/host_origin.rs`](./src/host_origin.rs) defines `HostOrigin`, the
  serialized host origin with its `FromStr` parser, and `HostOriginError`,
  the three refusals of the parser.
- [`src/fixed.rs`](./src/fixed.rs) defines `Fixed`, a string literal of
  Mokly's source code, and the exported `fixed!` macro, the only way to build
  one, so no runtime text becomes fixed. The macro takes one or more string
  literals and joins them at compile time, so a macro of a Mokly crate can
  write a word once and use it in more than one fixed text.
  `split_line_feeds` gives the pieces of a literal between its line feeds,
  each also a `Fixed`.
- [`src/message_text.rs`](./src/message_text.rs) defines `MessageText`, the
  text of a diagnostic or an error as fixed words of Mokly's source code and
  input values, which compares and sorts by its joined text.

### Related Docs

- [Catalogue model and public shapes](../../docs/protocol/mokly-catalogue.md).
- [Serialization](../../docs/protocol/mokly-catalogue-serialization.md).
- [Entry props](../../docs/protocol/mokly-entry-props.md).
- [Component props](../../docs/protocol/mokly-component-props.md).
- [Format inventory](../../docs/protocol/mokly-format-versions.md).
- [Model package](../../docs/protocol/mokly-model-package.md).
- [Static ownership](../../docs/protocol/mokly-export-ownership.md).
- [Serve host origin option](../../docs/protocol/mokly-serve-host.md#the-option).
- [Rust core architecture](../../docs/architecture/rust-core.md).
