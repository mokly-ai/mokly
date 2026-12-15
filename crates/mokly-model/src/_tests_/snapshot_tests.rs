//! Change snapshot compatibility at the serialization boundary.

use serde_json::json;

use super::CatalogueChangeSnapshotV4;

#[test]
fn version_four_snapshot_reads_and_drops_removed_rationale() {
    let mut snapshot = json!({
        "schemaVersion": 4,
        "baseRef": "main",
        "baseCommit": "1234567890abcdef1234567890abcdef12345678",
        "changedEntries": ["account/welcome"],
        "movedEntries": [],
        "removedEntries": [{
            "entry": {
                "kind": "page",
                "path": "account/welcome",
                "title": "Welcome",
                "description": "The first page a member sees.",
                "rationale": "Start with the account name.",
                "relatedDocs": [],
                "sourcePath": "specs/account/welcome.page.html"
            },
            "folderTitles": ["Account"],
            "snapshotId": "1234567890abcdef1234567890abcdef1234567890abcdef1234567890abcdef"
        }]
    });
    let decoded: CatalogueChangeSnapshotV4 =
        serde_json::from_slice(&serde_json::to_vec(&snapshot).unwrap()).unwrap();
    snapshot["removedEntries"][0]["entry"]
        .as_object_mut()
        .unwrap()
        .remove("rationale");
    assert_eq!(serde_json::to_value(decoded).unwrap(), snapshot);
}
