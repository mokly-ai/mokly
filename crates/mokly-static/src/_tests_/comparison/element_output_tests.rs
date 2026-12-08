//! Current view maps enter the static inventory and deployment identity.

use std::collections::BTreeMap;

use mokly_model::deployment::DeploymentFileV1;
use mokly_model::namespace::viewer;
use mokly_model::output::ownership::Entry;
use mokly_model::output::validation::digest;
use mokly_model::routes;

use super::element_output_support::{build, build_through_view_pass, map};

#[test]
fn static_output_owns_only_the_maps_of_current_views_that_have_one() {
    let (index, marker, files) = build(2);
    let expected: BTreeMap<_, _> = index
        .screens
        .iter()
        .filter(|entry| entry.entry.path == "current")
        .flat_map(|entry| {
            entry
                .visual
                .views
                .iter()
                .map(|view| (view.document_key.as_str(), 2))
        })
        .chain(index.components.iter().flat_map(|entry| {
            entry
                .visual
                .views
                .iter()
                .map(|view| (view.document_key.as_str(), 3))
        }))
        .map(|(key, line)| (routes::element_map(key), map(line)))
        .collect();
    assert_eq!(expected.len(), 4);
    assert_eq!(index.pages.len(), 1);
    assert_eq!(index.documents.len(), 1);
    assert_eq!(index.removed_entries[0].entry.path(), "old");
    let comparison = index.comparison_url.0.as_ref().unwrap();
    assert!(
        files
            .iter()
            .any(|file| file.path.starts_with(comparison) && file.path.ends_with(".html"))
    );

    let actual: BTreeMap<_, _> = files
        .iter()
        .filter(|file| file.path.contains("/elements/"))
        .map(|file| (file.path.clone(), file.bytes.to_vec()))
        .collect();
    assert_eq!(actual, expected);
    let expected: Vec<_> = expected
        .into_iter()
        .map(|(path, bytes)| Entry {
            path,
            size: bytes.len() as u64,
            sha256: digest(&bytes),
        })
        .collect();
    let owned: Vec<_> = marker
        .files
        .into_iter()
        .filter(|file| file.path.contains("/elements/"))
        .collect();
    assert_eq!(owned, expected);
}

#[test]
fn changing_only_a_map_changes_the_deployment_identity() {
    let (first, _, _) = build(2);
    let (second, _, files) = build(5);
    assert_eq!(first.comparison_url, second.comparison_url);
    assert_ne!(first.deployment_id, second.deployment_id);
    let deployment = files
        .iter()
        .find(|file| file.path == viewer("deployment.json"))
        .unwrap();
    let deployment: DeploymentFileV1 = serde_json::from_slice(&deployment.bytes).unwrap();
    assert_eq!(deployment.deployment_id, second.deployment_id);
}

#[test]
fn changes_view_pass_writes_current_element_maps() {
    let (_, _, files) = build_through_view_pass(2);
    let maps: Vec<_> = files
        .iter()
        .filter(|file| file.path.contains("/elements/"))
        .collect();
    assert_eq!(maps.len(), 4);
    assert_eq!(maps.iter().filter(|file| file.bytes == map(2)).count(), 2);
    assert_eq!(maps.iter().filter(|file| file.bytes == map(3)).count(), 2);
}
