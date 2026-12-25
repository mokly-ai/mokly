//! A declared move compares each file with the file at its own place in the other view.

use mokly_model::review::EntryChangeReason;

use super::engine_support::entry;
use super::moved_screen::{base, declared, frame, matched, relocated};

fn dependencies(paths: &[&str]) -> Vec<EntryChangeReason> {
    paths
        .iter()
        .map(|path| EntryChangeReason::Dependency {
            path: (*path).into(),
        })
        .collect()
}

#[test]
fn a_moved_frame_lists_each_changed_stylesheet_with_its_matching_rules() {
    let page =
        r#"<link rel="stylesheet" href="x.css"><link rel="stylesheet" href="y.css"><p>T</p>"#;
    let result = declared(
        &[
            ("old/f.html", page),
            ("old/x.css", "p{color:red}"),
            ("old/y.css", "p{margin:0}"),
            ("new/f.html", page),
            ("new/x.css", "p{color:blue}"),
            ("new/y.css", "p{margin:9px}"),
        ],
        &frame("old/f.html"),
        &frame("new/f.html"),
    );
    let moved = entry(&result, "new");
    assert_eq!(
        moved.reasons,
        dependencies(&["static/new/x.css", "static/new/y.css"])
    );
    assert_eq!(
        matched(&result),
        [("static/new/x.css", "p"), ("static/new/y.css", "p")]
    );
}

#[test]
fn a_moved_frame_with_equal_images_lists_only_its_changed_image() {
    let page = r#"<img src="a.svg"><img src="b.svg"><img src="c.svg">"#;
    for (bytes, reasons) in [("other", &["static/new/c.svg"][..]), ("last", &[])] {
        let fixture = base(
            &[
                ("old/f.html", page),
                ("old/a.svg", "copy"),
                ("old/b.svg", "copy"),
                ("old/c.svg", "last"),
            ],
            &frame("old/f.html"),
        );
        for path in ["f.html", "a.svg", "b.svg", "c.svg"] {
            fixture.relocate(&format!("old/{path}"), &format!("new/{path}"));
        }
        fixture.edit("new/c.svg", bytes);
        let result = relocated(&fixture, "movedFrom: old\n", &frame("new/f.html"));
        assert_eq!(entry(&result, "new").reasons, dependencies(reasons));
    }
}

#[test]
fn an_edited_frame_compares_the_files_behind_each_address_that_it_keeps() {
    let page = r#"<link rel="stylesheet" href="x.css"><link rel="stylesheet" href="y.css"><p>T</p><img src="a.svg"><img src="b.svg"><img src="c.svg">"#;
    let edited = format!("{page}<b>More</b>");
    let result = declared(
        &[
            ("old/f.html", page),
            ("old/x.css", "p{color:red}"),
            ("old/y.css", "p{margin:0}"),
            ("old/a.svg", "copy"),
            ("old/b.svg", "copy"),
            ("old/c.svg", "one"),
            ("new/f.html", &edited),
            ("new/x.css", "p{color:blue}"),
            ("new/y.css", "p{margin:9px}"),
            ("new/a.svg", "copy"),
            ("new/b.svg", "copy"),
            ("new/c.svg", "two"),
        ],
        &frame("old/f.html"),
        &frame("new/f.html"),
    );
    assert_eq!(
        entry(&result, "new").reasons,
        dependencies(&[
            "static/new/c.svg",
            "static/new/f.html",
            "static/new/x.css",
            "static/new/y.css",
        ])
    );
    assert_eq!(
        matched(&result),
        [("static/new/x.css", "p"), ("static/new/y.css", "p")]
    );
}

#[test]
fn one_stylesheet_that_two_frames_split_lists_the_rules_of_each_new_file() {
    let page = |tag: &str| format!("<link rel=\"stylesheet\" href=\"x.css\"><{tag}>T</{tag}>");
    let [one, two] = ["p", "q"].map(page);
    let result = declared(
        &[
            ("old/one.html", &one),
            ("old/two.html", &two),
            ("old/x.css", "p{color:red}q{color:red}"),
            ("left/one.html", &one),
            ("left/x.css", "p{color:blue}q{color:red}"),
            ("right/two.html", &two),
            ("right/x.css", "p{color:red}q{color:blue}"),
        ],
        &[frame("old/one.html"), frame("old/two.html")].concat(),
        &[frame("left/one.html"), frame("right/two.html")].concat(),
    );
    assert_eq!(
        matched(&result),
        [("static/left/x.css", "p"), ("static/right/x.css", "q")]
    );
}

#[test]
fn a_stylesheet_that_both_views_name_compares_with_the_file_at_its_place() {
    let page = r#"<link rel="stylesheet" href="x.css"><p>T</p>"#;
    let sheet = r#"<link rel="stylesheet" href="../../old/x.css"><q>T</q>"#;
    let view = |folder: &str| [&frame(&format!("{folder}/f.html")), sheet].concat();
    let result = declared(
        &[
            ("old/f.html", page),
            ("old/x.css", "p{color:red}q{color:red}"),
            ("new/f.html", page),
            ("new/x.css", "p{color:blue}q{color:blue}"),
        ],
        &view("old"),
        &view("new"),
    );
    assert_eq!(matched(&result), [("static/new/x.css", "p")]);
}

#[test]
fn an_edited_image_that_a_view_keeps_stays_a_reason_beside_its_moved_copies() {
    let page = |name: &str| format!("<p>{name}</p><img src=\"a.svg\">");
    let [one, two] = ["One", "Two"].map(page);
    let view = |[one, two]: [&str; 2]| {
        format!(
            "{}{}<img src=\"../../kept/a.svg\">",
            frame(&format!("{one}/one.html")),
            frame(&format!("{two}/two.html"))
        )
    };
    let fixture = base(
        &[
            ("kept/one.html", &one),
            ("kept/two.html", &two),
            ("kept/a.svg", "one"),
            ("old/two.html", &two),
            ("old/a.svg", "two"),
            ("new/one.html", &one),
            ("new/a.svg", "one"),
        ],
        &view(["kept", "old"]),
    );
    fixture.edit("kept/a.svg", "two");
    let result = relocated(&fixture, "movedFrom: old\n", &view(["new", "kept"]));
    assert_eq!(
        entry(&result, "new").reasons,
        dependencies(&["static/kept/a.svg"])
    );
}

#[test]
fn an_edited_image_of_a_replaced_frame_stays_a_reason_beside_its_moved_copies() {
    let page = |name: &str| format!("<p>{name}</p><img src=\"a.svg\">");
    let [one, two] = ["One", "Two"].map(page);
    let view = |frames: [&str; 3]| {
        let images = r#"<img src="../../old/a.svg"><img src="../../new/a.svg">"#;
        [&frames.map(frame).concat(), images].concat()
    };
    let fixture = base(
        &[
            ("kept/one.html", &one),
            ("new/one.html", &one),
            ("old/two.html", &two),
            ("kept/two.html", &two),
            ("kept/a.svg", "one"),
            ("new/a.svg", "one"),
            ("old/a.svg", "two"),
            ("kept/before.htm", &page("Before")),
            ("kept/after.htm", &page("After")),
        ],
        &view(["kept/one.html", "old/two.html", "kept/before.htm"]),
    );
    fixture.edit("kept/a.svg", "two");
    let after = view(["new/one.html", "kept/two.html", "kept/after.htm"]);
    let result = relocated(&fixture, "movedFrom: old\n", &after);
    let resources = &entry(&result, "new").views[0].resources;
    assert!(
        resources.iter().any(|row| row.path == "static/kept/a.svg"),
        "{resources:?}"
    );
}

#[test]
fn a_file_at_its_place_never_reads_its_own_path_in_the_base_commit() {
    let page = r#"<link rel="stylesheet" href="x.css"><link rel="stylesheet" href="y.css"><p>T</p><img src="a.svg"><img src="b.svg">"#;
    let fixture = base(
        &[
            ("old/f.html", page),
            ("old/x.css", "p{color:red}"),
            ("old/y.css", "p{color:red}"),
            ("old/a.svg", "one"),
            ("old/b.svg", "one"),
            ("new/f.html", page),
            ("new/x.css/folder.txt", "a folder at the path of a file"),
            ("new/y.css", "p{color:blue}"),
            ("new/a.svg/folder.txt", "a folder at the path of a file"),
            ("new/b.svg", "two"),
        ],
        &frame("old/f.html"),
    );
    for (path, text) in [("new/x.css", "p{color:blue}"), ("new/a.svg", "two")] {
        std::fs::remove_dir_all(fixture.directory.path().join(path)).unwrap();
        fixture.edit(path, text);
    }
    let result = relocated(&fixture, "movedFrom: old\n", &frame("new/f.html"));
    assert_eq!(
        entry(&result, "new").reasons,
        dependencies(&[
            "static/new/a.svg",
            "static/new/b.svg",
            "static/new/x.css",
            "static/new/y.css"
        ])
    );
}
