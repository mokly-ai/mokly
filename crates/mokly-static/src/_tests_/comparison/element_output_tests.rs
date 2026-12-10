//! Current view maps enter the static inventory and deployment identity.

use std::collections::BTreeMap;

use mokly_model::deployment::DeploymentFileV1;
use mokly_model::namespace::viewer;
use mokly_model::output::artifact::File;
use mokly_model::output::ownership::Entry;
use mokly_model::output::validation::digest;
use mokly_model::{readers, routes};

use super::element_output_support::{build_through_view_pass, map};

/// The document key of each view of one parent entry, from its family file.
fn view_keys(files: &[File], path: &str) -> impl Iterator<Item = String> {
    let family = viewer(&format!("entries/{path}.json"));
    let file = files.iter().find(|file| file.path == family).unwrap();
    let detail = readers::detail(std::str::from_utf8(&file.bytes).unwrap()).unwrap();
    let entry = detail.entries().find(|entry| entry.path() == path).unwrap();
    entry
        .views()
        .map(|view| view.document_key().to_owned())
        .collect::<Vec<_>>()
        .into_iter()
}

#[test]
fn static_output_owns_only_the_maps_of_current_views_that_have_one() {
    let (index, marker, files) = build_through_view_pass(2);
    let expected: BTreeMap<_, _> =
        index
            .screens
            .iter()
            .filter(|entry| entry.fields().entry.path == "current")
            .flat_map(|entry| view_keys(&files, &entry.fields().entry.path).map(|key| (key, 2)))
            .chain(index.components.iter().flat_map(|entry| {
                view_keys(&files, &entry.fields().entry.path).map(|key| (key, 3))
            }))
            .map(|(key, line)| (routes::element_map(&key), map(line)))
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
    let (first, _, _) = build_through_view_pass(2);
    let (second, _, files) = build_through_view_pass(5);
    assert_eq!(first.comparison_url, second.comparison_url);
    assert_ne!(first.deployment_id, second.deployment_id);
    let deployment = files
        .iter()
        .find(|file| file.path == viewer("deployment.json"))
        .unwrap();
    let deployment: DeploymentFileV1 = serde_json::from_slice(&deployment.bytes).unwrap();
    assert_eq!(deployment.deployment_id, second.deployment_id);
}
