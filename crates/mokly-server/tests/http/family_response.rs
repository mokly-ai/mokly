//! Read and validate each delivered family in the HTTP fixture.

use std::collections::BTreeMap;

use mokly_model::public_detail::EntryDetail;
use mokly_model::public_index::CatalogueReadModel;
use mokly_model::{canonical, detail_context};
use serde_json::Value;

use super::response_headers;
use super::support::Harness;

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
    response_headers::headers(&response);
    let text = response.text().await.unwrap();
    assert!(!text.contains(&harness.snapshot.render_token));
    detail_context::read(&text, index, details).unwrap();
    let family: Value = serde_json::from_str(&text).unwrap();
    assert_eq!(canonical::to_string(&family).unwrap(), text);
    Some(family)
}
