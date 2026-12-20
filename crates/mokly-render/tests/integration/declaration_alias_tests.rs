//! Duplicate physical declarations report the first authored stylesheet spelling.

use std::fs;
use std::sync::Arc;

use mokly_catalogue::working_tree::WorkingTree;
use mokly_graph::types::GraphFactory;
use mokly_model::escaped_input::{Escape, EscapedInput};
use mokly_model::fixed;
use mokly_model::message_text::MessagePart;
use mokly_source_interface::tree::{SourceTree, SourceTreeMock};
use unimock::{MockFn, Unimock, matching};

use super::support::Consumer;

#[test]
fn duplicate_stylesheet_warnings_name_the_first_authored_path() {
    let consumer = Consumer::new();
    fs::write(consumer.root().join("first.css"), "button {color:red}").unwrap();
    consumer.replace(
        "library/chip.tsx",
        "relatedDocs: [],",
        "relatedDocs: [], stylesheets: ['first.css', 'alias.css'],",
    );
    let prepared = consumer.prepare().unwrap();
    let mut runtime = consumer.runtime.as_ref().clone();
    runtime.tree = Arc::new(Unimock::new((
        SourceTreeMock::project
            .each_call(matching!(_))
            .answers(&|_, path| {
                WorkingTree.project(
                    &if path.file_name().is_some_and(|name| name == "alias.css") {
                        path.with_file_name("first.css")
                    } else {
                        path.to_owned()
                    },
                )
            }),
        SourceTreeMock::digest
            .each_call(matching!(_))
            .answers(&|_, path| WorkingTree.digest(path)),
    )));
    let factory: &dyn GraphFactory = &runtime;
    let generation = factory
        .create(&consumer.config())
        .unwrap()
        .prepare(consumer.config(), prepared, None)
        .unwrap();
    let warnings: Vec<_> = generation
        .catalogue()
        .warnings
        .iter()
        .filter(|warning| warning.code == "duplicate-component-stylesheet")
        .collect();
    assert_eq!(warnings.len(), 1);
    assert_eq!(
        warnings[0].message.parts(),
        [
            MessagePart::Fixed(fixed!("duplicate component stylesheet \"")),
            MessagePart::Escaped(Box::new(EscapedInput::new("first.css", Escape::JsonValue))),
            MessagePart::Fixed(fixed!("\" is ignored; it is linked once.")),
        ]
    );
}
