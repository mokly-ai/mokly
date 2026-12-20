//! Compare token records from the streaming and captured entry points.

use std::collections::BTreeMap;

use mokly_compare::comparison_types::ComparisonResult;
use mokly_model::evidence::{EvidenceOwner, RuleEvidence, RuleStatus};

use super::{BEFORE, Fixture, Progress, Writes, run};

#[test]
fn a_build_pass_and_captured_comparison_keep_the_same_token_evidence() {
    let theme = ":root{--focus:red}.control:focus-visible{outline-color:var(--focus)}";
    let page = BEFORE.replace(
        "<head></head>",
        r#"<head><link rel="stylesheet" href="../../style.css"></head>"#,
    );
    let fixture = Fixture::new(&[
        ("style.css", theme),
        (
            "specs/action.page.html",
            &page.replace(
                "<p>Before</p>",
                r#"<button class="control">Action</button>"#,
            ),
        ),
        ("specs/plain.page.html", &page),
    ]);
    fixture.edit("style.css", &theme.replace("red", "blue"));

    let captured = fixture.compare().unwrap();
    let pass = run(&fixture, &Writes::default(), &Progress::default())
        .unwrap()
        .comparison
        .unwrap();
    let records = |result: &ComparisonResult| {
        result
            .entries
            .iter()
            .map(|entry| {
                (
                    entry.path.clone(),
                    entry.documents[0].evidence.rules.clone(),
                )
            })
            .collect::<BTreeMap<_, _>>()
    };
    let stylesheet = String::from("static/style.css");
    assert_eq!(
        records(&captured),
        BTreeMap::from([
            (
                "action".into(),
                vec![RuleEvidence {
                    stylesheet: stylesheet.clone(),
                    selector: ".control:focus-visible".into(),
                    status: RuleStatus::Matched,
                    owner: EvidenceOwner::Entry,
                }]
            ),
            (
                "plain".into(),
                vec![RuleEvidence {
                    stylesheet,
                    selector: String::new(),
                    status: RuleStatus::Excluded,
                    owner: EvidenceOwner::Entry,
                }]
            ),
        ])
    );
    assert_eq!(records(&pass), records(&captured));
    assert_eq!(pass.snapshot.changed_entries, ["action"]);
}
