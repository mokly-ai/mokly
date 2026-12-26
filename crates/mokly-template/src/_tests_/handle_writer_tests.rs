//! Quoted values written by the template handle function.

use std::collections::BTreeSet;
use std::sync::Arc;

use minijinja::{Environment, State, Value};
use mokly_model::data::Props;

use super::HandleWriter;

#[test]
fn a_reserved_attribute_fallback_escapes_the_decoded_path() {
    let mut environment = Environment::new();
    let writer = HandleWriter::new(
        &Arc::from("__mokly"),
        "test",
        &Props::default(),
        &Arc::new(BTreeSet::new()),
    );
    environment.add_function("write_path", move |state: &State| {
        writer.attribute(state, "slot", &Value::from(()), r#"details.a"&b"#, 0)
    });

    let rendered = environment
        .render_str("{{ write_path() }}", Value::UNDEFINED)
        .unwrap();
    assert_eq!(rendered, r#"slot="$details.a&quot;&amp;b""#);
}
