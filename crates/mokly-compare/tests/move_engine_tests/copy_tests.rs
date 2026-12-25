//! A moved image, hint, or copy compares with the file that takes its place in its frame.

use std::process::Command;

use mokly_model::evidence::{EvidenceOwner, ResourceEvidence};
use mokly_model::review::EntryChangeReason;

use super::engine_support::entry;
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
fn a_hint_never_replaces_the_counterpart_of_a_loaded_file() {
    let hint = r#"<link rel="preload" as="image" href="a.svg">"#;
    let page = |folder: &str, image: &str| {
        format!(
            "{}<img src=\"../../{folder}/{image}\">",
            frame(&format!("{folder}/frame.html"))
        )
    };
    let result = moved(
        &[
            ("old/frame.html", hint),
            ("old/a.svg", "one"),
            ("new/frame.html", hint),
            ("new/a.svg", "one"),
            ("new/b.svg", "one"),
        ],
        &page("old", "a.svg"),
        &page("new", "b.svg"),
    );
    assert_pure_move(&result, "renamed image");
}

#[test]
fn a_view_and_its_frame_load_one_moved_image_beside_an_equal_copy() {
    let images = r#"<img src="a.svg"><img src="b.svg">"#;
    let page = |folder: &str| {
        format!(
            "{}<img src=\"../../{folder}/b.svg\">",
            frame(&format!("{folder}/frame.html"))
        )
    };
    let result = moved(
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
    assert_pure_move(&result, "equal copies");
}

#[test]
fn a_frame_that_loads_a_kept_copy_leaves_the_moved_file_its_counterpart() {
    let images = |folder: &str, frames: &str| {
        format!(
            "{}<img src=\"../../{folder}/a.jpg\"><img src=\"../../{folder}/b.jpeg\"><img src=\"../../shared/a.jpg\">",
            frame(&format!("{frames}/frame.html"))
        )
    };
    let image = r#"<img src="a.jpg">"#;
    let result = moved(
        &[
            ("old/frame.html", image),
            ("old/a.jpg", "photo"),
            ("old/b.jpeg", "photo"),
            ("new/a.jpg", "photo"),
            ("new/b.jpeg", "photo"),
            ("shared/frame.html", image),
            ("shared/a.jpg", "photo"),
        ],
        &images("old", "old"),
        &images("new", "shared"),
    );
    assert_pure_move(&result, "image");
}

#[test]
fn a_split_image_takes_its_equal_copy_as_its_counterpart() {
    let image = |name: &str| format!("<p>{name}</p><img src=\"a.svg\"><img src=\"b.svg\">");
    let [one, two] = ["One", "Two"].map(image);
    let page = |[folder, left, right]: [&str; 3]| {
        format!(
            "{}{}<img src=\"../../{folder}/a.svg\">",
            frame(&format!("{left}/one.html")),
            frame(&format!("{right}/two.html"))
        )
    };
    for (equal, other) in [("left", "right"), ("right", "left")] {
        let result = declared(
            &[
                ("old/one.html", &one),
                ("old/two.html", &two),
                ("old/a.svg", "one"),
                ("old/b.svg", "one"),
                ("left/one.html", &one),
                ("left/b.svg", "one"),
                ("right/two.html", &two),
                ("right/b.svg", "one"),
                (&format!("{equal}/a.svg"), "one"),
                (&format!("{other}/a.svg"), "other"),
            ],
            &page(["old"; 3]),
            &page([equal, "left", "right"]),
        );
        let path = format!("static/{other}/a.svg");
        assert_eq!(
            entry(&result, "new").reasons,
            [EntryChangeReason::Dependency { path }]
        );
    }
}

#[test]
fn an_image_that_both_views_load_stays_its_own_counterpart() {
    let image = r#"<img src="a.svg">"#;
    let page = |folder: &str| {
        format!(
            "{}<img src=\"../../old/a.svg\">",
            frame(&format!("{folder}/frame.html"))
        )
    };
    let result = moved(
        &[
            ("old/frame.html", image),
            ("old/a.svg", "one"),
            ("new/frame.html", image),
            ("new/a.svg", "one"),
        ],
        &page("old"),
        &page("new"),
    );
    assert_pure_move(&result, "kept image");
}

#[test]
fn a_moved_frame_never_proves_equality_from_images_it_cannot_read() {
    let images = r#"<img src="a.svg"><img src="b.svg">"#;
    let fixture = base(
        &[
            (".gitattributes", "old/*.svg filter=broken\n"),
            ("old/frame.html", images),
            ("old/a.svg", "one"),
            ("old/b.svg", "two"),
        ],
        &frame("old/frame.html"),
    );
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
    fixture.edit("new/frame.html", images);
    fixture.edit("new/a.svg", "three");
    fixture.edit("new/b.svg", "four");
    let result = relocated(&fixture, "", &frame("new/frame.html"));
    assert_no_move(&result, "unreadable base images");
    let result = relocated(&fixture, "movedFrom: old\n", &frame("new/frame.html"));
    let paths: Vec<_> = entry(&result, "new").views[0]
        .resources
        .iter()
        .map(|resource| resource.path.as_str())
        .collect();
    assert_eq!(paths, ["static/new/a.svg", "static/new/b.svg"]);
}

#[test]
fn a_split_image_changes_only_the_component_whose_frame_loads_other_bytes() {
    let component = |name: &str, path: &str| {
        format!(
            "---\ntitle: {name}\nelement: ui-{name}\npropSchema: {{type: object, additionalProperties: false, properties: {{}}}}\n---\n{}",
            frame(path)
        )
    };
    let image = |name: &str| format!("<p>{name}</p><img src=\"a.svg\">");
    let [card, hero] = ["Card", "Hero"].map(image);
    let page = "<ui-card></ui-card><ui-hero></ui-hero>";
    for (card_path, edits, path, owner) in [
        ("shared/card.html", &[][..], "static/right/a.svg", "hero"),
        ("left/card.html", &[], "static/right/a.svg", "hero"),
        (
            "shared/card.html",
            &[("shared/a.svg", "three"), ("right/a.svg", "one")],
            "static/shared/a.svg",
            "card",
        ),
    ] {
        let fixture = base(
            &[
                (
                    "specs/card.component.html",
                    &component("card", "shared/card.html"),
                ),
                (
                    "specs/hero.component.html",
                    &component("hero", "shared/hero.html"),
                ),
                ("shared/card.html", &card),
                ("shared/hero.html", &hero),
                ("shared/a.svg", "one"),
                ("left/card.html", &card),
                ("left/a.svg", "one"),
                ("right/hero.html", &hero),
                ("right/a.svg", "two"),
            ],
            page,
        );
        for (path, bytes) in edits {
            fixture.edit(path, bytes);
        }
        fixture.edit("specs/card.component.html", &component("card", card_path));
        fixture.edit(
            "specs/hero.component.html",
            &component("hero", "right/hero.html"),
        );
        let result = relocated(&fixture, "movedFrom: old\n", page);
        assert_eq!(
            entry(&result, "new").views[0].resources,
            [ResourceEvidence {
                path: path.into(),
                owner: EvidenceOwner::Component { path: owner.into() },
            }],
            "{card_path}: {path}"
        );
        let reason = EntryChangeReason::Dependency { path: path.into() };
        assert_eq!(
            entry(&result, "card").reasons.contains(&reason),
            owner == "card",
            "{card_path}: {path}"
        );
    }
}
