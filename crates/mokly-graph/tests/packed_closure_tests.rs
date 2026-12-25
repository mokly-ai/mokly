//! Comparison capture preserves every closure record and list order.

use std::collections::BTreeSet;

use mokly_catalogue::diagnostic::{Warning, WarningSubject};
use mokly_graph::closure::Closure;
use mokly_graph::packed_closure::PackedClosure;
use mokly_graph::resource_reach::{ReachedResource, ResourceReach};
use mokly_model::evidence::EvidenceOwner;
use mokly_model::fixed;
use mokly_model::message_text::MessageText;

#[test]
fn packed_closures_restore_exact_resources_and_evidence_order() {
    let component = EvidenceOwner::Component {
        path: "components/card".into(),
    };
    let before = Closure {
        warnings: vec![Warning {
            code: "capture-test-closure",
            subject: WarningSubject::Route("home/index.html".into()),
            message: MessageText::from(fixed!("closure diagnostic")),
        }],
        files: ["assets/image.svg".into(), "assets/main.css".into()].into(),
        edges: [
            (
                "assets/main.css".into(),
                vec!["assets/image.svg".into(), "assets/font.woff2".into()],
            ),
            ("assets/image.svg".into(), vec![]),
        ]
        .into(),
        evidence: vec![
            ReachedResource {
                path: "assets/main.css".into(),
                owner: EvidenceOwner::Entry,
                ignores: [].into(),
            },
            ReachedResource {
                path: "assets/image.svg".into(),
                owner: component.clone(),
                ignores: ["clock".into(), "notice".into()].into(),
            },
        ],
        hints: vec![ReachedResource {
            path: "assets/next.png".into(),
            owner: EvidenceOwner::Entry,
            ignores: ["clock".into()].into(),
        }],
        references: vec![
            ResourceReach {
                path: "assets/main.css".into(),
                owner: EvidenceOwner::Entry,
                instance_key: None,
                ignores: [].into(),
                source: "home/index.html".into(),
                url: "../assets/main.css".into(),
            },
            ResourceReach {
                path: "assets/image.svg".into(),
                owner: component,
                instance_key: Some("card-1".into()),
                ignores: ["clock".into()].into(),
                source: "assets/main.css".into(),
                url: "./image.svg".into(),
            },
        ],
    };
    let packed = PackedClosure::pack(before.clone()).unwrap();
    let Closure {
        warnings,
        files,
        edges,
        evidence,
        hints,
        references,
    } = packed.unpack().unwrap();

    assert_eq!(files, before.files);
    assert_eq!(edges, before.edges);
    assert_eq!(evidence, before.evidence);
    assert_eq!(hints, before.hints);
    assert_eq!(
        reference_fields(&references),
        reference_fields(&before.references)
    );
    assert_eq!(warnings, before.warnings);
}

type ReferenceFields<'a> = (
    &'a str,
    &'a EvidenceOwner,
    Option<&'a str>,
    &'a BTreeSet<String>,
    &'a str,
    &'a str,
);

fn reference_fields(references: &[ResourceReach]) -> Vec<ReferenceFields<'_>> {
    references
        .iter()
        .map(|record| {
            (
                record.path.as_str(),
                &record.owner,
                record.instance_key.as_deref(),
                &record.ignores,
                record.source.as_str(),
                record.url.as_str(),
            )
        })
        .collect()
}
