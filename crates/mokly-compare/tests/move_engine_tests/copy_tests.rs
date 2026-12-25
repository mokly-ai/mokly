//! A moved image or copy compares with the file that takes its place in its frame.

use mokly_model::evidence::{EvidenceOwner, ResourceEvidence};
use mokly_model::review::EntryChangeReason;

use super::engine_support::entry;
use super::moved_screen::{assert_pure_move, base, declared, frame, moved, relocated};

#[test]
fn a_view_and_its_inner_frame_load_one_moved_image_beside_an_equal_copy() {
    let outer = r#"<iframe src="one/f.html"></iframe><iframe src="two/f.html"></iframe>"#;
    let inner = r#"<img src="a.svg">"#;
    let page = |folder: &str| {
        format!(
            "{}<img src=\"../../{folder}/two/a.svg\">",
            frame(&format!("{folder}/frame.html"))
        )
    };
    let result = moved(
        &[
            ("old/frame.html", outer),
            ("old/one/f.html", inner),
            ("old/one/a.svg", "one"),
            ("old/two/f.html", inner),
            ("old/two/a.svg", "one"),
            ("new/frame.html", outer),
            ("new/one/f.html", inner),
            ("new/one/a.svg", "one"),
            ("new/two/f.html", inner),
            ("new/two/a.svg", "one"),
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

#[test]
fn copies_that_pair_in_a_frame_never_pair_the_files_that_are_left() {
    let page = |name: &str, images: &[&str]| -> String {
        let images: String = images
            .iter()
            .map(|image| format!("<img src=\"{image}\">"))
            .collect();
        format!("<p>{name}</p>{images}")
    };
    let first = page("First", &["a.svg"]);
    let second = page("Second", &["a.svg"]);
    let third = page("Third", &["b.svg", "c.svg"]);
    let view = |[one, two, three]: [&str; 3]| {
        format!(
            "{}{}{}<img src=\"../../one/a.svg\"><img src=\"../../two/a.svg\">",
            frame(&format!("{one}/first.html")),
            frame(&format!("{two}/second.html")),
            frame(&format!("{three}/third.html"))
        )
    };
    let result = moved(
        &[
            ("old/first.html", &first),
            ("one/first.html", &first),
            ("two/second.html", &second),
            ("new/second.html", &second),
            ("old/third.html", &third),
            ("new/third.html", &third),
            ("old/a.svg", "one"),
            ("one/a.svg", "one"),
            ("two/a.svg", "two"),
            ("new/a.svg", "two"),
            ("old/b.svg", "copy"),
            ("old/c.svg", "copy"),
            ("new/b.svg", "copy"),
            ("new/c.svg", "copy"),
        ],
        &view(["old", "two", "old"]),
        &view(["one", "new", "new"]),
    );
    assert_pure_move(&result, "kept copies");
}

#[test]
fn a_file_that_a_declared_move_adds_or_drops_gives_no_reason_of_its_own() {
    let image = r#"<img src="a.svg">"#;
    let files = [
        ("kept/frame.html", image),
        ("kept/a.svg", "one"),
        ("other/frame.html", image),
        ("other/a.svg", "two"),
        ("other/b.png", "three"),
    ];
    let kept = frame("kept/frame.html");
    let both = [
        frame("other/frame.html"),
        r#"<img src="../../other/b.png">"#.to_owned(),
        kept.clone(),
    ]
    .concat();
    let images = ["other/b.png", "kept/a.svg"].map(|path| format!("<img src=\"../../{path}\">"));
    for (before, after) in [(&kept, &both), (&both, &kept), (&images[0], &images[1])] {
        let result = declared(&files, before, after);
        assert_eq!(entry(&result, "new").reasons, [EntryChangeReason::Material]);
    }
}

#[test]
fn a_reordered_view_compares_each_inner_image_in_its_own_outer_frame() {
    let outer = |name: &str| format!("<p>{name}</p><iframe src=\"{name}/f.html\"></iframe>");
    let [one, two] = ["one", "two"].map(outer);
    let image = r#"<img src="a.svg">"#;
    let mut files = Vec::new();
    for folder in ["old", "new"] {
        for (path, text) in [
            ("one.html", one.as_str()),
            ("one/f.html", image),
            ("one/a.svg", "one"),
            ("two.html", &two),
            ("two/f.html", image),
            ("two/a.svg", "two"),
        ] {
            files.push((format!("{folder}/{path}"), text));
        }
    }
    let files: Vec<_> = files
        .iter()
        .map(|(path, text)| (path.as_str(), *text))
        .collect();
    let result = declared(
        &files,
        &[frame("old/one.html"), frame("old/two.html")].concat(),
        &[frame("new/two.html"), frame("new/one.html")].concat(),
    );
    assert_eq!(entry(&result, "new").reasons, [EntryChangeReason::Material]);
}
