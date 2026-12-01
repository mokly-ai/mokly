//! The pending HTTP fixture's exact expected family files and index.

use std::collections::BTreeMap;

use mokly_model::public_detail::EntryDetail;
use mokly_model::public_index::CatalogueReadModel;
use mokly_model::{canonical, detail_context};
use serde_json::{Value, json};

use super::support::{self, Harness};

pub fn pending() -> (Value, BTreeMap<String, Value>) {
    let mut index = snapshot(include_str!(
        "snapshots/http_tests__http__routes_tests__pending_index.snap"
    ));
    let mut entries = snapshot(include_str!(
        "snapshots/http_tests__http__routes_tests__pending_details.snap"
    ));
    let mut files = BTreeMap::new();
    for kind in ["components", "documents", "pages", "screens", "useCases"] {
        let records = index[kind].as_array_mut().unwrap();
        for position in 0..records.len() {
            let path = records[position]["path"].as_str().unwrap().to_owned();
            if records[position].get("variantOf").is_some() {
                records[position]
                    .as_object_mut()
                    .unwrap()
                    .remove("detailId");
                continue;
            }
            let member_paths = std::iter::once(path.as_str()).chain(
                records
                    .iter()
                    .filter(|record| record["variantOf"].as_str() == Some(path.as_str()))
                    .map(|record| record["path"].as_str().unwrap()),
            );
            let mut members = member_paths.map(|path| {
                let mut member = entries.as_object_mut().unwrap().remove(path).unwrap();
                let entry = member.as_object_mut().unwrap();
                entry.remove("entry");
                member["path"] = json!(path);
                member
            });
            let mut parent = members.next().unwrap();
            let mut file = json!({
                "kind": records[position]["kind"], "path": path, "detailId": "0".repeat(64),
                "records": {"instances": [], "slots": [], "ranges": []},
            });
            for field in [
                "schemaVersion",
                "identity",
                "revision",
                "controlOrder",
                "controls",
                "propSchema",
            ] {
                if let Some(value) = parent.as_object_mut().unwrap().remove(field) {
                    file[field] = value;
                }
            }
            parent.as_object_mut().unwrap().remove("detailId");
            file["entries"] = json!(
                std::iter::once(parent)
                    .chain(members.map(|mut member| {
                        let entry = member.as_object_mut().unwrap();
                        for field in [
                            "schemaVersion",
                            "identity",
                            "revision",
                            "detailId",
                            "controlOrder",
                            "controls",
                            "propSchema",
                        ] {
                            entry.remove(field);
                        }
                        member
                    }))
                    .collect::<Vec<_>>()
            );
            file["detailId"] = json!(canonical::detail_id(&file).unwrap());
            records[position]["detailId"] = file["detailId"].clone();
            files.insert(path, file);
        }
    }
    assert_eq!(entries, json!({}));
    (index, files)
}

fn snapshot(text: &str) -> Value {
    serde_json::from_str(text.splitn(3, "---\n").nth(2).unwrap()).unwrap()
}

pub async fn read(
    harness: &Harness,
    index: &CatalogueReadModel,
    details: &BTreeMap<String, EntryDetail>,
    path: &str,
    variant: bool,
) -> Option<Value> {
    let response = harness
        .client
        .get(format!("{}/mokly-viewer/entries/{path}.json", harness.url))
        .send()
        .await
        .unwrap();
    if variant {
        assert_eq!(response.status(), 404);
        return None;
    }
    assert_eq!(response.status(), 200);
    support::headers(&response);
    let text = response.text().await.unwrap();
    assert!(!text.contains(&harness.snapshot.render_token));
    detail_context::read(&text, index, details).unwrap();
    let family: Value = serde_json::from_str(&text).unwrap();
    assert_eq!(canonical::to_string(&family).unwrap(), text);
    Some(family)
}
