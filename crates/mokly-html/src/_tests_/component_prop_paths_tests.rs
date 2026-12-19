//! Discovery and composition use the same component value paths.

use std::collections::BTreeMap;
use std::path::PathBuf;
use std::sync::Arc;

use mokly_catalogue::error::{CatalogueError, Result};
use mokly_catalogue::preparation::PreparedCatalogue;
use mokly_model::data::DataValue;
use mokly_model::usage::CatalogueUsage;
use mokly_model::wire_decode;
use unimock::Unimock;

use crate::support;
use crate::template_composition_tests::compose;

fn prepare(path: &str) -> Result<PreparedCatalogue> {
    support::try_prepare(
        BTreeMap::from([
            (
                PathBuf::from("/repo/specs/home.screen.html"),
                format!(
                    "---\ntitle: Home\nprops: {{title: Ready}}\n---\n<ui-note mokly-title=\"${path}\"></ui-note>"
                ),
            ),
            (
                PathBuf::from("/repo/specs/note.component.html"),
                "---\ntitle: Note\nelement: ui-note\n\
                 propSchema: {type: object, additionalProperties: false, properties: {moklyTitle: {type: string}}}\n\
                 props: {moklyTitle: Saved}\n---\n<p>{{ moklyTitle }}</p>".into(),
            ),
        ]),
        Arc::new(Unimock::new(())),
    )
}

#[test]
fn mokly_prefixed_component_prop_receives_the_value_path() {
    let catalogue = prepare("title").unwrap();
    let document = compose(&catalogue, "home").unwrap();
    let CatalogueUsage::Ready { instances, .. } = document.usage else {
        panic!("expected a component instance");
    };
    let props = wire_decode::decode(&instances[0].props).unwrap();
    assert_eq!(props["moklyTitle"], DataValue::String("Ready".into()));
}

#[test]
fn mokly_prefixed_component_prop_counts_as_a_read() {
    let catalogue = prepare("title").unwrap();
    let unused: Vec<_> = catalogue
        .warnings
        .iter()
        .filter(|warning| warning.code == "html-unused-props")
        .map(|warning| warning.message.joined())
        .collect();
    assert_eq!(unused, Vec::<String>::new());
}

#[test]
fn mokly_prefixed_component_prop_reports_a_misspelled_path() {
    let result = prepare("titel");
    let issues = match &result {
        Err(CatalogueError::Invalid { issues, .. }) => issues.as_slice(),
        _ => &[],
    };
    let actual: Vec<_> = issues
        .iter()
        .map(|issue| (issue.code.as_str(), issue.message.joined()))
        .collect();
    assert_eq!(
        actual,
        [("html-props", "undeclared prop reference titel".into())]
    );
}
