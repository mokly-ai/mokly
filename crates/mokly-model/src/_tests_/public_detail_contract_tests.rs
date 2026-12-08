//! Public detail fields retain their values through the decoded reader API.

use serde_json::{Value, json};

use crate::axes::{ColorScheme, Viewport};
use crate::detail_usage_read::UsageRead;
use crate::evidence::ViewEvidence;
use crate::public_detail_file::DetailFileWorkspace;
use crate::read_contract::ContractViolation;
use crate::readers::detail;
use crate::review::{ReviewEntryAddress, ReviewState};
use crate::wire_props::{ComponentWireValue, NumberTag};

use super::public_contract_tests::expect_contract;

fn screen_detail() -> Value {
    json!({"schemaVersion":5,"kind":"screen","path":"home","propSchema":{"type":"object","additionalProperties":false},"controls":{},"controlOrder":[],"identity":{"id":"a".repeat(64),"title":"Mokly"},
        "detailId":"c".repeat(64),"revision":0,"records":{"instances":[],"slots":[],"ranges":[]},"usedBy":[],"affected":[],
        "entries":[{"path":"home","props":{},"details":{"description":"","relatedDocs":[]},
            "views":[{"viewport":"mobile","colorScheme":"light","documentKey":"c".repeat(64),"usage":{"status":"ready","instances":[],"slots":[],"ranges":[]},
                "state":"unchanged","ignoredIds":[],"resourceEvidence":{"rules":[],"resources":[]}}],
            "workspace":{"comparisonEligible":false,"relatedComponents":[],"inputChanges":[]}}]})
}

#[test]
fn detail_views_usage_evidence_and_workspace_round_trip() {
    let value = screen_detail();
    let read = detail(&value.to_string()).unwrap();
    let decoded = read.entries().next().unwrap();
    assert_eq!(decoded.props(), Some(&Default::default()));
    let views: Vec<_> = decoded.views().collect();
    assert_eq!(views.len(), 1);
    let view = views[0];
    assert_eq!(
        (view.viewport(), view.color_scheme(), view.document_key()),
        (
            Viewport::Mobile,
            ColorScheme::Light,
            "c".repeat(64).as_str()
        )
    );
    assert_eq!(
        view.usage(),
        UsageRead::Ready {
            instances: vec![],
            slots: vec![],
            ranges: vec![],
        }
    );
    assert_eq!(view.state(), Some(ReviewState::Unchanged));
    assert_eq!(view.ignored_ids(), Some(&[][..]));
    assert_eq!(
        view.resource_evidence(),
        Some(&ViewEvidence {
            rules: vec![],
            resources: vec![],
        })
    );
    assert!(!view.same_document());
    assert_eq!(
        decoded.workspace(),
        Some(&DetailFileWorkspace {
            comparison_eligible: false,
            related_components: vec![],
            input_changes: vec![],
        })
    );
    assert_eq!(
        (decoded.used_by(), decoded.affected()),
        (Some(&[][..]), Some(&[][..]))
    );
    let mut page = value.clone();
    page["kind"] = json!("page");
    page["entries"][0]["views"] = json!([]);
    page["entries"][0]
        .as_object_mut()
        .unwrap()
        .remove("workspace");
    page["entries"][0].as_object_mut().unwrap().remove("props");
    for field in [
        "controlOrder",
        "propSchema",
        "controls",
        "usedBy",
        "affected",
    ] {
        page.as_object_mut().unwrap().remove(field);
    }
    page["entries"][0]["documentKey"] = json!("a".repeat(64));
    page["entries"][0]["resourceEvidence"] = json!({"rules":[],"resources":[]});
    let page = detail(&page.to_string()).unwrap();
    let page = page.entries().next().unwrap();
    assert_eq!(page.document_key(), Some("a".repeat(64).as_str()));
    assert_eq!(
        page.resource_evidence(),
        Some(&ViewEvidence {
            rules: vec![],
            resources: vec![],
        })
    );
    for kind in ["page", "document", "use-case"] {
        let mut invalid = value.clone();
        invalid["kind"] = json!(kind);
        expect_contract(detail(&invalid.to_string()), ContractViolation::DetailKind);
        invalid["entries"][0]["views"] = json!([]);
        expect_contract(detail(&invalid.to_string()), ContractViolation::DetailKind);
    }
    let mut invalid = value.clone();
    invalid["entries"][0]["resourceEvidence"] = json!({"rules":[],"resources":[]});
    expect_contract(
        detail(&invalid.to_string()),
        ContractViolation::DetailEvidence,
    );
}

#[test]
fn view_states_and_the_base_address_travel_with_ready_evidence() {
    let value = screen_detail();
    let mut before = value.clone();
    before["entries"][0]["before"] =
        json!({"path":"Home","title":"Home","props":{"value":["number","1"]}});
    let decoded = detail(&before.to_string()).unwrap();
    assert_eq!(
        decoded.entries().next().unwrap().before(),
        Some(&ReviewEntryAddress {
            path: "Home".into(),
            title: "Home".into(),
            props: Some(
                [(
                    "value".into(),
                    ComponentWireValue::Number(NumberTag::Value, "1".into())
                )]
                .into()
            ),
            supplied_slots: None,
        })
    );
    let mut cases = Vec::new();
    for field in ["state", "ignoredIds", "resourceEvidence"] {
        let mut invalid = value.clone();
        invalid["entries"][0]["views"][0]
            .as_object_mut()
            .unwrap()
            .remove(field);
        cases.push(invalid);
    }
    for ids in [json!(["b", "a"]), json!(["a", "a"]), json!(["Bad"])] {
        let mut invalid = value.clone();
        invalid["entries"][0]["views"][0]["ignoredIds"] = ids;
        cases.push(invalid);
    }
    let mut invalid = before.clone();
    invalid["entries"][0]["before"]["suppliedSlots"] = json!([]);
    cases.push(invalid);
    let mut invalid = before.clone();
    invalid["entries"][0]["before"]["path"] = json!("../home");
    cases.push(invalid);
    let mut invalid = before;
    invalid.as_object_mut().unwrap().remove("revision");
    invalid["snapshotId"] = json!("d".repeat(64));
    cases.push(invalid);
    for invalid in cases {
        expect_contract(
            detail(&invalid.to_string()),
            ContractViolation::DetailComparison,
        );
    }
}

#[test]
fn usage_props_must_decode_as_canonical_plain_data() {
    let mut value = screen_detail();
    value["entries"][0]["views"][0]["usage"]["instances"] = json!([0]);
    value["records"]["instances"] = json!([{"id":"button", "componentId":"button",
        "owner":{"kind":"entry"},"props":{"value":["number","1.0"]}}]);
    expect_contract(detail(&value.to_string()), ContractViolation::UsageProps);
    value["records"]["instances"][0]["props"]["value"] = json!(["number", "1"]);
    assert!(detail(&value.to_string()).is_ok());
}
