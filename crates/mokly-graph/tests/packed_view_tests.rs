//! Comparison capture preserves the artifact and its standalone usage read.

use mokly_catalogue::diagnostic::{Warning, WarningSubject};
use mokly_graph::cache::Artifact;
use mokly_graph::document_codec::EncodedView;
use mokly_graph::packed_view::PackedView;
use mokly_html::composition::Composed;
use mokly_html::links::Reference;
use mokly_html::tree::{Node, Region, RegionKind};
use mokly_model::usage::{
    CatalogueUsage, ComponentInputOwner, ComponentInstanceRecord, ComponentRangeRecord,
    ComponentRangeTarget, ComponentSlotRecord, ComponentSourceLocation,
};
use mokly_model::wire_props::{
    ArrayTag, BooleanTag, ComponentWireValue, NullTag, NumberTag, ObjectTag, StringTag,
};

const ELEMENT_MAP: &[u8] = br#"{"count":0,"regions":[],"rows":[],"schemaVersion":1,"strings":[],"tagChecksum":2166136261}"#;

#[test]
fn packed_views_restore_exact_artifacts_and_each_usage_state() {
    for usage in [
        CatalogueUsage::Pending,
        CatalogueUsage::Unavailable,
        ready_usage(),
    ] {
        let mut input = artifact(Some(usage));
        input.elements = Some(ELEMENT_MAP.into());
        let encoded = EncodedView::encode(&input).unwrap();
        let before = encoded.restore().unwrap();
        let payload_len = encoded.bytes();
        let packed = PackedView::pack(encoded).unwrap();
        let before_document = before.document.unwrap();
        assert_eq!(packed.usage().unwrap(), Some(before_document.usage.clone()));
        let after = packed
            .restore()
            .expect("restore a kept view with an element map");

        assert_eq!(packed.bytes(), payload_len);
        assert_eq!(after.bytes, before.bytes);
        assert_eq!(after.elements.as_deref(), Some(ELEMENT_MAP));
        assert_eq!(after.content_type, before.content_type);
        assert!(after.fragment.is_none());
        let after_document = after.document.unwrap();
        assert_eq!(after_document.tree, before_document.tree);
        assert_eq!(after_document.usage, before_document.usage);
        assert_eq!(after_document.warnings, before_document.warnings);
        assert_eq!(after_document.resources, before_document.resources);
        assert_eq!(after_document.components, before_document.components);
        assert_eq!(link_fields(&after_document), link_fields(&before_document));
    }
}

#[test]
fn packed_views_restore_artifacts_without_a_composed_document() {
    let encoded = EncodedView::encode(&artifact(None)).unwrap();
    let before = encoded.restore().unwrap();
    let packed = PackedView::pack(encoded).unwrap();
    let after = packed.restore().unwrap();

    assert_eq!(after.content_type, before.content_type);
    assert_eq!(after.bytes, before.bytes);
    assert_eq!(packed.usage().unwrap(), None);
    assert!(after.elements.is_none());
    assert!(after.document.is_none());
    assert!(after.fragment.is_none());
}

fn link_fields(document: &Composed) -> Vec<(&str, &str, Option<&str>)> {
    document
        .links
        .iter()
        .map(|link| {
            (
                link.source_route.as_str(),
                link.target.as_str(),
                link.fragment.as_deref(),
            )
        })
        .collect()
}

fn artifact(usage: Option<CatalogueUsage>) -> Artifact {
    Artifact {
        bytes: b"exact\0raw\xffbytes".to_vec(),
        elements: None,
        content_type: "text/html; charset=utf-8".into(),
        fragment: None,
        document: usage.map(|usage| Composed {
            tree: vec![Node::Region {
                region: Region {
                    id: "r-0".into(),
                    kind: RegionKind::Root {
                        path: "home".into(),
                    },
                },
                children: vec![Node::Text("A retained region".into())],
            }],
            usage,
            warnings: vec![Warning {
                code: "capture-test",
                subject: WarningSubject::Entry("home".into()),
                message: "retained diagnostic".into(),
            }],
            resources: vec!["logo.svg".into(), "main.css".into()],
            components: vec!["card".into(), "badge".into()],
            links: vec![
                Reference {
                    source_route: "home/index.html".into(),
                    target: "card/index.html".into(),
                    fragment: Some("title".into()),
                },
                Reference {
                    source_route: "home/index.html".into(),
                    target: "help/index.html".into(),
                    fragment: None,
                },
            ],
        }),
    }
}

fn ready_usage() -> CatalogueUsage {
    let owner = ComponentInputOwner::Instance {
        instance_key: "card-1".into(),
    };
    CatalogueUsage::Ready {
        instances: vec![
            ComponentInstanceRecord {
                key: "card-1".into(),
                id: "first-card".into(),
                component_id: "card".into(),
                owner: ComponentInputOwner::Entry,
                slot_key: None,
                order: 0,
                props: [
                    ("absent".into(), ComponentWireValue::Null([NullTag::Value])),
                    (
                        "active".into(),
                        ComponentWireValue::Boolean(BooleanTag::Value, true),
                    ),
                    (
                        "offset".into(),
                        ComponentWireValue::Number(NumberTag::Value, "-0".into()),
                    ),
                    (
                        "items".into(),
                        ComponentWireValue::Array(
                            ArrayTag::Value,
                            vec![ComponentWireValue::Object(
                                ObjectTag::Value,
                                vec![(
                                    "name".into(),
                                    ComponentWireValue::String(StringTag::Value, "First".into()),
                                )],
                            )],
                        ),
                    ),
                ]
                .into(),
                props_key: "first-props".into(),
                source: None,
            },
            ComponentInstanceRecord {
                key: "badge-1".into(),
                id: "first-badge".into(),
                component_id: "badge".into(),
                owner: owner.clone(),
                slot_key: Some("card-body".into()),
                order: 2,
                props: Default::default(),
                props_key: "badge-props".into(),
                source: Some(ComponentSourceLocation {
                    path: "card.tsx".into(),
                    line: 10,
                    column: 12,
                }),
            },
        ],
        slots: vec![
            ComponentSlotRecord {
                key: "card-body".into(),
                instance_key: "card-1".into(),
                name: "body".into(),
                owner: ComponentInputOwner::Entry,
                source_slot_key: None,
            },
            ComponentSlotRecord {
                key: "badge-label".into(),
                instance_key: "badge-1".into(),
                name: "label".into(),
                owner,
                source_slot_key: Some("card-body".into()),
            },
        ],
        ranges: vec![
            ComponentRangeRecord {
                id: "r-0".into(),
                target: ComponentRangeTarget::Root,
                parent_id: None,
            },
            ComponentRangeRecord {
                id: "r-1".into(),
                target: ComponentRangeTarget::Instance {
                    instance_key: "card-1".into(),
                },
                parent_id: Some("r-0".into()),
            },
            ComponentRangeRecord {
                id: "r-2".into(),
                target: ComponentRangeTarget::Slot {
                    slot_key: "card-body".into(),
                },
                parent_id: Some("r-1".into()),
            },
        ],
    }
}
