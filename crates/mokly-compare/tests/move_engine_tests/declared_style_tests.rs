//! The stylesheets of a declared move compare at the place that loads them.

use mokly_model::review::EntryChangeReason;

use super::engine_support::entry;
use super::moved_screen::{base, declared, frame, matched, relocated};

#[test]
fn each_changed_import_of_a_moved_stylesheet_lists_its_matching_rules() {
    let page = r#"<link rel="stylesheet" href="x.css"><p>T</p>"#;
    let imports = r#"@import "y.css";@import "z.css";"#;
    let result = declared(
        &[
            ("old/f.html", page),
            ("old/x.css", imports),
            ("old/y.css", "p{color:red}"),
            ("old/z.css", "p{margin:0}"),
            ("new/f.html", page),
            ("new/x.css", imports),
            ("new/y.css", "p{color:blue}"),
            ("new/z.css", "p{margin:9px}"),
        ],
        &frame("old/f.html"),
        &frame("new/f.html"),
    );
    assert_eq!(
        matched(&result),
        [("static/new/y.css", "p"), ("static/new/z.css", "p")]
    );
}

#[test]
fn a_changed_stylesheet_lists_no_rule_whose_image_is_an_equal_copy() {
    let page = r#"<link rel="stylesheet" href="x.css"><link rel="stylesheet" href="y.css"><p>T</p><q>T</q>"#;
    let images = "p{background:url(a.svg)}q{background:url(../old/a.svg)}";
    let result = declared(
        &[
            ("old/f.html", page),
            ("old/x.css", "p{color:red}q{background:url(b.svg)}"),
            ("old/y.css", images),
            ("old/a.svg", "copy"),
            ("old/b.svg", "copy"),
            ("new/f.html", page),
            ("new/x.css", "p{color:blue}q{background:url(b.svg)}"),
            ("new/y.css", images),
            ("new/a.svg", "copy"),
            ("new/b.svg", "copy"),
        ],
        &frame("old/f.html"),
        &frame("new/f.html"),
    );
    assert_eq!(matched(&result), [("static/new/x.css", "p")]);
}

#[test]
fn an_edited_frame_never_compares_a_stylesheet_with_one_that_replaces_another() {
    let page = |sheets: &[&str]| -> String {
        let links: String = sheets
            .iter()
            .map(|sheet| format!("<link rel=\"stylesheet\" href=\"{sheet}\">"))
            .collect();
        format!("{links}<p>T</p>")
    };
    let result = declared(
        &[
            ("old/f.html", &page(&["x.css", "y.css", "z.css"])),
            ("old/x.css", "p{color:red}"),
            ("old/y.css", "p{margin:0}"),
            ("old/z.css", "p{padding:0}"),
            ("new/f.html", &page(&["x.css", "z.css"])),
            ("new/x.css", "p{margin:0}"),
            ("new/z.css", "p{padding:9px}"),
        ],
        &frame("old/f.html"),
        &frame("new/f.html"),
    );
    assert_eq!(matched(&result), [("static/new/z.css", "p")]);
}

#[test]
fn a_stylesheet_at_its_place_never_compares_with_its_own_path_in_the_base_commit() {
    let page = r#"<link rel="stylesheet" href="x.css"><link rel="stylesheet" href="y.css"><p>T</p><img src="a.svg">"#;
    let fixture = base(
        &[
            ("old/f.html", page),
            ("old/x.css", "p{color:red}"),
            ("old/y.css", "p{color:red}"),
            ("old/a.svg", "one"),
            ("new/f.html", page),
            ("new/x.css", "p{color:green}"),
            ("new/y.css", "p{color:green}"),
            ("new/a.svg", "two"),
        ],
        &frame("old/f.html"),
    );
    fixture.edit("new/x.css", "p{color:red}");
    fixture.edit("new/y.css", "p{color:red}");
    let result = relocated(&fixture, "movedFrom: old\n", &frame("new/f.html"));
    assert_eq!(
        entry(&result, "new").reasons,
        [EntryChangeReason::Dependency {
            path: "static/new/a.svg".into()
        }]
    );
}
