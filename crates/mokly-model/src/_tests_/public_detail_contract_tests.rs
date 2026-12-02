//! Public detail fields retain their values through the decoded reader API.

use serde_json::{Value, json};

use crate::axes::{ColorScheme, Viewport};
use crate::evidence::ViewEvidence;
use crate::public_detail::{DetailView, Workspace};
use crate::read_contract::ContractViolation;
use crate::readers::detail;
use crate::review::{ReviewEntryAddress, ReviewState};
use crate::usage::CatalogueUsage;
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
    let decoded = detail(&value.to_string()).unwrap().remove(0);
    assert_eq!(decoded.props, Some(Default::default()));
    assert_eq!(
        decoded.views,
        [DetailView {
            viewport: Viewport::Mobile,
            color_scheme: ColorScheme::Light,
            document_key: "c".repeat(64),
            usage: CatalogueUsage::Ready {
                instances: vec![],
                slots: vec![],
                ranges: vec![],
            },
            state: Some(ReviewState::Unchanged),
            ignored_ids: Some(vec![]),
            resource_evidence: Some(ViewEvidence {
                rules: vec![],
                resources: vec![],
            }),
            same_document: None,
        }]
    );
    assert_eq!(
        decoded.workspace,
        Some(Workspace {
            comparison_eligible: false,
            used_by: Some(vec![]),
            affected: Some(vec![]),
            related_components: vec![],
            input_changes: vec![],
        })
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
    let page = detail(&page.to_string()).unwrap().remove(0);
    assert_eq!(page.document_key, Some("a".repeat(64)));
    assert_eq!(
        page.resource_evidence,
        Some(ViewEvidence {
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
    let decoded = detail(&before.to_string()).unwrap().remove(0);
    assert_eq!(
        decoded.before,
        Some(ReviewEntryAddress {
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
    value["records"]["instances"] = json!([{"key":"a".repeat(64),"id":"button", "componentId":"button",
        "owner":{"kind":"entry"},"order":0,"props":{"value":["number","1.0"]},"propsKey":"b".repeat(64)}]);
    expect_contract(detail(&value.to_string()), ContractViolation::UsageProps);
    value["records"]["instances"][0]["props"]["value"] = json!(["number", "1"]);
    assert!(detail(&value.to_string()).is_ok());
}
