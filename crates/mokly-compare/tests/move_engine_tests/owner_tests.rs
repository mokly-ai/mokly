//! Two components that load one frame keep the changes of their own files.

use mokly_compare::comparison_types::ComparisonResult;
use mokly_model::evidence::{EvidenceOwner, ResourceEvidence};

use super::engine_support::entry;
use super::moved_screen::{base, frame, relocated};

/// A component that shows `body` only where a view turns it on, so its own page never changes.
fn component(name: &str, body: &str) -> String {
    format!(
        "---\ntitle: {name}\nelement: ui-{name}\npropSchema: {{type: object, additionalProperties: false, required: [on], properties: {{on: {{type: boolean}}}}}}\nprops: {{on: false}}\n---\n{}",
        body.replace("<iframe ", "<iframe mokly-if=\"$on\" ")
            .replace("<img ", "<img mokly-if=\"$on\" ")
    )
}

fn resource(path: &str, owner: Option<&str>) -> ResourceEvidence {
    ResourceEvidence {
        path: path.into(),
        owner: owner.map_or(EvidenceOwner::Entry, |path| EvidenceOwner::Component {
            path: path.into(),
        }),
    }
}

fn affected(result: &ComparisonResult) -> Vec<&str> {
    result
        .review
        .affected
        .iter()
        .map(|affected| affected.changed_component_id.as_str())
        .collect()
}

#[test]
fn a_shared_inner_frame_gives_a_change_only_to_the_component_that_loads_it() {
    let component = |name: &str, path: &str| component(name, &frame(path));
    let outer = |name: &str| format!("<p>{name}</p><iframe src=\"inner/frame.html\"></iframe>");
    let [card, hero] = ["Card", "Hero"].map(outer);
    let inner = r#"<link rel="stylesheet" href="x.css"><p>Text</p><img src="a.svg"><img src="b.svg"><img src="c.svg">"#;
    let page = r#"<ui-card on="true"></ui-card><ui-hero on="true"></ui-hero><img src="../../left/inner/a.svg"><img src="../../left/inner/b.svg"><img src="../../left/inner/c.svg">"#;
    let fixture = base(
        &[
            (
                "specs/card.component.html",
                &component("card", "old/card.html"),
            ),
            (
                "specs/hero.component.html",
                &component("hero", "old/hero.html"),
            ),
            ("old/card.html", &card),
            ("old/hero.html", &hero),
            ("old/inner/frame.html", inner),
            ("old/inner/x.css", "p{color:red}"),
            ("old/inner/a.svg", "one"),
            ("old/inner/b.svg", "copy"),
            ("old/inner/c.svg", "copy"),
            ("left/card.html", &card),
            ("left/inner/frame.html", inner),
            ("left/inner/x.css", "p{color:red}"),
            ("left/inner/a.svg", "one"),
            ("left/inner/b.svg", "copy"),
            ("left/inner/c.svg", "copy"),
            ("right/hero.html", &hero),
            ("right/inner/frame.html", inner),
            ("right/inner/x.css", "p{color:blue}"),
            ("right/inner/a.svg", "other"),
            ("right/inner/b.svg", "copy"),
            ("right/inner/c.svg", "copy"),
        ],
        page,
    );
    fixture.edit(
        "specs/card.component.html",
        &component("card", "left/card.html"),
    );
    fixture.edit(
        "specs/hero.component.html",
        &component("hero", "right/hero.html"),
    );
    let result = relocated(&fixture, "movedFrom: old\n", page);
    assert_eq!(
        entry(&result, "new").views[0].resources,
        [ResourceEvidence {
            path: "static/right/inner/a.svg".into(),
            owner: EvidenceOwner::Component {
                path: "hero".into()
            },
        }]
    );
    assert!(entry(&result, "card").reasons.is_empty());
    assert_eq!(affected(&result), ["hero"]);
}

#[test]
fn a_split_frame_gives_its_changes_only_to_the_component_that_loads_it() {
    let inner = r#"<img src="a.svg">"#;
    let page = r#"<ui-card on="true"></ui-card><ui-hero on="true"></ui-hero>"#;
    let reversed = r#"<ui-hero on="true"></ui-hero><ui-card on="true"></ui-card>"#;
    for (name, declaration, page) in [("card", "", page), ("tile", "movedFrom: card\n", reversed)] {
        for (own, other) in [("left", "right"), ("right", "left")] {
            let fixture = base(
                &[
                    (
                        "specs/hero.component.html",
                        &component("hero", &frame("old/f.html")),
                    ),
                    (
                        "specs/card.component.html",
                        &component("card", &frame("old/f.html")),
                    ),
                    ("old/f.html", inner),
                    ("old/a.svg", "one"),
                    (&format!("{own}/f.html"), inner),
                    (&format!("{own}/a.svg"), "one"),
                    (&format!("{other}/f.html"), inner),
                    (&format!("{other}/a.svg"), "two"),
                ],
                page,
            );
            fixture.remove("specs/card.component.html");
            fixture.edit(
                &format!("specs/{name}.component.html"),
                &component("card", &frame(&format!("{own}/f.html"))).replacen(
                    "title",
                    &format!("{declaration}title"),
                    1,
                ),
            );
            fixture.edit(
                "specs/hero.component.html",
                &component("hero", &frame(&format!("{other}/f.html"))),
            );
            let result = relocated(&fixture, "movedFrom: old\n", reversed);
            let view = &entry(&result, "new").views[0];
            let image = format!("static/{other}/a.svg");
            assert_eq!(view.resources, [resource(&image, Some("hero"))], "{name}");
        }
    }
}

#[test]
fn a_changed_image_names_each_component_that_loads_it_in_one_of_the_views() {
    let image = |path: &str| format!("<img src=\"../../{path}\">");
    let card = r#"<ui-card on="true"></ui-card>"#;
    for (case, [before, after], [old, new]) in [
        (
            "the component stops",
            [image("old/a.svg"), "<p>Text</p>".to_owned()],
            [card.to_owned(), format!("{card}{}", image("new/a.svg"))],
        ),
        (
            "the edited frame of the component starts",
            [frame("frame.html"), frame("frame.html")],
            ["old", "new"].map(|folder| format!("{card}{}", image(&format!("{folder}/a.svg")))),
        ),
    ] {
        let fixture = base(
            &[
                ("specs/card.component.html", &component("card", &before)),
                ("frame.html", "<p>Text</p>"),
                ("old/a.svg", "one"),
                ("new/a.svg", "two"),
            ],
            &old,
        );
        fixture.edit("specs/card.component.html", &component("card", &after));
        fixture.edit("frame.html", r#"<img src="new/a.svg">"#);
        let result = relocated(&fixture, "movedFrom: old\n", &new);
        let resources: Vec<_> = entry(&result, "new").views[0]
            .resources
            .iter()
            .filter(|resource| resource.path == "static/new/a.svg")
            .cloned()
            .collect();
        assert_eq!(
            resources,
            [
                resource("static/new/a.svg", Some("card")),
                resource("static/new/a.svg", None)
            ],
            "{case}"
        );
    }
}

#[test]
fn a_component_that_loads_a_second_frame_with_other_images_ends_the_move() {
    let image = r#"<img src="a.svg">"#;
    for (bytes, moves) in [("one", 1), ("two", 0)] {
        let fixture = base(
            &[
                (
                    "specs/card.component.html",
                    &component("card", &frame("old/f.html")),
                ),
                ("old/f.html", image),
                ("old/a.svg", "one"),
                ("left/f.html", image),
                ("left/a.svg", "one"),
                ("right/f.html", image),
                ("right/a.svg", bytes),
            ],
            r#"<ui-card on="true"></ui-card>"#,
        );
        fixture.edit(
            "specs/card.component.html",
            &component(
                "card",
                &[frame("left/f.html"), frame("right/f.html")].concat(),
            ),
        );
        let result = relocated(&fixture, "", r#"<ui-card on="true"></ui-card>"#);
        assert_eq!(result.counts.moved, moves, "{bytes}");
    }
}
