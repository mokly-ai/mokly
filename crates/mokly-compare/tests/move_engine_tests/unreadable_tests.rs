//! A base file that Git cannot read proves neither equality nor a change.

use std::process::Command;

use mokly_model::review::EntryChangeReason;

use super::engine_support::{Fixture, entry};
use super::moved_screen::{assert_no_move, assert_pure_move, base, frame, relocated};

fn break_filter(fixture: &Fixture) {
    for (name, value) in [
        ("filter.broken.smudge", "sh -c 'exit 42'"),
        ("filter.broken.required", "true"),
    ] {
        let status = Command::new("git")
            .current_dir(fixture.directory.path())
            .args(["config", name, value])
            .status()
            .unwrap();
        assert!(status.success());
    }
}

#[test]
fn a_moved_frame_never_proves_equality_from_images_it_cannot_read() {
    let images = r#"<img src="a.svg"><img src="b.svg"><img src="c.svg">"#;
    for (attributes, b) in [
        ("old/*.svg filter=broken\n", "four"),
        ("old/a.svg filter=broken\n", "two"),
    ] {
        let fixture = base(
            &[
                (".gitattributes", attributes),
                ("old/frame.html", images),
                ("old/a.svg", "one"),
                ("old/b.svg", "two"),
                ("old/c.svg", "two"),
                ("new/frame.html", images),
                ("new/a.svg", "three"),
                ("new/b.svg", b),
                ("new/c.svg", b),
            ],
            &frame("old/frame.html"),
        );
        break_filter(&fixture);
        let result = relocated(&fixture, "", &frame("new/frame.html"));
        assert_no_move(&result, attributes);
        let result = relocated(&fixture, "movedFrom: old\n", &frame("new/frame.html"));
        let unread = EntryChangeReason::Dependency {
            path: "static/new/a.svg".into(),
        };
        assert!(
            !entry(&result, "new").reasons.contains(&unread),
            "{attributes}"
        );
    }
}

#[test]
fn an_unreadable_file_that_is_the_only_one_of_its_kind_keeps_the_move() {
    let image = r#"<img src="a.svg">"#;
    let fixture = base(
        &[
            (".gitattributes", "old/a.svg filter=broken\n"),
            ("old/frame.html", image),
            ("old/a.svg", "one"),
            ("new/frame.html", image),
            ("new/a.svg", "one"),
        ],
        &frame("old/frame.html"),
    );
    break_filter(&fixture);
    let result = relocated(&fixture, "", &frame("new/frame.html"));
    assert_pure_move(&result, "only image");
}
