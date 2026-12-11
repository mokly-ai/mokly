//! Page catalogues and their pending details for the identity tests.

use mokly_model::axes::EntryKind;
use mokly_model::catalogue::{CatalogueModel, EntryContent, ModelEntry};
use mokly_model::projection::{self, Publication};
use mokly_model::public_detail::{DetailEntry, EntryDetail};
use mokly_model::public_index::CatalogueReadModel;
use mokly_model::public_metadata::ChangesStatus;
use serde_json::json;

pub(crate) fn page_index(paths: &[&str]) -> CatalogueReadModel {
    projection::index(
        &CatalogueModel {
            entries: paths
                .iter()
                .map(|path| ModelEntry {
                    metadata: serde_json::from_value(json!({
                        "path": path,
                        "title": path,
                        "description": "",
                        "tags": [],
                        "relatedDocs": [],
                        "isIndex": false,
                        "source": {"path": format!("specs/{path}.page.html"), "line": 1, "column": 1},
                        "rootIndex": 0
                    }))
                    .unwrap(),
                    content: EntryContent::Page,
                })
                .collect(),
            folders: vec![],
            sources: vec![],
            color_schemes: vec![],
        },
        &[],
        &Publication {
            config_path: "mokly.config.json".into(),
            deployment_id: "e".repeat(64),
            revision: 0,
            base: None,
            changes_status: ChangesStatus::Disabled,
            live_generation: None,
        },
    )
}

pub(crate) fn page_detail(index: &CatalogueReadModel, path: &str) -> EntryDetail {
    EntryDetail {
        schema_version: 5,
        identity: index.identity.clone(),
        detail_id: String::new(),
        revision: Some(0),
        entry: DetailEntry {
            path: path.into(),
            kind: EntryKind::Page,
            snapshot_id: None,
        },
        details: Default::default(),
        views: vec![],
        props: None,
        prop_schema: None,
        controls: None,
        reasons: None,
        before: None,
        document_key: Some("d".repeat(64)),
        document_keys: None,
        resource_evidence: None,
        workspace: None,
        control_order: None,
    }
}
