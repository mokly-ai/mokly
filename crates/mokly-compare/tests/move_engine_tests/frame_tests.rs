//! A move proves the files that an authored frame, a stylesheet, or a component loads.

use std::collections::BTreeMap;

use mokly_compare::comparison_types::ComparisonResult;
use mokly_model::review::EntryChangeReason;

use super::engine_support::{Fixture, entry};

const TWO_IMAGES: &str = r#"<!doctype html><img src="a.svg"><img src="b.svg">"#;

/// Move the screen `old` to `new` between commits that both hold every file of `files`.
fn moved(files: &[(&str, &str)], before: &str, after: &str) -> ComparisonResult {
    let screen = |body: &str| format!("---\ntitle: Screen\n---\n{body}");
    let mut all = vec![("specs/old.screen.html", screen(before))];
    all.extend(files.iter().map(|(path, text)| (*path, (*text).to_owned())));
    let all: Vec<_> = all
        .iter()
        .map(|(path, text)| (*path, text.as_str()))
        .collect();
    let fixture = Fixture::new(&all);
    fixture.remove("specs/old.screen.html");
    fixture.edit("specs/new.screen.html", &screen(after));
    fixture.compare().unwrap()
}

fn frame(path: &str) -> String {
    format!("<iframe src=\"../../{path}\"></iframe>")
}

#[track_caller]
fn assert_pure_move(result: &ComparisonResult, case: &str) {
    assert_eq!(result.counts.moved, 1, "{case}");
    assert!(result.snapshot.removed_entries.is_empty(), "{case}");
    assert!(entry(result, "new").reasons.is_empty(), "{case}");
}

#[track_caller]
fn assert_no_move(result: &ComparisonResult, case: &str) {
    assert_eq!(result.counts.moved, 0, "{case}");
    assert_eq!(result.snapshot.removed_entries.len(), 1, "{case}");
    assert!(entry(result, "new").previous_path.is_none(), "{case}");
}

#[test]
fn a_moved_frame_compares_each_image_with_the_image_at_the_same_address() {
    for (case, images, pure) in [
        ("equal pairs", ["one", "two", "one", "two"], true),
        ("one image twice", ["one", "one", "one", "one"], true),
        ("other images", ["one", "two", "three", "four"], false),
        ("one other image", ["one", "two", "one", "four"], false),
        ("swapped images", ["one", "two", "two", "one"], false),
    ] {
        let result = moved(
            &[
                ("old/frame.html", TWO_IMAGES),
                ("old/a.svg", images[0]),
                ("old/b.svg", images[1]),
                ("new/frame.html", TWO_IMAGES),
                ("new/a.svg", images[2]),
                ("new/b.svg", images[3]),
            ],
            &frame("old/frame.html"),
            &frame("new/frame.html"),
        );
        if pure {
            assert_pure_move(&result, case);
        } else {
            assert_no_move(&result, case);
        }
    }
}

#[test]
fn a_moved_frame_follows_its_stylesheet_and_its_inner_frames() {
    let frames = r#"<link rel="stylesheet" href="css/x.css"><iframe src="in/f.html"></iframe><iframe src="on/f.html"></iframe>"#;
    let image = r#"<img src="a.svg">"#;
    let style = "p{background:url(a.svg)}q{background:url(b.svg)}";
    for (case, edits, pure) in [
        ("equal files", &[][..], true),
        ("other frame image", &[("new/in/a.svg", "other")], false),
        ("other style image", &[("new/css/b.svg", "other")], false),
        (
            "swapped frame images",
            &[("new/in/a.svg", "two"), ("new/on/a.svg", "one")],
            false,
        ),
    ] {
        let mut files = BTreeMap::new();
        for folder in ["old", "new"] {
            for (path, text) in [
                ("frame.html", frames),
                ("css/x.css", style),
                ("css/a.svg", "style"),
                ("css/b.svg", "style"),
                ("in/f.html", image),
                ("in/a.svg", "one"),
                ("on/f.html", image),
                ("on/a.svg", "two"),
            ] {
                files.insert(format!("{folder}/{path}"), text);
            }
        }
        for (path, text) in edits {
            files.insert((*path).into(), text);
        }
        let files: Vec<_> = files
            .iter()
            .map(|(path, text)| (path.as_str(), *text))
            .collect();
        let result = moved(&files, &frame("old/frame.html"), &frame("new/frame.html"));
        if pure {
            assert_pure_move(&result, case);
        } else {
            assert_no_move(&result, case);
        }
    }
}

#[test]
fn one_shared_file_compares_with_each_file_that_replaces_it() {
    for (case, bytes, pure) in [
        ("equal copies", "x{y:url(a.svg)}", true),
        ("one other copy", "x{y:z}", false),
    ] {
        let page = |name: &str| format!("<p>{name}</p><link rel=\"stylesheet\" href=\"x.css\">");
        let [one, two] = [page("One"), page("Two")];
        let result = moved(
            &[
                ("shared/one.html", &one),
                ("shared/two.html", &two),
                ("shared/x.css", "x{y:url(a.svg)}"),
                ("shared/a.svg", "image"),
                ("left/one.html", &one),
                ("left/x.css", "x{y:url(a.svg)}"),
                ("left/a.svg", "image"),
                ("right/two.html", &two),
                ("right/x.css", bytes),
                ("right/a.svg", "image"),
            ],
            &[frame("shared/one.html"), frame("shared/two.html")].concat(),
            &[frame("left/one.html"), frame("right/two.html")].concat(),
        );
        if pure {
            assert_pure_move(&result, case);
        } else {
            assert_no_move(&result, case);
        }
    }
}

#[test]
fn a_stylesheet_that_names_equal_images_by_other_addresses_stays_a_move() {
    let link = r#"<link rel="stylesheet" href="x.css">"#;
    let copies = r#"<link rel="stylesheet" href="x.css"><img src="a.svg"><img src="../new/a.svg">"#;
    let style = "p{background:url(a.svg)}q{background:url(b.svg)}";
    let exchanged = "p{background:url(b.svg)}q{background:url(a.svg)}";
    for (case, page, styles, images) in [
        (
            "another copy",
            copies,
            ["p{background:url(a.svg)}", "p{background:url(b.svg)}"],
            ["one", "one", "one", "one"],
        ),
        (
            "exchanged names",
            link,
            [style, exchanged],
            ["one", "two", "two", "one"],
        ),
    ] {
        let result = moved(
            &[
                ("old/frame.html", page),
                ("old/x.css", styles[0]),
                ("old/a.svg", images[0]),
                ("old/b.svg", images[1]),
                ("new/frame.html", page),
                ("new/x.css", styles[1]),
                ("new/a.svg", images[2]),
                ("new/b.svg", images[3]),
            ],
            &frame("old/frame.html"),
            &frame("new/frame.html"),
        );
        assert_pure_move(&result, case);
    }
}

#[test]
fn a_declared_move_lists_only_the_edited_rule_of_its_stylesheet() {
    let page = r#"<link rel="stylesheet" href="x.css"><p>One</p><q>Two</q><b>Three</b>"#;
    let style = |color: &str| {
        format!("p{{background:url(a.svg)}}q{{background:url(b.svg)}}b{{color:{color}}}")
    };
    let fixture = Fixture::new(&[
        (
            "specs/old.screen.html",
            &format!("---\ntitle: Screen\n---\n{}", frame("old/frame.html")),
        ),
        ("old/frame.html", page),
        ("old/x.css", &style("red")),
        ("old/a.svg", "one"),
        ("old/b.svg", "one"),
        ("new/frame.html", page),
        ("new/x.css", &style("blue")),
        ("new/a.svg", "one"),
        ("new/b.svg", "one"),
    ]);
    fixture.remove("specs/old.screen.html");
    fixture.edit(
        "specs/new.screen.html",
        &format!(
            "---\ntitle: Screen\nmovedFrom: old\n---\n{}",
            frame("new/frame.html")
        ),
    );
    let result = fixture.compare().unwrap();
    for view in &entry(&result, "new").views {
        let rules: Vec<_> = view
            .rules
            .iter()
            .map(|rule| rule.selector.as_str())
            .collect();
        assert_eq!(rules, ["b"]);
    }
}

#[test]
fn a_declared_move_lists_the_changed_images_of_its_view_and_its_frame() {
    let fixture = Fixture::new(&[
        (
            "specs/old.screen.html",
            &format!(
                "---\ntitle: Screen\n---\n<img src=\"../../old/c.png\">{}",
                frame("old/frame.html")
            ),
        ),
        ("old/frame.html", TWO_IMAGES),
        ("old/a.svg", "one"),
        ("old/b.svg", "two"),
        ("old/c.png", "before"),
        ("new/frame.html", TWO_IMAGES),
        ("new/a.svg", "three"),
        ("new/b.svg", "one"),
        ("new/c.png", "after"),
    ]);
    fixture.remove("specs/old.screen.html");
    fixture.edit(
        "specs/new.screen.html",
        &format!(
            "---\ntitle: Screen\nmovedFrom: old\n---\n<img src=\"../../new/c.png\">{}",
            frame("new/frame.html")
        ),
    );
    let result = fixture.compare().unwrap();
    assert_eq!(
        entry(&result, "new").reasons,
        ["static/new/a.svg", "static/new/b.svg", "static/new/c.png"]
            .map(|path| EntryChangeReason::Dependency { path: path.into() })
    );
}

#[test]
fn a_moved_screen_stays_a_move_only_when_a_component_loads_equal_files() {
    let component = |folder: &str| {
        format!(
            "---\ntitle: Card\nelement: ui-card\npropSchema: {{type: object, additionalProperties: false, properties: {{}}}}\n---\n<img src=\"../../{folder}/a.svg\"><img src=\"../../{folder}/b.svg\">"
        )
    };
    for (case, last, removed, moves) in [
        ("equal files", "one", &[][..], 1),
        ("equal files alone", "one", &["old/a.svg", "old/b.svg"], 1),
        ("one other file", "two", &[], 0),
    ] {
        let fixture = Fixture::new(&[
            (
                "specs/old.screen.html",
                "---\ntitle: Screen\n---\n<ui-card></ui-card>",
            ),
            ("specs/card.component.html", &component("old")),
            ("old/a.svg", "one"),
            ("old/b.svg", "one"),
            ("new/a.svg", "one"),
            ("new/b.svg", last),
        ]);
        fixture.relocate("specs/old.screen.html", "specs/new.screen.html");
        fixture.edit("specs/card.component.html", &component("new"));
        for path in removed {
            fixture.remove(path);
        }
        let result = fixture.compare().unwrap();
        assert_eq!(result.counts.moved, moves, "{case}");
    }
}
