//! Token attribution across delivered stylesheets and composed documents.

use std::sync::Arc;

use mokly_compare::moves::Detector;
use mokly_css::parsed_cache::{MemoryParsedCss, ParsedCssCache};
use mokly_model::evidence::{EvidenceOwner, RuleStatus};
use mokly_model::namespace;

#[expect(dead_code, reason = "the shared Git fixture also supports move tests")]
mod engine_support;

use engine_support::{Fixture, entry};

#[path = "token_engine_tests/frame_tests.rs"]
mod frame_tests;
#[path = "token_engine_tests/region_tests.rs"]
mod region_tests;
#[path = "token_engine_tests/review_tests.rs"]
mod review_tests;

fn page(head: &str, body: &str) -> String {
    format!(
        "---\ntitle: Page\n---\n<!doctype html><html><head>{head}</head><body>{body}</body></html>"
    )
}

#[test]
fn a_head_token_keeps_only_the_view_with_an_unchanged_linked_focus_reader() {
    let head = r#"<style>:root{--focus:red}</style><link rel="stylesheet" href="../../focus.css">"#;
    let focused = head.replace("red", "blue");
    let button = r#"<button class="control">Action</button>"#;
    let plain = "<p>Plain text</p>";
    let fixture = Fixture::new(&[
        (
            "focus.css",
            ".control:focus-visible{outline-color:var(--focus)}",
        ),
        ("specs/action.page.html", &page(head, button)),
        ("specs/plain.page.html", &page(head, plain)),
    ]);
    fixture.edit("specs/action.page.html", &page(&focused, button));
    fixture.edit("specs/plain.page.html", &page(&focused, plain));

    let cache = Arc::new(MemoryParsedCss::new(16384));
    let result = fixture
        .compare_with(Arc::new(Detector), cache.clone())
        .unwrap();
    assert_eq!(cache.stats().parses, 3);
    assert_eq!(result.snapshot.changed_entries, ["action"]);
    let action = result
        .entries
        .iter()
        .find(|entry| entry.path == "action")
        .unwrap();
    let document = &action.documents[0];
    let rules = &document.evidence.rules;
    assert_eq!(rules.len(), 1);
    assert_eq!(rules[0].selector, ".control:focus-visible");
    assert_eq!(rules[0].status, RuleStatus::Matched);
    assert_eq!(rules[0].owner, EvidenceOwner::Entry);
    assert_eq!(
        rules[0].stylesheet,
        namespace::generated(document.after_route.as_deref().unwrap())
    );
    let plain = result
        .entries
        .iter()
        .find(|entry| entry.path == "plain")
        .unwrap();
    let rules = &plain.documents[0].evidence.rules;
    assert_eq!(rules.len(), 1);
    assert_eq!(rules[0].status, RuleStatus::Excluded);
}

#[test]
fn a_linked_token_attributes_its_reader_to_the_component_with_own_page_proof() {
    let fixture = Fixture::new(&[
        (
            "mokly.config.json",
            r#"{"stylesheets":[{"match":"**","stylesheets":["tokens.css","card.css"]}]}"#,
        ),
        ("tokens.css", ":root{--surface:red}"),
        ("card.css", ".card{background:var(--surface)}"),
        (
            "specs/card.component.html",
            "---\ntitle: Card\nelement: ui-card\npropSchema: {type: object, additionalProperties: false, properties: {}}\n---\n<article class=\"card\">Card</article>",
        ),
        (
            "specs/home.screen.html",
            "---\ntitle: Home\n---\n<ui-card></ui-card>",
        ),
    ]);
    fixture.edit("tokens.css", ":root{--surface:blue}");

    let result = fixture.compare().unwrap();
    assert_eq!(result.snapshot.changed_entries, ["card"]);
    assert_eq!(result.review.affected[0].consumer.path, "home");
    for path in ["card", "home"] {
        let rules = &entry(&result, path).views[0].rules;
        assert_eq!(rules.len(), 1, "{path}");
        assert_eq!(rules[0].selector, ".card");
        assert_eq!(rules[0].status, RuleStatus::Matched);
        assert_eq!(
            rules[0].owner,
            EvidenceOwner::Component {
                path: "card".into()
            }
        );
    }
}

#[test]
fn a_linked_token_uses_its_embedded_head_reader_without_using_the_host_reader() {
    let fixture = Fixture::new(&[
        (
            "specs/home.page.html",
            &page(
                "<style>.host{color:var(--x)}</style>",
                "<main class=\"host\"><iframe src=\"../../embedded.html\"></iframe></main>",
            ),
        ),
        (
            "embedded.html",
            r#"<!doctype html><html><head><link rel="stylesheet" href="tokens.css"><style>.inside{color:var(--x)}</style></head><body><p class="inside">Embedded</p></body></html>"#,
        ),
        ("tokens.css", ":root{--x:red}"),
    ]);
    fixture.edit("tokens.css", ":root{--x:blue}");

    let result = fixture.compare().unwrap();
    let home = result
        .entries
        .iter()
        .find(|entry| entry.path == "home")
        .unwrap();
    let rules = &home.documents[0].evidence.rules;
    assert_eq!(rules.len(), 1);
    assert_eq!(rules[0].stylesheet, "static/tokens.css");
    assert_eq!(rules[0].selector, ".inside");
    assert_eq!(rules[0].status, RuleStatus::Matched);
}

#[test]
fn body_styles_supply_readers_and_template_styles_keep_conservative_evidence() {
    let head = r#"<link rel="stylesheet" href="../../tokens.css">"#;
    let body = r#"<style>.sample{color:var(--x)}</style><span class="sample">Text</span>"#;
    let shadow = format!("<div><template shadowrootmode=\"open\">{body}</template></div>");
    let fixture = Fixture::new(&[
        ("tokens.css", ":root{--x:red}"),
        ("specs/body.page.html", &page(head, body)),
        ("specs/shadow.page.html", &page(head, &shadow)),
    ]);
    fixture.edit("tokens.css", ":root{--x:blue}");

    let result = fixture.compare().unwrap();
    assert_eq!(result.snapshot.changed_entries, ["body", "shadow"]);
    for (path, selector, status) in [
        ("body", ".sample", RuleStatus::Matched),
        ("shadow", ":root", RuleStatus::Unresolved),
    ] {
        let result = result
            .entries
            .iter()
            .find(|entry| entry.path == path)
            .unwrap();
        let rules = &result.documents[0].evidence.rules;
        assert_eq!(rules.len(), 1, "{path}");
        assert_eq!(rules[0].selector, selector, "{path}");
        assert_eq!(rules[0].status, status, "{path}");
    }
}

#[test]
fn a_token_uses_a_reader_imported_from_the_before_head_style() {
    let link = r#"<link rel="stylesheet" href="../../tokens.css">"#;
    let import = r#"<style>@import "../../readers.css";</style>"#;
    let body = r#"<span class="reader">Text</span>"#;
    let fixture = Fixture::new(&[
        ("tokens.css", ":root{--x:red}"),
        ("readers.css", ".reader{color:var(--x)}"),
        (
            "specs/import.page.html",
            &page(&format!("{link}{import}"), body),
        ),
    ]);
    fixture.edit("specs/import.page.html", &page(link, body));
    fixture.edit("tokens.css", ":root{--x:blue}");

    let result = fixture.compare().unwrap();
    let entry = result
        .entries
        .iter()
        .find(|entry| entry.path == "import")
        .unwrap();
    let rules = &entry.documents[0].evidence.rules;
    let token = rules
        .iter()
        .find(|rule| rule.stylesheet == "static/tokens.css")
        .unwrap();
    assert_eq!(token.selector, ".reader");
    assert_eq!(token.status, RuleStatus::Matched);
}

#[test]
fn unavailable_stylesheets_keep_the_token_change_unresolved() {
    let head = r#"<link rel="stylesheet" href="../../tokens.css"><link rel="stylesheet" href="https://example.com/styles.css">"#;
    let fixture = Fixture::new(&[
        ("tokens.css", ":root{--x:red}"),
        ("specs/home.page.html", &page(head, "<p>Text</p>")),
    ]);
    fixture.edit("tokens.css", ":root{--x:blue}");
    let result = fixture.compare().unwrap();
    assert_eq!(result.snapshot.changed_entries, ["home"]);
    let rules = &result.entries[0].documents[0].evidence.rules;
    assert_eq!(rules.len(), 1);
    assert_eq!(rules[0].stylesheet, "static/tokens.css");
    assert_eq!(rules[0].selector, ":root");
    assert_eq!(rules[0].status, RuleStatus::Unresolved);
}
