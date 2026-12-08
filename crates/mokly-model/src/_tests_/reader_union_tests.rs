//! Known fields cannot move between variants in either public reader mode.

use serde_json::{Value, json};

use crate::readers::reader_fixtures;
use crate::readers::{self, ReadError};

#[test]
fn index_modes_reject_fields_from_other_record_variants() {
    for (pointer, field) in [
        ("/tree/2", "title"),
        ("/tree/2", "index"),
        ("/screens/0/changes", "included"),
        ("/screens/0/changes", "kind"),
        ("/screens/0/views/0/comparison", "eligible"),
        ("/screens/0/views/0/comparison", "kind"),
        ("/screens/0", "slots"),
        ("/components/0", "address"),
        ("/pages/0", "views"),
        ("/documents/0", "props"),
        ("/useCases/0", "documentKey"),
        ("/removedEntries/0/entry", "slots"),
    ] {
        for supplied in [Value::Null, json!([])] {
            let mut value = reader_fixtures::index();
            if pointer.ends_with("changes") || pointer.ends_with("comparison") {
                *value.pointer_mut(pointer).unwrap() = json!({"status":"pending"});
            }
            value.pointer_mut(pointer).unwrap()[field] = supplied;
            for result in [
                readers::index(&value.to_string()),
                readers::index_lenient(&value.to_string()),
            ] {
                assert!(
                    matches!(
                        result,
                        Err(ReadError::Invalid {
                            boundary: "catalogue index",
                            ..
                        })
                    ),
                    "{pointer}/{field}: {result:?}"
                );
            }
        }
    }
}

#[test]
fn detail_modes_reject_fields_from_other_record_variants() {
    for (pointer, field) in [
        ("/controls/label", "minimum"),
        ("/controls/disabled", "maxLength"),
        ("/controls/count", "options"),
        ("/controls/tone", "step"),
        ("/entries/0/views/0/usage", "ranges"),
        ("/records/instances/0/owner", "instance"),
        ("/records/slots/1/owner", "instance"),
        ("/records/ranges/0/target", "slot"),
        ("/records/ranges/1/target", "instance"),
        (
            "/entries/0/views/0/resourceEvidence/resources/0/owner",
            "path",
        ),
        ("/entries/0/reasons/0", "screenPath"),
        ("/entries/0/reasons/1", "path"),
    ] {
        for supplied in [Value::Null, json!([])] {
            let mut value = reader_fixtures::detail(if pointer.starts_with("/controls/") {
                "components/action"
            } else {
                "product/browse/home"
            });
            if pointer == "/entries/0/views/0/usage" {
                *value.pointer_mut(pointer).unwrap() = json!({"status":"pending"});
            }
            value.pointer_mut(pointer).unwrap()[field] = supplied;
            for result in [
                readers::detail(&value.to_string()),
                readers::detail_lenient(&value.to_string()),
            ] {
                assert!(
                    matches!(
                        result,
                        Err(ReadError::Invalid {
                            boundary: "entry detail",
                            ..
                        })
                    ),
                    "{pointer}/{field}: {result:?}"
                );
            }
        }
    }
    for field in ["instance", "slot"] {
        for supplied in [Value::Null, json!([])] {
            let mut value = reader_fixtures::detail("components/action");
            value["records"]["ranges"][0]["target"][field] = supplied;
            for result in [
                readers::detail(&value.to_string()),
                readers::detail_lenient(&value.to_string()),
            ] {
                assert!(
                    matches!(
                        result,
                        Err(ReadError::Invalid {
                            boundary: "entry detail",
                            ..
                        })
                    ),
                    "root target {field}: {result:?}"
                );
            }
        }
    }
    let mut page = reader_fixtures::detail("guide");
    page["entries"][0]["resourceEvidence"]["rules"][0]["owner"]["path"] = Value::Null;
    assert!(matches!(
        readers::detail_lenient(&page.to_string()),
        Err(ReadError::Invalid { .. })
    ));
}

#[test]
fn lenient_readers_reject_unknown_record_discriminants() {
    for pointer in [
        "/tree/0/kind",
        "/removedEntries/0/preview/kind",
        "/screens/0/kind",
        "/screens/0/changes/status",
        "/screens/0/views/0/comparison/status",
    ] {
        let mut value = reader_fixtures::index();
        *value.pointer_mut(pointer).unwrap() = json!("later");
        assert!(
            matches!(
                readers::index_lenient(&value.to_string()),
                Err(ReadError::Invalid { .. })
            ),
            "{pointer}"
        );
    }
    for pointer in [
        "/controls/label/kind",
        "/entries/0/views/0/usage/status",
        "/records/instances/0/owner/kind",
        "/records/ranges/0/target/kind",
        "/entries/0/views/0/resourceEvidence/rules/0/owner/kind",
        "/entries/0/reasons/0/kind",
    ] {
        let mut value = reader_fixtures::detail(if pointer.starts_with("/controls/") {
            "components/action"
        } else {
            "product/browse/home"
        });
        *value.pointer_mut(pointer).unwrap() = json!("later");
        assert!(
            matches!(
                readers::detail_lenient(&value.to_string()),
                Err(ReadError::Invalid { .. })
            ),
            "{pointer}"
        );
    }
}
