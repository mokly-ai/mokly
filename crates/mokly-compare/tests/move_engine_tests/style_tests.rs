//! A stylesheet that moved frames split or merge lists only the rules of its own frame.

use super::moved_screen::{assert_pure_move, base, declared, frame, matched, relocated};

#[test]
fn a_rule_of_one_split_stylesheet_never_matches_in_the_other_frame() {
    let page = |body: &str| format!("<link rel=\"stylesheet\" href=\"x.css\">{body}");
    let [one, two] = [page("<q>One</q>"), page("<p>Two</p>")];
    let result = declared(
        &[
            ("old/one.html", &one),
            ("old/two.html", &two),
            ("old/x.css", "q{color:red}"),
            ("left/one.html", &one),
            ("left/x.css", "q{color:red}"),
            ("right/two.html", &two),
            ("right/x.css", "q{color:blue}"),
        ],
        &[frame("old/one.html"), frame("old/two.html")].concat(),
        &[frame("left/one.html"), frame("right/two.html")].concat(),
    );
    assert!(matched(&result).is_empty());
}

#[test]
fn a_rule_never_matches_in_a_document_that_loads_the_stylesheet_at_another_place() {
    let sheet = |path: &str, body: &str| format!("<link rel=\"stylesheet\" href=\"{path}\">{body}");
    let inner_frame = |path: &str| format!("<iframe src=\"{path}\"></iframe>");
    let outer = [
        inner_frame("inner/frame.html"),
        inner_frame("../new/inner/frame.html"),
    ]
    .concat();
    let inner = sheet("x.css", "<q>Quote</q>");
    let [before, after] =
        ["Before", "After"].map(|text| sheet("../new/inner/x.css", &format!("<p>{text}</p>")));
    let page = |folder: &str| {
        [
            frame(&format!("{folder}/outer.html")),
            frame(&format!("{folder}/other.html")),
        ]
        .concat()
    };
    let result = declared(
        &[
            ("old/outer.html", &outer),
            ("old/inner/frame.html", &inner),
            ("old/inner/x.css", "p{color:red}"),
            ("old/other.html", &before),
            ("new/outer.html", &outer),
            ("new/inner/frame.html", &inner),
            ("new/inner/x.css", "p{color:blue}"),
            ("new/other.html", &after),
        ],
        &page("old"),
        &page("new"),
    );
    assert!(matched(&result).is_empty());
}

#[test]
fn a_changed_import_matches_in_the_frame_that_loads_it() {
    let page = r#"<link rel="stylesheet" href="x.css"><p>Text</p>"#;
    let result = declared(
        &[
            ("old/frame.html", page),
            ("old/x.css", "@import \"y.css\";"),
            ("old/y.css", "p{color:red}"),
            ("new/frame.html", page),
            ("new/x.css", "@import \"y.css\";"),
            ("new/y.css", "p{color:blue}"),
        ],
        &frame("old/frame.html"),
        &frame("new/frame.html"),
    );
    assert_eq!(matched(&result), [("static/new/y.css", "p")]);
}

#[test]
fn an_edited_frame_of_a_moved_component_matches_the_rules_of_each_view() {
    let component = |declaration: &str, folder: &str| {
        format!(
            "---\ntitle: Card\n{declaration}element: ui-card\npropSchema: {{type: object, additionalProperties: false, properties: {{}}}}\n---\n{}",
            frame(&format!("{folder}/frame.html"))
        )
    };
    let page = |body: &str| format!("<link rel=\"stylesheet\" href=\"x.css\">{body}");
    let [text, quote] = ["<p>Text</p>", "<q>Quote</q>"].map(page);
    let rules = ["p{color:red}b{color:red}", "b{color:red}"];
    for ([before, after], [old, new]) in [
        ([&text, &quote], rules),
        ([&quote, &text], [rules[1], rules[0]]),
    ] {
        let view = "<ui-card></ui-card>";
        let fixture = base(
            &[
                ("specs/card.component.html", &component("", "old")),
                ("old/frame.html", before),
                ("old/x.css", old),
                ("new/frame.html", after),
                ("new/x.css", new),
            ],
            view,
        );
        fixture.remove("specs/card.component.html");
        fixture.edit(
            "specs/tile.component.html",
            &component("movedFrom: card\n", "new"),
        );
        let result = relocated(&fixture, "movedFrom: old\n", view);
        assert_eq!(matched(&result), [("static/new/x.css", "p")], "{old}");
    }
}

#[test]
fn a_rule_of_an_inline_frame_never_matches_in_the_view_around_it() {
    let page = |folder: &str| {
        format!(
            "<p>Text</p><iframe srcdoc='<link rel=\"stylesheet\" href=\"../../{folder}/x.css\"><q>Quote</q>'></iframe>"
        )
    };
    let result = declared(
        &[
            ("old/x.css", "p{color:red}"),
            ("new/x.css", "p{color:blue}"),
        ],
        &page("old"),
        &page("new"),
    );
    assert!(matched(&result).is_empty());
}

#[test]
fn a_stylesheet_address_that_two_frames_reuse_gives_a_move_no_reason() {
    let page = r#"<link rel="stylesheet" href="x.css"><p>Text</p>"#;
    let outer = r#"<iframe src="one/f.html"></iframe><iframe src="two/f.html"></iframe>"#;
    let mut files = Vec::new();
    for folder in ["old", "new"] {
        for (inner, image) in [("one", "a"), ("two", "b")] {
            files.push((format!("{folder}/{inner}/f.html"), page.to_owned()));
            files.push((
                format!("{folder}/{inner}/x.css"),
                format!("p{{background:url(../{image}.svg)}}"),
            ));
        }
        files.push((format!("{folder}/outer.html"), outer.to_owned()));
        files.push((format!("{folder}/a.svg"), "copy".into()));
        files.push((format!("{folder}/b.svg"), "copy".into()));
    }
    let files: Vec<_> = files
        .iter()
        .map(|(path, text)| (path.as_str(), text.as_str()))
        .collect();
    for declaration in ["", "movedFrom: old\n"] {
        let fixture = base(&files, &frame("old/outer.html"));
        let result = relocated(&fixture, declaration, &frame("new/outer.html"));
        assert_pure_move(&result, declaration);
    }
}

#[test]
fn a_rule_of_an_authored_frame_never_matches_in_an_inline_frame_beside_it() {
    let page = r#"<link rel="stylesheet" href="x.css"><q>Quote</q>"#;
    let view = |folder: &str| {
        format!(
            "{}<iframe srcdoc='<p>Text</p>'></iframe>",
            frame(&format!("{folder}/frame.html"))
        )
    };
    let result = declared(
        &[
            ("old/frame.html", page),
            ("old/x.css", "p{color:red}"),
            ("new/frame.html", page),
            ("new/x.css", "p{color:blue}"),
        ],
        &view("old"),
        &view("new"),
    );
    assert!(matched(&result).is_empty());
}
