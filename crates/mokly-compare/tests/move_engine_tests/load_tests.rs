//! Each written reference of a declared move compares on its own.

use mokly_model::evidence::{EvidenceOwner, ResourceEvidence};
use mokly_model::review::EntryChangeReason;

use super::engine_support::entry;
use super::moved_screen::{base, frame, matched, relocated};

fn dependency(path: &str) -> EntryChangeReason {
    EntryChangeReason::Dependency { path: path.into() }
}

/// A component that shows `body` only where a view turns it on.
fn card(declaration: &str, body: &str) -> String {
    format!(
        "---\ntitle: Card\nelement: ui-card\n{declaration}propSchema: {{type: object, additionalProperties: false, required: [on], properties: {{on: {{type: boolean}}}}}}\nprops: {{on: false}}\n---\n{body}"
    )
}

#[test]
fn a_linked_stylesheet_at_its_place_never_reads_its_own_path_in_the_base_commit() {
    let page = r#"<a href="x.css">First</a><a href="y.css">Second</a>"#;
    let fixture = base(
        &[
            ("old/f.html", page),
            ("old/x.css", "p{color:red}"),
            ("old/y.css", "p{color:red}"),
            ("new/f.html", page),
            ("new/x.css/folder.txt", "a folder at the path of a file"),
            ("new/y.css", "p{color:blue}"),
        ],
        &frame("old/f.html"),
    );
    std::fs::remove_dir_all(fixture.directory.path().join("new/x.css")).unwrap();
    fixture.edit("new/x.css", "p{color:blue}");
    let result = relocated(&fixture, "movedFrom: old\n", &frame("new/f.html"));
    assert_eq!(result.counts.moved, 1);
    assert_eq!(entry(&result, "new").reasons, []);
}

#[test]
fn a_token_stylesheet_that_leaves_a_srcdoc_keeps_the_alias_of_the_base_parent() {
    let link = r#"<link rel="stylesheet" href="tokens.css">"#;
    let fixture = base(
        &[
            (
                "f.html",
                &format!(
                    "<style>.alias{{--alias:var(--token)}}</style><p class=\"alias\">T</p><iframe srcdoc='{link}<p>S</p>'></iframe>"
                ),
            ),
            ("tokens.css", ":root{--token:red}"),
        ],
        &frame("f.html"),
    );
    fixture.edit(
        "f.html",
        &format!(
            "{link}<style>.reader{{color:var(--alias)}}</style><p class=\"reader\">T</p><iframe srcdoc='<p>S</p>'></iframe>"
        ),
    );
    fixture.edit("tokens.css", ":root{--token:blue}");
    let result = relocated(&fixture, "movedFrom: old\n", &frame("f.html"));
    assert_eq!(matched(&result), [("static/tokens.css", ".reader")]);
}

#[test]
fn a_removed_load_lists_the_changed_rules_beside_two_imports_with_equal_copies() {
    let link = |sheet: &str| format!("<link rel=\"stylesheet\" href=\"../../{sheet}\">");
    let [first, second, third] =
        ["first", "second", "third"].map(|name| format!("@import \"x.css\"; /* {name} */"));
    let card = card("", &link("kept/x.css").replace(">", " mokly-if=\"$on\">"));
    let removed_frame = frame("kept/before.htm");
    for (case, removed, rules) in [
        (
            "link",
            link("kept/x.css"),
            &[("static/kept/x.css", "p")][..],
        ),
        (
            "import",
            link("kept/three.css"),
            &[("static/kept/x.css", "p")],
        ),
        (
            "component",
            r#"<ui-card on="true"></ui-card>"#.to_owned(),
            &[("static/kept/x.css", "p")],
        ),
        ("frame without an element of the rule", removed_frame, &[]),
    ] {
        let fixture = base(
            &[
                ("specs/card.component.html", &card),
                (
                    "kept/before.htm",
                    r#"<link rel="stylesheet" href="x.css"><q>T</q>"#,
                ),
                ("kept/one.css", &first),
                ("new/one.css", &first),
                ("old/two.css", &second),
                ("kept/two.css", &second),
                ("kept/three.css", &third),
                ("kept/x.css", "p{color:red}"),
                ("new/x.css", "p{color:red}"),
                ("old/x.css", "p{color:blue}"),
                ("a.svg", "one"),
            ],
            &[
                &link("kept/one.css"),
                &link("old/two.css"),
                &removed,
                r#"<p>T</p><img src="../../a.svg">"#,
            ]
            .concat(),
        );
        fixture.edit("kept/x.css", "p{color:blue}");
        fixture.edit("a.svg", "two");
        let after = [
            &link("new/one.css"),
            &link("kept/two.css"),
            r#"<p>T</p><img src="../../a.svg">"#,
        ]
        .concat();
        let result = relocated(&fixture, "movedFrom: old\n", &after);
        assert_eq!(matched(&result), rules, "{case}");
    }
}

/// Two equal images behind one frame, so only their addresses pair them with their copies.
const COPIES: [(&str, &str); 6] = [
    ("old/f.html", r#"<img src="a.svg"><img src="b.svg">"#),
    ("old/a.svg", "one"),
    ("old/b.svg", "one"),
    ("new/f.html", r#"<img src="a.svg"><img src="b.svg">"#),
    ("new/a.svg", "two"),
    ("new/b.svg", "two"),
];

#[test]
fn a_moved_image_covers_each_address_that_names_its_copy() {
    let view = |frame_path: &str, images: &[&str]| -> String {
        let images = images.iter().chain(&["c.svg"]);
        let images: String = images
            .map(|path| format!("<img src=\"../../{path}\">"))
            .collect();
        frame(frame_path) + &images
    };
    let fixture = base(
        &[&COPIES[..], &[("c.svg", "one")]].concat(),
        &view("old/f.html", &["old/a.svg"]),
    );
    for path in ["new/a.svg", "new/b.svg"] {
        fixture.edit(path, "one");
    }
    fixture.edit("c.svg", "two");
    let after = view("new/f.html", &["new/a.svg", "new/./a.svg"]);
    let result = relocated(&fixture, "movedFrom: old\n", &after);
    assert_eq!(
        entry(&result, "new").reasons,
        [dependency("static/c.svg"), EntryChangeReason::Material]
    );
}

#[test]
fn an_edited_image_that_a_component_drops_stays_beside_the_moved_image_of_the_entry() {
    let image = |path: &str| format!("<img src=\"../../{path}\">");
    let component = card("", r#"<img mokly-if="$on" src="../../old/a.svg">"#);
    let files = [
        &COPIES[..],
        &[
            ("specs/card.component.html", component.as_str()),
            ("c.svg", "one"),
        ],
    ]
    .concat();
    let shown = |on: bool| format!("<ui-card on=\"{on}\"></ui-card>");
    let fixture = base(
        &files,
        &[
            frame("old/f.html"),
            image("old/a.svg"),
            image("c.svg"),
            shown(true),
        ]
        .concat(),
    );
    fixture.edit("new/a.svg", "one");
    fixture.edit("new/b.svg", "one");
    fixture.edit("old/a.svg", "edited");
    fixture.edit("c.svg", "two");
    let after = [
        frame("new/f.html"),
        image("new/a.svg"),
        image("c.svg"),
        shown(false),
    ]
    .concat();
    let result = relocated(&fixture, "movedFrom: old\n", &after);
    let resource = |path: &str, owner| ResourceEvidence {
        path: path.into(),
        owner,
    };
    let owner = EvidenceOwner::Component {
        path: "card".into(),
    };
    assert_eq!(
        entry(&result, "new").views[0].resources,
        [
            resource("static/c.svg", EvidenceOwner::Entry),
            resource("static/old/a.svg", owner),
        ]
    );
}

#[test]
fn an_edited_image_stays_a_reason_when_only_one_of_its_two_addresses_moves() {
    let hint = r#"<link rel="preload" as="image" href="../old/a.svg">"#;
    let fixture = base(
        &[
            ("old/f.html", r#"<img src="a.svg"><img src="../old/a.svg">"#),
            ("old/a.svg", "one"),
            ("new/f.html", &format!("<img src=\"a.svg\">{hint}")),
            ("new/a.svg", "one"),
        ],
        &frame("old/f.html"),
    );
    fixture.edit("old/a.svg", "two");
    let result = relocated(&fixture, "movedFrom: old\n", &frame("new/f.html"));
    assert_eq!(
        entry(&result, "new").reasons,
        [
            dependency("static/new/f.html"),
            dependency("static/old/a.svg")
        ]
    );
}

#[test]
fn a_moved_component_lists_a_rule_whose_element_only_its_base_frame_holds() {
    let component = |declaration: &str, folder: &str| {
        let body = format!("<iframe mokly-if=\"$on\" src=\"../../{folder}/f.html\"></iframe>");
        card(declaration, &body)
    };
    let page = |tag: &str| {
        format!(
            "<link rel=\"stylesheet\" href=\"x.css\"><link rel=\"stylesheet\" href=\"y.css\"><{tag}>T</{tag}>"
        )
    };
    let view = r#"<ui-card on="true"></ui-card>"#;
    let fixture = base(
        &[
            ("specs/card.component.html", &component("", "old")),
            ("old/f.html", &page("p")),
            ("old/x.css", "p{color:red}"),
            ("old/y.css", "p{color:red}"),
            ("new/f.html", &page("q")),
            ("new/x.css", "q{color:red}"),
            ("new/y.css", "q{color:red}"),
        ],
        view,
    );
    fixture.remove("specs/card.component.html");
    fixture.edit(
        "specs/tile.component.html",
        &component("movedFrom: card\n", "new"),
    );
    let result = relocated(&fixture, "movedFrom: old\n", view);
    assert_eq!(
        matched(&result),
        [
            ("static/new/x.css", "p"),
            ("static/new/x.css", "q"),
            ("static/new/y.css", "p"),
            ("static/new/y.css", "q"),
        ]
    );
}
