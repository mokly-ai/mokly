//! Registered implementation, caller input, variant, and temporary-props acceptance.

use std::collections::BTreeSet;
use std::path::Path;

use mokly_compare::comparison_types::ComparisonResult;
use mokly_model::catalogue::EntryContent;
use mokly_model::data::DataValue;

use super::native::Session;
use super::{edit, text};

pub const SCREEN_FILE: &str = "specs/attribution.mockup.tsx";
pub const TOP: &str = "components/search-bar";
pub const CHIP: &str = "components/chip";

pub fn changed(result: &ComparisonResult, expected: &[String]) {
    let mut actual = result.snapshot.changed_entries.clone();
    actual.sort();
    let mut expected = expected.to_vec();
    expected.sort();
    assert_eq!(actual, expected);
    assert_eq!(result.counts.changes, expected.len());
    let direct: BTreeSet<_> = result
        .entries
        .iter()
        .filter(|entry| entry.included)
        .map(|entry| entry.path.clone())
        .collect();
    assert_eq!(direct, expected.into_iter().collect::<BTreeSet<_>>());
}

pub(super) fn no_resource_changes(result: &ComparisonResult) {
    for entry in &result.entries {
        for view in &entry.documents {
            assert!(view.evidence.rules.is_empty(), "{}", entry.path);
            assert!(view.evidence.resources.is_empty(), "{}", entry.path);
        }
    }
}

pub fn affected(result: &ComparisonResult, name: &str) {
    let records: BTreeSet<_> = result
        .review
        .affected
        .iter()
        .map(|record| {
            format!(
                "{} -> {}",
                record.changed_component_id, record.consumer.path
            )
        })
        .collect();
    assert!(!records.is_empty());
    assert!(result.review.affected.iter().all(|record| {
        record.consumer.path.starts_with("components/")
            || record.consumer.path.starts_with("screens/")
            || record.consumer.path == "attribution"
            || record.consumer.path.starts_with("attribution-")
    }));
    insta::assert_snapshot!(name, records.into_iter().collect::<Vec<_>>().join("\n"));
}

pub fn run(root: &Path, session: &Session, baseline: &ComparisonResult) {
    let path = "specs/components/views.tsx";
    for (name, needle, replacement, parent) in [
        (
            "top_bar_implementation",
            "className=\"fixture-search-bar\"",
            "className=\"fixture-search-bar\" data-m9-implementation=\"changed\"",
            TOP,
        ),
        (
            "nested_tag_chip_implementation",
            "const title = label;",
            "const title = `${label} changed`;",
            CHIP,
        ),
    ] {
        let source = text(root, path);
        assert!(
            source.contains(needle),
            "missing source needle {needle:?} in {path}"
        );
        let expected: Vec<_> = baseline
            .entries
            .iter()
            .filter(|entry| entry.path == parent || entry.path.starts_with(&format!("{parent}/")))
            .map(|entry| entry.path.clone())
            .collect();
        edit(
            root,
            session,
            name,
            &[(path, source.replace(needle, replacement))],
            &|result| {
                changed(result, &expected);
                no_resource_changes(result);
                affected(result, name);
                if name.starts_with("nested") {
                    for consumer in ["components/picker", TOP, "screens/start"] {
                        assert!(
                            result
                                .review
                                .affected
                                .iter()
                                .any(|record| record.consumer.path == consumer)
                        );
                    }
                }
            },
        );
    }
    super::callers::run(root, session);
    let path = "specs/components/index.mockup.tsx";
    let original = text(root, path);
    let needle = "label: \"onboarding\"";
    assert_eq!(original.matches(needle).count(), 1);
    edit(
        root,
        session,
        "variant props",
        &[(path, original.replace(needle, "label: \"changed variant\""))],
        &|result| {
            changed(result, &["components/chip/inactive".into()]);
            assert!(result.review.affected.is_empty());
        },
    );
}

pub fn temporary(result: &ComparisonResult) {
    let generation = &result.after;
    let (index, entry) = generation
        .catalogue()
        .model
        .entries
        .iter()
        .enumerate()
        .find(|(_, entry)| entry.metadata.path == TOP)
        .unwrap();
    let EntryContent::Component { visual, .. } = &entry.content else {
        panic!("component")
    };
    let route = &generation
        .plans()
        .values()
        .find(|plan| plan.entry == index)
        .unwrap()
        .route;
    let saved = generation.render(route).unwrap();
    let mut props = visual.props.clone();
    props.insert("query".into(), DataValue::String("temporary query".into()));
    let preview = generation
        .render_props(route, &props, &Default::default())
        .unwrap();
    assert_ne!(preview.artifact.bytes, saved.bytes);
    assert_eq!(generation.render(route).unwrap().bytes, saved.bytes);
    let reset = generation
        .render_props(route, &visual.props, &Default::default())
        .unwrap();
    assert_eq!(reset.artifact.bytes, saved.bytes);
    let restored = generation.render(route).unwrap();
    assert_eq!(restored.bytes, saved.bytes);
    assert_eq!(
        restored.document.as_ref().unwrap().usage,
        saved.document.as_ref().unwrap().usage
    );
    assert!(result.snapshot.changed_entries.is_empty());
    assert!(result.review.affected.is_empty());
}
