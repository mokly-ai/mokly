//! A speculative hint inside a frame never decides a move that its files do not change.

use super::moved_screen::{
    assert_no_move, assert_pure_move, base, declared, frame, moved, relocated,
};

#[test]
fn a_moved_hint_keeps_the_move_only_when_its_file_is_equal() {
    let hint = |path: &str| format!("<link rel=\"preload\" as=\"style\" href=\"{path}\">");
    let page = |folder: &str| {
        let hints = ["x.css", "a.svg"].map(|file| hint(&format!("../../{folder}/{file}")));
        [frame(&format!("{folder}/frame.html")), hints.concat()].concat()
    };
    for (bytes, pure) in [("same", true), ("other", false)] {
        let style = "p{background:url(a.svg)}";
        let result = moved(
            &[
                ("old/frame.html", &hint("x.css")),
                ("old/x.css", style),
                ("old/a.svg", "same"),
                ("new/frame.html", &hint("x.css")),
                ("new/x.css", style),
                ("new/a.svg", bytes),
            ],
            &page("old"),
            &page("new"),
        );
        if pure {
            assert_pure_move(&result, bytes);
        } else {
            assert_no_move(&result, bytes);
        }
    }
}

#[test]
fn moved_hints_of_equal_copies_keep_the_move() {
    let hint = |path: &str| format!("<link rel=\"preload\" as=\"image\" href=\"{path}\">");
    let page = |folder: &str| {
        let hints = ["a.jpg", "b.jpeg"].map(|file| hint(&format!("../../{folder}/{file}")));
        [frame(&format!("{folder}/frame.html")), hints.concat()].concat()
    };
    let hints = ["a.jpg", "b.jpeg"].map(hint).concat();
    let result = moved(
        &[
            ("old/frame.html", &hints),
            ("old/a.jpg", "photo"),
            ("old/b.jpeg", "photo"),
            ("new/frame.html", &hints),
            ("new/a.jpg", "photo"),
            ("new/b.jpeg", "photo"),
        ],
        &page("old"),
        &page("new"),
    );
    assert_pure_move(&result, "equal copies");
}

#[test]
fn a_hint_inside_a_shared_ignore_region_never_cancels_a_move() {
    let hint = "<link rel=\"preload\" as=\"image\" href=\"image.svg\">";
    let page = format!(
        "<link rel=\"preload\" as=\"image\" href=\"../../image.svg\"><mokly-ignore id=\"a\">{}</mokly-ignore>",
        frame("frame.html")
    );
    let fixture = base(&[("frame.html", hint), ("image.svg", "one")], &page);
    fixture.edit("frame.html", "<p>Other</p>");
    let result = relocated(&fixture, "", &page);
    assert_pure_move(&result, "hidden hint");
}

#[test]
fn a_kept_hint_of_the_view_keeps_the_address_of_its_file() {
    let images = r#"<img src="a.svg"><img src="b.svg">"#;
    let page = |folder: &str| {
        format!(
            "{}<link rel=\"preload\" as=\"image\" href=\"../../old/a.svg\">",
            frame(&format!("{folder}/frame.html"))
        )
    };
    let result = declared(
        &[
            ("old/frame.html", images),
            ("old/a.svg", "one"),
            ("old/b.svg", "one"),
            ("new/frame.html", images),
            ("new/a.svg", "one"),
            ("new/b.svg", "one"),
        ],
        &page("old"),
        &page("new"),
    );
    assert_pure_move(&result, "kept hint");
}
