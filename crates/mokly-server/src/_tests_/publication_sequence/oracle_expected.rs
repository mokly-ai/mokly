//! Project the recorded publication expectations into the family file layout.

use std::collections::BTreeMap;
use std::fmt::Write;

use mokly_model::{canonical, canonical_view};
use serde_json::{Value, json};

const BASE: &str = include_str!(
    "snapshots/mokly_server__publication_sequence__oracle_tests__several_edits_keep_every_byte_and_id_and_shared_details_keep_their_built_revision.snap"
);

pub(super) fn sequence() -> String {
    let body = BASE.splitn(3, "---\n").nth(2).unwrap();
    let mut output = String::new();
    for phase in body.split("\n=== ") {
        let phase = phase.strip_prefix("=== ").unwrap_or(phase);
        let mut parts = phase.split("\n--- ");
        let mut header = parts.next().unwrap().to_owned();
        let mut ids = BTreeMap::new();
        let mut files = parts
            .map(|part| {
                let (route, bytes) = part.split_once(" ---\n").unwrap();
                let raw = serde_json::from_str(bytes).unwrap();
                let file = if route.contains("/entries/") {
                    family(raw, &mut ids)
                } else {
                    raw
                };
                (route, file)
            })
            .collect::<Vec<_>>();
        for (old, new) in &ids {
            header = header.replace(old, new);
        }
        writeln!(&mut output, "=== {header}").unwrap();
        for (route, file) in &mut files {
            if *route == "mokly-viewer/index.json" {
                for record in file["screens"].as_array_mut().unwrap() {
                    let old = record["detailId"].as_str().unwrap();
                    record["detailId"] = json!(ids[old]);
                }
            }
            let text = canonical::to_string(file).unwrap();
            let pretty = canonical_view::pretty(&text).unwrap();
            writeln!(&mut output, "--- {route} ---\n{pretty}").unwrap();
        }
    }
    output
}

fn family(mut detail: Value, ids: &mut BTreeMap<String, String>) -> Value {
    let entry = detail.as_object_mut().unwrap();
    let address = entry.remove("entry").unwrap();
    let mut file = json!({
        "kind": address["kind"], "path": address["path"],
        "records": {"instances": [], "slots": [], "ranges": []},
    });
    for field in [
        "controlOrder",
        "controls",
        "identity",
        "propSchema",
        "revision",
        "schemaVersion",
    ] {
        file[field] = entry.remove(field).unwrap();
    }
    let old = entry.remove("detailId").unwrap();
    if let Some(workspace) = entry.get_mut("workspace") {
        for field in ["usedBy", "affected"] {
            file[field] = workspace.as_object_mut().unwrap().remove(field).unwrap();
        }
    }
    for view in entry["views"].as_array().unwrap() {
        if view["usage"]["status"] == "ready" {
            for field in ["instances", "slots", "ranges"] {
                assert_eq!(view["usage"][field], json!([]));
            }
        }
    }
    detail["path"] = address["path"].clone();
    file["entries"] = json!([detail]);
    let new = canonical::detail_id(&file).unwrap();
    file["detailId"] = json!(new);
    ids.insert(old.as_str().unwrap().to_owned(), new);
    file
}
