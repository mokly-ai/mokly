# mokly-template

`mokly-template` compiles and renders the HTML bodies of Mokly screens,
components, and pages. It turns a body and its props into text for the HTML
parser. It carries typed attribute values through the parse. `mokly-catalogue`
uses one engine during discovery to compile and check bodies and saved slots.

## Responsibilities

- Keep one MiniJinja environment with compiled bodies keyed by source identity.
- Prepare the template context from `mokly-model` props and their schema.
- Return source evidence for discovery, rendered HTML, and diagnostics.

## What This Crate Does

`Engine::compile` compiles a body and checks its value paths against the prop
schema. `Engine::compile_for_discovery` gives the catalogue the evidence to
report prop diagnostics. It accepts the component registry lookup and the HTML
scanner for the document or fragment. Its callback reads a markup view that
omits template comments, raw delimiters, and trimmed whitespace. The view maps
each byte to its authored position. The callback returns the authored ranges
of HTML attribute values that the catalogue ignores. The result includes the blanked source,
free references with their authored positions and uses, and the declared
top-level props that the expressions read. `FreeName::schema_at` returns each
schema that declares the path, including declarations in nested `anyOf`
members. `FreeName::checked_usage` gives the check for a read, including reads
that can reach a prop when a conditional assignment does not run.
The analysis also records the names of registered calls with literal tag names.
It includes markup from branches that use different HTML text modes.
Syntax and forbidden constructs report the offset of the authored template
tag. Supply checked props to `Engine::render`.

`Engine::render` returns `RenderedBody` with HTML text, output spans, and
a `HandleTable`. Value paths write private handles into complete attribute
values. `HandleTable::resolve` and `HandleTable::authored_path` give the typed
result and the authored `$path`. Both use the decoded attribute value and the
byte offset of its first byte in the rendered body.
`mokly-html` verifies each handle occurrence during parsing. The tree pass
gets the values from the supplier's handle table, including when a slot
expands later. `HandleTable::sites_with_paths` gives the verified offsets,
tokens, and restored attribute text for the parse key.

- `HandleValue::Prop` carries the value to pass to the component.
- `HandleValue::OmitAttribute` means the component receives no value for that attribute.
- `HandleValue::Condition` tells the tree pass whether to keep the element.
- `HandleValue::DeferredError` carries the reason and authored attribute offset of an invalid path in a split text region.
- A lookup that returns `None` leaves the value as ordinary attribute text.

Value-path errors return `TemplateError::Props`. `TemplateError::offset`
gives the authored start of the attribute. A value path uses the prop name
rule for its root. Each nested segment reads an object key. A component's
`$$` escape stays in the rendered text for the tree pass to read.
`control_attributes` gives the HTML names and prop spellings that catalogue
registration, template compilation, and composition use for these calls.

The environment uses MiniJinja 3.1.0 with HTML auto-escaping and no template
loader. The `safe` filter and auto-escape control blocks are forbidden.
A schema node or one of its `anyOf` members can declare an optional key.
When the props omit that key, dot reads, value paths, and simple prints of
hyphenated keys give the absent value. A read below the absent value also
gives the absent value. `defined`, `undefined`, and `default` treat it as
undefined. A subscript on a prop object gives an undefined value for a
missing key. Membership, equality, inequality, iteration, and length use
only supplied keys.
Whole-value expressions can omit HTML attributes or write an
empty attribute. Numbers use Mokly's spelling. A direct print of an array or
map gives a props error.

Each render gets 250,000 fuel units. This budget allows large lists of props
and bounds the work of nested loops. MiniJinja also charges fuel for output
bytes and allocations. The recursion limit is 128 units of MiniJinja runtime
nesting cost. This leaves stack space for the caller and permits 21 consecutive
macro calls on a 2 MiB thread stack in the recursion test.

Output spans refer to byte ranges in the authored body. Literal bytes map
individually. Output from an expression maps to its opening template tag or
the attribute it writes. Output from a macro maps to its call site. Output
spans identify computed tag starts that pass through a capture. The render
also supplies the literal custom names from the authored capture bodies.
Template errors expose an authored byte offset when a source position is available.
Attribute prints keep existing character references in values that MiniJinja
marks as safe. They escape both quote characters. Plain attribute values
write carriage returns as `&#13;`. Safe values follow HTML line endings.
Before returning HTML, rendering uses the emitted text modes to select the
escape for prints and the form of attributes in split text regions. Prints
in HTML raw text keep literal slashes and apostrophes.

## Quick Start

```rust
use mokly_model::data::{DataValue, Props};
use mokly_model::prop_schema::PropSchema;
use mokly_template::engine::Engine;
use mokly_template::error::TemplateError;

fn greeting() -> Result<String, TemplateError> {
    let mut engine = Engine::new();
    engine.compile("home", "<p>Hello, {{ name }}</p>", &PropSchema::default())?;
    let props = Props::from([("name".into(), DataValue::String("Ada & Lin".into()))]);
    Ok(engine.render("home", &props)?.text)
}

assert_eq!(greeting().unwrap(), "<p>Hello, Ada &amp; Lin</p>");
```

## Development

```bash
cargo nextest run -p mokly-template
cargo test --doc -p mokly-template
cargo clippy -p mokly-template --all-targets -- -D warnings
npm run dependencies:check:rust
```

### Key Code

- [`src/engine.rs`](./src/engine.rs) defines `Engine` and the compile and render entry points.
- [`src/analysis.rs`](./src/analysis.rs) defines the discovery evidence and walks template scopes.
- [`src/control_attributes.rs`](./src/control_attributes.rs) defines the component control names and their prop spellings.
- [`src/tag_name.rs`](./src/tag_name.rs) defines the component call rule for literal tag names and registry lookup.
- [`src/lowering/mod.rs`](./src/lowering/mod.rs) rewrites existing prop and attribute forms.
- [`src/rendered.rs`](./src/rendered.rs) defines `RenderedBody`, the output spans, and `HandleTable`.
- [`src/error.rs`](./src/error.rs) defines `TemplateError` and forbidden construct records.

### Related Docs

- [HTML body templates](../../docs/protocol/mokly-html-templates.md).
- [HTML screens and pages](../../docs/protocol/mokly-html-screens.md).
- [Entry props](../../docs/protocol/mokly-entry-props.md).
- [Rust core architecture](../../docs/architecture/rust-core.md).
