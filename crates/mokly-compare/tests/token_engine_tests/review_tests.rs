//! Conservative sources and independent owners in token evidence.

use mokly_css::paths;
use mokly_model::evidence::{EvidenceOwner, RuleEvidence, RuleStatus};
use mokly_model::namespace;

use super::{Fixture, entry, page};

#[test]
fn an_ignored_style_or_link_on_either_side_keeps_the_definition_unresolved() {
    let head = r#"<link rel="stylesheet" href="../../tokens.css">"#;
    let body = |source: &str| {
        format!(
            r#"<mokly-ignore id="styles">{source}<i>Ignored</i></mokly-ignore><p class="reader">Text</p>"#
        )
    };
    let style = "<style>.reader{color:var(--x)}</style>";
    let link = r#"<link rel="stylesheet" href="../../readers.css">"#;
    let fixture = Fixture::new(&[
        ("tokens.css", ":root{--x:red}"),
        ("readers.css", ".reader{color:var(--x)}"),
        ("specs/style.page.html", &page(head, &body(style))),
        ("specs/link.page.html", &page(head, &body(""))),
    ]);
    fixture.edit("specs/style.page.html", &page(head, &body("")));
    fixture.edit("specs/link.page.html", &page(head, &body(link)));
    fixture.edit("tokens.css", ":root{--x:blue}");

    let result = fixture.compare().unwrap();
    for path in ["style", "link"] {
        let document = &result
            .entries
            .iter()
            .find(|entry| entry.path == path)
            .unwrap()
            .documents[0];
        assert_eq!(
            document.evidence.rules,
            [RuleEvidence {
                stylesheet: "static/tokens.css".into(),
                selector: ":root".into(),
                owner: EvidenceOwner::Entry,
                status: RuleStatus::Unresolved,
            }],
            "{path}"
        );
    }
    assert_eq!(result.snapshot.changed_entries, ["link", "style"]);
}

#[test]
fn an_unresolved_reader_keeps_the_same_selector_matched_for_the_component_owner() {
    let fixture = Fixture::new(&[
        (
            "mokly.config.json",
            r#"{"stylesheets":[{"match":"**","stylesheets":["tokens.css","readers.css"]}]}"#,
        ),
        ("tokens.css", ":root{--x:red}"),
        (
            "readers.css",
            ".scope { & .control { color:var(--x) } } body { & .control { color:var(--x) } }",
        ),
        (
            "specs/card.component.html",
            "---\ntitle: Card\nelement: ui-card\npropSchema: {type: object, additionalProperties: false, properties: {}}\n---\n<article class=\"scope\"><button class=\"control\">Card</button></article>",
        ),
        (
            "specs/home.screen.html",
            "---\ntitle: Home\n---\n<ui-card></ui-card><div class=\"scope\"><button class=\"control\">Outside Card</button></div>",
        ),
    ]);
    fixture.edit("tokens.css", ":root{--x:blue}");

    let result = fixture.compare().unwrap();
    let stylesheet = namespace::generated(&paths::route("styles", "tokens.css"));
    let expected = [
        RuleEvidence {
            stylesheet: stylesheet.clone(),
            selector: "& .control".into(),
            owner: EvidenceOwner::Component {
                path: "card".into(),
            },
            status: RuleStatus::Matched,
        },
        RuleEvidence {
            stylesheet,
            selector: "& .control".into(),
            owner: EvidenceOwner::Entry,
            status: RuleStatus::Unresolved,
        },
    ];
    for path in ["card", "home"] {
        assert_eq!(entry(&result, path).views[0].rules, expected, "{path}");
    }
    let affected: Vec<_> = result
        .review
        .affected
        .iter()
        .map(|item| {
            (
                item.changed_component_id.as_str(),
                item.consumer.path.as_str(),
            )
        })
        .collect();
    assert_eq!(affected, [("card", "home")]);
}

#[test]
fn linked_imports_supply_readers_and_external_imports_keep_unresolved_evidence() {
    let head = |importing| {
        format!(
            r#"<link rel="stylesheet" href="../../tokens.css"><link rel="stylesheet" href="../../{importing}">"#
        )
    };
    let body = r#"<p class="reader">Text</p>"#;
    let fixture = Fixture::new(&[
        ("tokens.css", ":root{--x:red}"),
        ("local.css", r#"@import "nested/sheet.css";"#),
        ("nested/sheet.css", r#"@import "../readers.css";"#),
        ("readers.css", ".reader{color:var(--x)}"),
        (
            "external.css",
            r#"@import url("https://example.com/readers.css");"#,
        ),
        ("specs/local.page.html", &page(&head("local.css"), body)),
        (
            "specs/external.page.html",
            &page(&head("external.css"), body),
        ),
    ]);
    fixture.edit("tokens.css", ":root{--x:blue}");

    let result = fixture.compare().unwrap();
    for (path, selector, status) in [
        ("local", ".reader", RuleStatus::Matched),
        ("external", ":root", RuleStatus::Unresolved),
    ] {
        let document = &result
            .entries
            .iter()
            .find(|entry| entry.path == path)
            .unwrap()
            .documents[0];
        assert_eq!(
            document.evidence.rules,
            [RuleEvidence {
                stylesheet: "static/tokens.css".into(),
                selector: selector.into(),
                owner: EvidenceOwner::Entry,
                status,
            }],
            "{path}"
        );
    }
    assert_eq!(result.snapshot.changed_entries, ["external", "local"]);
}
