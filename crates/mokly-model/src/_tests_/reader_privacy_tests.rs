//! Lenient receivers inspect extensions before discarding unknown fields.

use serde_json::{Value, json};

use crate::detail_usage_read::UsageRead;
use crate::read_contract::ContractViolation;
use crate::readers::reader_fixtures;
use crate::readers::{self, ReadError};
use crate::review::ReviewEntryAddress;
use crate::wire_props::{ComponentWireValue, StringTag};

#[test]
fn lenient_receivers_reject_private_keys_inside_unknown_extensions() {
    for key in [
        "dependencies",
        "sourceFiles",
        "movedFrom",
        "declaredDependencies",
        "ownedDependencies",
        "startOffset",
        "endOffset",
        "styles",
        "resources",
        "manifest",
        "baseline",
        "changedPaths",
        "headDigests",
        "sourceGraph",
        "renderCapability",
        "resolvedDependencies",
        "dependencyEvidence",
        "baselineManifest",
        "sourceMaps",
        "gitCommands",
        "styleOwnership",
        "resourceOwnership",
        "credentials",
        "token",
        "authorization",
        "cookies",
        "usage",
        "resourceEvidence",
    ] {
        let mut value = reader_fixtures::index();
        value["later"] = json!({"nested":[{key:[]}]});
        assert!(
            matches!(
                readers::index_lenient(&value.to_string()),
                Err(ReadError::Contract {
                    boundary: "catalogue index",
                    message: ContractViolation::PrivateField
                })
            ),
            "{key}"
        );
    }
    for pointer in ["/later", "/entries/0/views/0/resourceEvidence/later"] {
        let mut value = reader_fixtures::detail("product/browse/home");
        let (parent, field) = pointer.rsplit_once('/').unwrap();
        value.pointer_mut(parent).unwrap()[field] = json!({"nested":[{"token":"secret"}]});
        assert!(
            matches!(
                readers::detail_lenient(&value.to_string()),
                Err(ReadError::Contract {
                    message: ContractViolation::PrivateField,
                    ..
                })
            ),
            "{pointer}"
        );
    }
    let mut value = reader_fixtures::detail("guide");
    value["resources"] = json!([]);
    assert!(matches!(
        readers::detail_lenient(&value.to_string()),
        Err(ReadError::Contract {
            message: ContractViolation::PrivateField,
            ..
        })
    ));
}

#[test]
fn privacy_preserves_authored_data_names_but_checks_map_record_values() {
    let mut value = reader_fixtures::index();
    value["later"] = json!({"properties":{"token":{"later":1},"constructor":{"later":1}},
        "controls":{"sourcePath":{"later":1}},
        "props":{"token":"secret","sourcePath":"../data"},
        "before":{"cookies":[],"path":"/data"},"after":{"resources":[],"path":"C:data"}});
    let read = readers::index_lenient(&value.to_string()).unwrap();
    let mut expected = value.clone();
    expected.as_object_mut().unwrap().remove("later");
    assert_eq!(serde_json::to_value(read).unwrap(), expected);
    for map in ["properties", "controls"] {
        let mut invalid = value.clone();
        invalid["later"][map]["token"] = json!({"token":"secret"});
        assert!(
            matches!(
                readers::index_lenient(&invalid.to_string()),
                Err(ReadError::Contract {
                    message: ContractViolation::PrivateField,
                    ..
                })
            ),
            "{map}"
        );
    }
    let detail = reader_fixtures::detail("product/browse/home");
    let decoded = readers::detail_lenient(&detail.to_string()).unwrap();
    let home = decoded.entries().next().unwrap();
    assert_eq!(
        home.before(),
        Some(&ReviewEntryAddress {
            path: "product/browse/home".into(),
            title: "Home".into(),
            props: Some(Default::default()),
            supplied_slots: None,
        })
    );
    let UsageRead::Ready { instances, .. } = home.views().next().unwrap().usage() else {
        panic!("expected decoded usage");
    };
    assert_eq!(
        instances[0].record.props,
        [(
            "label".into(),
            ComponentWireValue::String(StringTag::Value, "Go".into())
        )]
        .into()
    );
}

#[test]
fn lenient_detail_reads_sixty_three_nested_prop_objects() {
    let depth = (0..63).fold(json!(["string", "leaf"]), |value, _| {
        json!(["object", [["nested", value]]])
    });
    let mut detail = reader_fixtures::detail("product/browse/home");
    detail["records"]["instances"][0]["props"]["depth"] = depth.clone();
    let change = &mut detail["entries"][0]["workspace"]["inputChanges"][0];
    change["before"]["depth"] = depth.clone();
    change["after"]["depth"] = depth.clone();
    let read = readers::detail_lenient(&detail.to_string()).unwrap();
    let entry = read.entries().next().unwrap();
    let UsageRead::Ready { instances, .. } = entry.views().next().unwrap().usage() else {
        panic!("expected decoded usage");
    };
    assert_eq!(
        serde_json::to_value(&instances[0].record.props["depth"]).unwrap(),
        depth
    );
    let change = &entry.workspace().unwrap().input_changes[0];
    assert_eq!(
        serde_json::to_value(&change.before["depth"]).unwrap(),
        depth
    );
    assert_eq!(serde_json::to_value(&change.after["depth"]).unwrap(), depth);
}

#[test]
fn lenient_detail_rejects_a_non_data_node_past_depth_128() {
    let mut detail = reader_fixtures::detail("product/browse/home");
    detail["later"] = (0..128).fold(json!(0), |value, _| json!([value]));
    let result = readers::detail_lenient(&detail.to_string());
    assert!(
        matches!(
            result,
            Err(ReadError::Contract {
                boundary: "entry detail",
                message: ContractViolation::PublicDataLimit,
            })
        ),
        "{result:?}"
    );
}

#[test]
fn privacy_rejects_unsafe_unknown_paths_and_preserves_other_extension_values() {
    for path in [
        "",
        "   ",
        "/etc/file",
        "../file",
        "a/../file",
        "a/./file",
        "a//file",
        "a/",
        "a\\file",
        "C:file",
        "a\0file",
    ] {
        for key in ["path", "sourcePath", "laterPath"] {
            let mut value = reader_fixtures::index();
            value["later"] = json!([{key:path}]);
            assert!(
                matches!(
                    readers::index_lenient(&value.to_string()),
                    Err(ReadError::Contract {
                        message: ContractViolation::PublicPath,
                        ..
                    })
                ),
                "{key}: {path:?}"
            );
        }
    }
    let mut value = reader_fixtures::index();
    value["later"] = json!({"path":"specs/space name.html","laterPath":42,"url":"/external"});
    assert_eq!(
        readers::index_lenient(&value.to_string())
            .unwrap()
            .schema_version,
        11
    );
    let mut value = reader_fixtures::detail("guide");
    value["later"] = json!({"sourcePath":"../escape"});
    assert!(matches!(
        readers::detail_lenient(&value.to_string()),
        Err(ReadError::Contract {
            message: ContractViolation::PublicPath,
            ..
        })
    ));
    value["later"] = Value::Null;
    assert_eq!(
        readers::detail_lenient(&value.to_string())
            .unwrap()
            .schema_version(),
        5
    );
}
