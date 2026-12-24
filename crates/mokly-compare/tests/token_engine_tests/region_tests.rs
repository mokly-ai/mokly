//! An ignore region hides its content from CSS evidence only when both sides hold its id.

use mokly_model::evidence::{EvidenceOwner, RuleEvidence, RuleStatus};

use super::{Fixture, entry};

const STYLES: &str = ".notice{--tone:red} .notice{color:var(--tone)} .notice{margin:1px}";

/// Home holds a notice inside an ignore region, and `styles.css` styles it from outside.
fn home(id: &str, content: &str) -> String {
    format!("---\ntitle: Home\n---\n<mokly-ignore id=\"{id}\">{content}</mokly-ignore>")
}

#[test]
fn a_renamed_ignore_region_supplies_matches_and_readers_like_ordinary_content() {
    let notice = r#"<p class="notice">Hi</p>"#;
    let fixture = Fixture::new(&[
        (
            "mokly.config.json",
            r#"{"stylesheets":[{"match":"**","stylesheets":["styles.css"]}]}"#,
        ),
        ("styles.css", STYLES),
        ("specs/home.screen.html", &home("old", notice)),
    ]);
    let edits = [("--tone:red", "--tone:blue"), ("margin:1px", "margin:2px")];
    for (from, to) in edits {
        fixture.edit("styles.css", &STYLES.replace(from, to));
        for (id, changed, status) in [
            ("old", &[][..], RuleStatus::Excluded),
            ("new", &["home"][..], RuleStatus::Matched),
        ] {
            fixture.edit("specs/home.screen.html", &home(id, notice));
            let result = fixture.compare().unwrap();
            let rules: Vec<_> = entry(&result, "home").views[0]
                .rules
                .iter()
                .map(|rule| rule.status.clone())
                .collect();
            assert_eq!(rules, [status], "{id}: {to}");
            assert_eq!(result.snapshot.changed_entries, changed, "{id}: {to}");
        }
    }
}

#[test]
fn a_style_in_a_renamed_ignore_region_is_read_for_readers() {
    let reader = |selector: &str| {
        format!("<style>{selector}{{color:var(--x)}}</style><p class=\"in\">Hi</p>")
    };
    let fixture = Fixture::new(&[
        (
            "mokly.config.json",
            r#"{"stylesheets":[{"match":"**","stylesheets":["tokens.css"]}]}"#,
        ),
        ("tokens.css", ":root{--x:red}"),
        ("specs/match.screen.html", &home("old", &reader(".in"))),
        ("specs/miss.screen.html", &home("old", &reader(".out"))),
    ]);
    fixture.edit("tokens.css", ":root{--x:blue}");
    fixture.edit("specs/match.screen.html", &home("new", &reader(".in")));
    fixture.edit("specs/miss.screen.html", &home("new", &reader(".out")));

    let result = fixture.compare().unwrap();
    let rules = &entry(&result, "match").views[0].rules;
    let evidence = |selector: &str, status| RuleEvidence {
        stylesheet: rules[0].stylesheet.clone(),
        selector: selector.into(),
        owner: EvidenceOwner::Entry,
        status,
    };
    assert_eq!(*rules, [evidence(".in", RuleStatus::Matched)]);
    assert_eq!(
        entry(&result, "miss").views[0].rules,
        [evidence("", RuleStatus::Excluded)]
    );
    assert_eq!(result.snapshot.changed_entries, ["match"]);
}
