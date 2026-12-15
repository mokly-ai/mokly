//! Exact route scopes pin the shared stylesheet order and saved fixture entries.

use std::collections::{BTreeMap, BTreeSet};

use mokly_compare::comparison_types::ComparisonResult;
use mokly_graph::urls::local_target;
use mokly_html::tree::Node;
use mokly_model::catalogue::EntryContent;

use super::matrix::CHIP;

/// The sheets used by the component and screen scopes, after the global tokens.
pub const SHEETS: [&str; 3] = [
    "styles/shared.css",
    "styles/components.css",
    "styles/screens.css",
];

pub type Scopes = BTreeMap<String, Vec<String>>;

pub fn route(sheet: &str) -> String {
    format!("static/mokly-generated/styles/{sheet}")
}

pub fn check(result: &ComparisonResult) -> Scopes {
    let entries = &result.after.catalogue().model.entries;
    let saved: BTreeSet<_> = entries
        .iter()
        .filter(|entry| entry.metadata.variant_of.is_some())
        .map(|entry| entry.metadata.path.as_str())
        .collect();
    assert_eq!(
        saved,
        [
            "components/chip/default",
            "components/chip/inactive",
            "components/search-bar/default",
            "components/search-bar/picker",
            "components/search-bar/search",
            "screens/start/failed",
            "screens/start/loading",
        ]
        .into_iter()
        .collect::<BTreeSet<_>>()
    );
    let screens: BTreeSet<_> = entries
        .iter()
        .filter(|entry| {
            matches!(entry.content, EntryContent::Screen { .. })
                && entry.metadata.path.starts_with("screens/")
        })
        .map(|entry| entry.metadata.path.as_str())
        .collect();
    assert_eq!(
        screens,
        [
            "screens/start",
            "screens/start/failed",
            "screens/start/loading",
            "screens/finish",
        ]
        .into_iter()
        .collect::<BTreeSet<_>>()
    );
    let scopes: Scopes = entries
        .iter()
        .map(|entry| {
            let path = &entry.metadata.path;
            let sheets = if path.starts_with("components/") {
                vec![SHEETS[0], SHEETS[1]]
            } else if screens.contains(path.as_str()) {
                vec![SHEETS[0], SHEETS[2]]
            } else {
                vec![]
            };
            (
                path.clone(),
                sheets.into_iter().map(str::to_owned).collect(),
            )
        })
        .collect();
    for plan in result.after.plans().values() {
        let path = &entries[plan.entry].metadata.path;
        let artifact = result.after.render(&plan.route).unwrap();
        let document = artifact.document.as_ref().unwrap();
        let mut pending: Vec<_> = document.tree.iter().rev().collect();
        let mut actual = Vec::new();
        while let Some(node) = pending.pop() {
            match node {
                Node::Element(element) => {
                    if element.name == "link" && element.get("rel") == Some("stylesheet") {
                        let target = local_target(
                            &format!("static/mokly-generated/{}", plan.route),
                            element.get("href").unwrap(),
                        )
                        .unwrap()
                        .unwrap();
                        if SHEETS
                            .iter()
                            .chain(["styles/tokens.css"].iter())
                            .any(|sheet| target == route(sheet))
                        {
                            actual.push(target);
                        }
                    }
                    pending.extend(element.children.iter().rev());
                }
                Node::Region { children, .. } => pending.extend(children.iter().rev()),
                _ => {}
            }
        }
        let mut expected: Vec<_> = scopes[path].iter().map(|sheet| route(sheet)).collect();
        if !scopes[path].is_empty() {
            expected.insert(0, route("styles/tokens.css"));
        }
        assert_eq!(actual, expected, "{}", plan.route);
    }
    scopes
}

pub fn own_props(result: &ComparisonResult) {
    for side in [&result.before, &result.after] {
        for (path, tag) in [(CHIP, "span"), ("components/chip/default", "a")] {
            let index = side
                .catalogue()
                .model
                .entries
                .iter()
                .position(|entry| entry.metadata.path == path)
                .unwrap();
            for plan in side.plans().values().filter(|plan| plan.entry == index) {
                let artifact = side.render(&plan.route).unwrap();
                let mut pending: Vec<_> = artifact.document.as_ref().unwrap().tree.iter().collect();
                let mut tags = Vec::new();
                while let Some(node) = pending.pop() {
                    match node {
                        Node::Element(element) => {
                            if element.get("class").is_some_and(|class| {
                                class
                                    .split_ascii_whitespace()
                                    .any(|token| token == "fixture-chip")
                            }) {
                                tags.push(element.name.as_str());
                            }
                            pending.extend(&element.children);
                        }
                        Node::Region { children, .. } => pending.extend(children),
                        _ => {}
                    }
                }
                assert_eq!(tags, [tag], "{} must render its own props", plan.route);
            }
        }
    }
}
