//! Token evidence for frames under different owners and for content outside the match tree.

use mokly_compare::comparison_types::ComparisonResult;
use mokly_model::evidence::{EvidenceOwner, RuleStatus};

use super::{Fixture, entry, page};

const CARD: &str = "---\ntitle: Card\nelement: ui-card\npropSchema: {type: object, additionalProperties: false, properties: {}}\n---\n<article class=\"card\"><iframe src=\"../../child.html\"></iframe></article>";
const CHILD: &str = r#"<!doctype html><html><head><link rel="stylesheet" href="tokens.css"><link rel="stylesheet" href="readers.css"></head><body><p class="inside">Embedded</p></body></html>"#;

/// Card frames `child.html`, and Home frames it again outside Card, in either order.
fn frames(home: &str, edit: (&str, &str)) -> ComparisonResult {
    let fixture = Fixture::new(&[
        ("tokens.css", ":root{--x:red}"),
        ("readers.css", ".inside{color:var(--x)}"),
        ("child.html", CHILD),
        ("specs/card.component.html", CARD),
        (
            "specs/home.screen.html",
            &format!("---\ntitle: Home\n---\n{home}"),
        ),
    ]);
    fixture.edit(edit.0, edit.1);
    fixture.compare().unwrap()
}

#[test]
fn a_document_framed_inside_and_outside_a_component_keeps_both_owners_in_either_order() {
    let card = "<ui-card></ui-card>";
    let frame = r#"<iframe src="../../child.html"></iframe>"#;
    let edits = [
        ("tokens.css", ":root{--x:blue}"),
        ("readers.css", ".inside{color:blue}"),
    ];
    for home in [format!("{card}{frame}"), format!("{frame}{card}")] {
        for edit in edits {
            let result = frames(&home, edit);
            let rules = &entry(&result, "home").views[0].rules;
            let owners: Vec<_> = rules
                .iter()
                .filter(|rule| rule.selector == ".inside" && rule.status == RuleStatus::Matched)
                .map(|rule| rule.owner.clone())
                .collect();
            assert_eq!(
                owners,
                [
                    EvidenceOwner::Component {
                        path: "card".into()
                    },
                    EvidenceOwner::Entry,
                ],
                "{home} {edit:?}: {rules:?}"
            );
            assert_eq!(result.snapshot.changed_entries, ["card", "home"], "{home}");
        }
    }
}

#[test]
fn shadow_content_and_external_use_files_keep_the_token_unresolved() {
    let head = r#"<link rel="stylesheet" href="../../tokens.css">"#;
    let shadow = |mode: &str| {
        format!(
            r#"<div><template shadowrootmode="{mode}"><span style="color:var(--x)">Shadow</span></template></div>"#
        )
    };
    let fixture = Fixture::new(&[
        ("tokens.css", ":root{--x:red}"),
        (
            "sprite.svg",
            r#"<svg xmlns="http://www.w3.org/2000/svg"><symbol id="dot"><circle r="4" style="fill:var(--x)"/></symbol></svg>"#,
        ),
        (
            "icons.svg",
            r#"<svg xmlns="http://www.w3.org/2000/svg"><symbol id="dot"><circle r="4" fill="red"/></symbol></svg>"#,
        ),
        (
            "specs/icons.page.html",
            &page(head, r#"<svg><use href="../../icons.svg#dot"></use></svg>"#),
        ),
        ("specs/open.page.html", &page(head, &shadow("open"))),
        ("specs/closed.page.html", &page(head, &shadow("CLOSED"))),
        ("specs/inert.page.html", &page(head, &shadow(""))),
        (
            "specs/sprite.page.html",
            &page(
                head,
                r#"<svg><use href="../../sprite.svg#dot"></use></svg>"#,
            ),
        ),
    ]);
    fixture.edit("tokens.css", ":root{--x:blue}");

    let result = fixture.compare().unwrap();
    for (path, status) in [
        ("open", RuleStatus::Unresolved),
        ("closed", RuleStatus::Unresolved),
        ("sprite", RuleStatus::Unresolved),
        ("inert", RuleStatus::Excluded),
        ("icons", RuleStatus::Excluded),
    ] {
        let document = &result
            .entries
            .iter()
            .find(|entry| entry.path == path)
            .unwrap()
            .documents[0];
        let rules = &document.evidence.rules;
        assert_eq!(rules.len(), 1, "{path}: {rules:?}");
        assert_eq!(rules[0].status, status, "{path}");
        assert_eq!(rules[0].stylesheet, "static/tokens.css", "{path}");
        assert_eq!(rules[0].owner, EvidenceOwner::Entry, "{path}");
        if status == RuleStatus::Unresolved {
            assert_eq!(rules[0].selector, ":root", "{path}");
        }
    }
    assert_eq!(
        result.snapshot.changed_entries,
        ["closed", "open", "sprite"]
    );
}
