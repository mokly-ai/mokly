# mokly-model

`mokly-model` owns pure data contracts for the Mokly Rust core. Use it when a
crate must encode canonical JSON, validate props, or share types with the
React viewer. Every other core crate that writes or reads a public shape
depends on it. It has no internal crate dependency and performs no file IO.

## Responsibilities

- Own the Rust format numbers in `versions`. The
  [format inventory](../../docs/protocol/mokly-format-versions.md) lists them.
  `@mokly/frame` owns the frame probe wire version.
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
kind/path order, authored variant order, instance/slot key order, region
tree order, the first-seen order of a detail file's record table, and the
saved-order-then-key order of a view's instance positions. Authored
tags and steps keep their order. Navigation projection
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
roots are `CatalogueReadModel`, `DeploymentFileV1`, `EntryDetailV6`, and
`LiveDescriptorV3`.
Their readers gate the version before decoding payload fields.
`EntryDetailV6` is one detail file: the family file of a current parent entry
and its variants, or the historical file of one removed entry. The file's head
holds the shared fields once, and `records` holds the distinct usage records
without `key`, `propsKey`, `order`, or `source`. A current component variant
holds its own `controls` in its entry only when they differ from the head's:
`pending_details` gives such a variant its controls only then, and the encoder
drops a copy equal to the head's. Views and records name records
by table position. Records that differ only in `order` or `source` share one
table record.
`readers::detail`, `readers::detail_lenient`, and `detail_context::read`
return one `DetailFileRead`, which keeps the head, the record table, and the
entries once. The read computes each key and props digest once, from its
preimage. `ViewRead::usage` builds the records of a view on request, as
references into the table, and each `ViewInstance` carries the `order` of its
view. So the memory and the work of a read stay in proportion to the file.
No reader returns `EntryDetail`, the in-memory detail of one entry that the
producers build and the encoder writes.
The head of a screen or component file carries `controlOrder`. It lists every
editable key once, in declaration order, independently of canonical object keys.
Detail validation checks that list against the head's controls and against the
own controls of each component variant, and fails with
`ContractViolation::ControlOrder` when the keys differ.
`member_controls::MemberControls` gives each family member the head's prop
schema and control order, and its own controls when its entry holds them, else
the head's. The readers, `detail_context::validate`, and Serve's live edit use
it.
Index validation checks private fields, paths, variants, trees, flow
membership, removed metadata, snapshot identities, the base commit of ready
Changes, and generation roots.
Ready component and view eligibility follows the [flag rule](../../docs/protocol/mokly-changes-controls.md#screen-controls), for current and removed records:
a component's Mobile view is ineligible, and a component record is eligible exactly when one of its views is, and only with the kind Changed or Removed.
Detail validation checks the current or historical fence, the placement of
each field in the file's head or in an entry by kind, and canonical tagged
props in usage and input-change records. Only a variant entry of a component
family file can hold `controls`. On any other entry, the strict reader rejects
the key as an unknown field, and the lenient reader drops it. A structural
read compiles the head schema of a screen or component file. It decodes the tagged props of each
screen and component entry. It checks the props of each screen and of a
component parent against the head schema. A
[position that names no record](../../docs/protocol/mokly-component-usage-records.md#encoded-records),
in a record or in a view, fails: with `ReadError::Invalid` when it is not a
JSON number whose nearest binary64 value is a whole number from 0 to 9,007,199,254,740,991, and with
`ContractViolation::UsageReference` when it is such a number outside its
table, on a 64-bit host. On a 32-bit host, such a number above 4,294,967,295 also fails with `ReadError::Invalid`. A cycle of
key inputs fails with `ContractViolation::UsageCycle`. The key walk keeps its
own stack, so a deep owner chain does not overflow the call stack.
The optional `reasons` of each entry, under the
[entry details](../../docs/protocol/mokly-entry-details.md#entries-and-views),
uses the review result's reason shape and
order. A view's `state` and `ignoredIds` travel with its `resourceEvidence`,
and `before` names the base side of a ready current screen or component.
Ready included entries carry it even when their usage workspace is unavailable.
The generated detail view also carries the optional `sameDocument` marker
defined by the [entry detail contract](../../docs/protocol/mokly-entry-details.md).
`ReadError::Contract` carries a typed `ContractViolation`. Version failures
print the supplied integer or explain its absence.

Receivers use `readers::index_lenient` and `readers::detail_lenient` before
accepting an upload. These readers check versions, known field types,
relationships, and union field placement. They ignore additive unknown
fields in public records. Prop schemas still reject unknown keywords.
The readers inspect the original JSON for private evidence and unsafe public
paths before they discard unknown fields. The privacy walk permits authored
props and schema property names. It limits visits to 5,000,000 and record
structure to 128 levels. Authored prop data takes the 256-level depth bound
of the JSON decoder, because its tagged form nests deeper. The `index` and
`detail` readers reject unknown fields through their re-encode comparison.
Both detail readers check usage row instance keys and require positive counts.

`detail_context::read` reads a current family file and validates it against
its installed index. `family_validation::FamilyValidation` validates the read
family files of one publication. Each check rejects a file that does not hold
the members of its family in index order. It rejects a file whose identity or
revision differs from the index, or that has a snapshot id. It rejects a file
whose content id differs from the index record of its family. It rejects an
entry whose kind, exact views, view evidence, or reason presence differs from
its index record. An entry has reasons exactly when its index record shows
ready included membership. It rejects an entry whose usage list placement,
`before` address, or schema owner differs from its index record, or whose
document keys do not follow the color schemes of that record. It rejects a
component variant whose props break the schema of its parent. It rejects a
table record with an unknown component, a bad local id, or props that break
the component schema. It rejects a view with a wrong input order, a key
without exactly one record, a wrong slot order, a bad reference, a cycle, an
undeclared slot name, or a bad range. The check reads each table record once,
so its work stays in proportion to the file.
`usage_context::validate` and `detail_context::validate` check in-memory usage
and details. They check recorded props against component schemas,
recompute the shared props, instance, and slot keys, and check references,
cycles, input order, locations, and physical ranges. They share each rule with
the file checks. `detail_context::validate` also checks that the own controls
of an in-memory current component variant name exactly the keys of its
parent's control order. Each check compares a slot
name with the declared slots of the receiving component. An instance of a
stories entry, whose index record carries `story`, skips the schema check and
accepts every slot name. Historical callers supply
the component schemas of the base catalogue. A structural detail read alone
cannot validate relationships that need this context.

`UsageSchemas` compiles each used component schema once per publication.
`detail_context::validate_with` shares that cache across its details and views.
`FamilyValidation::new` takes each component schema from the head of a read
component family file. It builds its family layout and its `UsageSchemas` once
for every family file of the publication.

`projection` selects current public fields explicitly. It builds the tree,
index, and pending details from a validated model and the graph's input keys.
`projection_usage::workspaces` derives Used by rows from ready usage. It
omits workspace lists while their inputs are pending or unavailable. The
`UsageAccumulator` groups current uses and affected evidence as the producers
visit them. See the
[usage row contract](../../docs/protocol/mokly-live-evidence.md#usage-rows).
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
including comparison generations, snapshot sides, and removed previews. Use
`relative_url` for a link, and `relative_path` for a path that a message shows.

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
the version that `env!` gives or `CLAUDE_VERSION` of the agent runner. A
value that prints escaped, such as a path in the body of a JSON string, is an
escaped input part: an `escaped_input::EscapedInput` holds the raw value and
its `Escape` form. A reader that hides secrets matches the raw value, and
`MessageText::joined` prints the escaped form. Each form reproduces the bytes
of an earlier escape, such as the body of a JSON string, a Rust `Debug`
string, or an attribute value on one line. Two forms have no earlier escape:
`Escape::DollarQuoted` and `Escape::Unit` print the parts of a native path in
the CLI's quoted form. `MessageText::debug_path` adds a
native path in the `Debug` form: each run that is valid Unicode as an escaped
value, and each other unit as input in the text of the standard library. A
part that does not print, `MessagePart::LeftOut`, holds text that a reader
matches but that `joined` leaves out, such as white space that an attribute
value joins, or the implementation tag that the CLI cuts.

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

Read each current family file of a publication once with the receiver API,
and check it against the index with one `FamilyValidation`. Read the
component families first, because they supply the schemas of the recorded
usage props. `load` returns the text of the family file at a parent path:

```rust
use std::collections::BTreeSet;

use mokly_model::family_validation::FamilyValidation;
use mokly_model::projection;
use mokly_model::readers::{self, ReadError};

fn receive(
    index_json: &str,
    load: &mut dyn FnMut(&str) -> Result<String, ReadError>,
) -> Result<(), ReadError> {
    let index = readers::index_lenient(index_json)?;
    let component_paths: BTreeSet<_> = index
        .components
        .iter()
        .filter(|entry| entry.variant_of().is_none())
        .map(|entry| entry.fields().entry.path.as_str())
        .collect();
    let component_families = component_paths
        .iter()
        .map(|path| readers::detail_lenient(&load(path)?))
        .collect::<Result<Vec<_>, _>>()?;

    let mut validation = FamilyValidation::new(&index, &component_families);
    for family in &component_families {
        validation.validate_family(family)?;
    }
    for path in projection::families(&index).into_keys() {
        if !component_paths.contains(path) {
            let family = readers::detail_lenient(&load(path)?)?;
            validation.validate_family(&family)?;
        }
    }
    Ok(())
}
```

Read the instance records of each view. The records borrow the table of the
file, and each one carries the `order` that its view gives it:

```rust
use mokly_model::detail_usage_read::UsageRead;
use mokly_model::readers::{self, ReadError};

fn instance_orders(text: &str) -> Result<Vec<(String, u64)>, ReadError> {
    let family = readers::detail_lenient(text)?;
    let mut orders = Vec::new();
    for entry in family.entries() {
        for view in entry.views() {
            if let UsageRead::Ready { instances, .. } = view.usage() {
                for instance in &instances {
                    orders.push((instance.record.key.clone(), instance.order));
                }
            }
        }
    }
    Ok(orders)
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
with the `test-support` feature in their dev-dependencies. The same feature
exposes `fixture_entry_details::current`, the current members of the published
detail fixture as `EntryDetail` values, to tests.

### Key Code

- [`src/versions.rs`](./src/versions.rs) holds every independent format
  number, such as `CATALOGUE_INDEX` and `ENTRY_DETAIL`.
- [`src/canonical.rs`](./src/canonical.rs) provides `to_string`, the
  canonical JSON encoder, and `detail_preimage`, the zeroed canonical bytes
  that the detail encoder hashes.
- [`src/detail_encoding.rs`](./src/detail_encoding.rs) provides `family` and
  `historical`, the one encoder of the detail files that `mokly-static` and
  `mokly-server` share. It returns each file's bytes and content id. Above
  32 MiB, `family` passes the parent's entry to its caller, which builds the
  warning, and above 64 MiB it refuses a build family.
  It returns `EncodeError::Placement` when a record names a key that no record
  of the family holds.
  [`src/detail_encode_text.rs`](./src/detail_encode_text.rs) gives
  `EncodeError::text`, the text of an encoding failure as a `MessageText`: the
  crate tag, Mokly's words, and the broken placement rule are fixed parts, and
  each path is an input part. Its `Display` prints the joined text.
- [`src/canonical_view.rs`](./src/canonical_view.rs) provides `pretty`, the
  readable snapshot view of checked canonical JSON, under `test-support`.
- [`src/validation.rs`](./src/validation.rs) defines `PropValidator`, the one
  validator for the `PropSchema` profile of
  [`src/prop_schema.rs`](./src/prop_schema.rs) and for complete props.
- [`src/catalogue.rs`](./src/catalogue.rs) defines `CatalogueModel`, the
  private in-memory catalogue that the projection reads.
- [`src/build_state.rs`](./src/build_state.rs) defines `BuildStateV1`, the
  build state that Serve answers at `mokly-viewer/build.json`, with its
  rebuild, view, and diagnostic records.
- [`src/deployment.rs`](./src/deployment.rs) defines `DeploymentFileV1`, the
  static deployment identity file.
- [`src/paths.rs`](./src/paths.rs) provides `is_repository_path`, which checks
  the repository-relative source paths of entries, definitions, and
  invocations.
- [`src/public_index.rs`](./src/public_index.rs),
  [`src/public_detail_file.rs`](./src/public_detail_file.rs), and
  [`src/public_detail.rs`](./src/public_detail.rs) define the public roots
  `CatalogueReadModel`, `EntryDetailV6`, and `LiveDescriptorV3`.
  `public_detail.rs` also defines `EntryDetail`, the in-memory detail of one
  entry that the producers build and the encoder writes.
- [`src/public_records.rs`](./src/public_records.rs) defines shared index
  records, including `CatalogueStory` for Storybook components.
- [`src/public_visual.rs`](./src/public_visual.rs) defines the separate current
  screen and component parent and variant records. Each of them carries an
  always-absent marker of the other role's field, so that the generated parent
  and variant types exclude each other. `CatalogueComponentFields` carries the
  story for both component record types.
- [`src/storybook.rs`](./src/storybook.rs) defines `StorybookEntry`, the
  normalized entry that the sidecar and catalogue discovery share.
- [`src/projection.rs`](./src/projection.rs) provides `index` and
  `pending_details`, which project a validated model into public records, and
  `families`, the parent and variant paths of each current family.
- [`src/readers.rs`](./src/readers.rs) provides the strict readers `index`,
  `deployment`, `detail`, and `live`, which gate the format number before
  they decode a payload. `index_lenient` and `detail_lenient` provide the
  receiver's additive-field readers with privacy checks. Both detail readers
  return one `DetailFileRead` for each file. `index_value` is the version gate
  of the index readers alone. It returns the JSON value, which the MCP server
  decodes with its own rule.
- [`src/detail_read.rs`](./src/detail_read.rs),
  [`src/detail_entry_read.rs`](./src/detail_entry_read.rs),
  [`src/detail_usage_read.rs`](./src/detail_usage_read.rs), and
  [`src/detail_records.rs`](./src/detail_records.rs) define the read file
  `DetailFileRead`, its `EntryRead` and `ViewRead`, a view's `UsageRead` and
  `ViewInstance`, and the table's `TableInstance` with its computed keys.
- [`src/detail_positions.rs`](./src/detail_positions.rs) defines
  `InstancePosition`, `SlotPosition`, and `RangePosition`, the position types
  of the three record tables. They decode with `deserialize_integer` of
  [`src/json_integer.rs`](./src/json_integer.rs), the shared integer decoder.
- [`src/detail_context.rs`](./src/detail_context.rs) provides `read`, which
  reads a current family file against its index, and the in-memory validators
  `validate` and `validate_with`.
- [`src/member_controls.rs`](./src/member_controls.rs) defines
  `MemberControls`, the prop schema, controls, and control order that one
  family member uses: the head's schema and order, and its own controls, else
  the head's.
- [`src/family_validation.rs`](./src/family_validation.rs) defines
  `FamilyValidation`, the contextual check of the family files of one
  publication.
- [`src/_tests_/fixture_entry_details.rs`](./src/_tests_/fixture_entry_details.rs)
  provides `current`, the current members of the published detail fixture as
  `EntryDetail` values, under `test-support`.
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
- [`src/output/reservation.rs`](./src/output/reservation.rs) defines the two
  names of the reservation folder beside an output. The build writes them, and
  publish, the input walk, and the watch leave the folders out.
- [`src/output/semver.rs`](./src/output/semver.rs) provides `mokly_version`,
  the `moklyVersion` rule of the upload manifest and the link.
- [`src/output/upload_fields.rs`](./src/output/upload_fields.rs) defines
  `Branch`, `BaseRef`, and `ConfigPath`, the checked values of the upload
  metadata, and `FieldError`, which names the rejected input, the reason, and
  the recovery.
- [`src/typescript.rs`](./src/typescript.rs) provides `generate` and
  `catalogue_modules`, which return the declarations that
  `cargo xtask generate-types` writes.
- [`src/shell.rs`](./src/shell.rs) provides `html`, the data-free shell stub
  that Serve and the static writer share.
- [`src/loopback.rs`](./src/loopback.rs) defines `is_loopback`, the one rule for
  a URL host that names the computer itself.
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
- [`src/debug_path.rs`](./src/debug_path.rs) defines
  `MessageText::debug_path`, which adds a native path in Rust's `Debug` form
  between fixed quotes, and keeps the whole `Debug` text as input when its
  parts would not give the same bytes.
- [`src/native_path.rs`](./src/native_path.rs) splits a native path into its
  runs of valid Unicode and its other units, which gives each path exactly.
- [`src/escaped_input.rs`](./src/escaped_input.rs) defines `EscapedInput`, an
  input value that keeps its raw text and prints escaped, and `Escape`, its
  forms: control characters, quotes and control characters, the body of a
  JSON string, the same body as `serde_json` writes it, a Rust `Debug`
  string, an attribute value on one line, the body of a `$'…'` string of
  Bash, and the units of a native path that are not Unicode.
  `Escape::write_for_terminal` also escapes each control character that a form
  keeps.

### Related Docs

- [Catalogue model and public shapes](../../docs/protocol/mokly-catalogue.md).
- [Serialization](../../docs/protocol/mokly-catalogue-serialization.md).
- [Entry details](../../docs/protocol/mokly-entry-details.md).
- [Entry props](../../docs/protocol/mokly-entry-props.md).
- [Component props](../../docs/protocol/mokly-component-props.md).
- [Format inventory](../../docs/protocol/mokly-format-versions.md).
- [Serve build state](../../docs/protocol/mokly-serve-build-state.md).
- [Model package](../../docs/protocol/mokly-model-package.md).
- [Static ownership](../../docs/protocol/mokly-export-ownership.md).
- [Serve host origin option](../../docs/protocol/mokly-serve-host.md#the-option).
- [Rust core architecture](../../docs/architecture/rust-core.md).
