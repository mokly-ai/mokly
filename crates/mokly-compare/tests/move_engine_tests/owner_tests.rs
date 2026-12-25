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
fn a_component_that_adds_or_drops_a_frame_with_other_images_ends_the_move() {
    let image = r#"<img src="a.svg">"#;
    let one = frame("old/f.html");
    let two = [frame("left/f.html"), frame("right/f.html")].concat();
    for (bytes, moves) in [("one", 1), ("two", 0)] {
        for (before, after) in [(&one, &two), (&two, &one)] {
            let fixture = base(
                &[
                    ("specs/card.component.html", &component("card", before)),
                    ("old/f.html", image),
                    ("old/a.svg", "one"),
                    ("left/f.html", image),
                    ("left/a.svg", "one"),
                    ("right/f.html", image),
                    ("right/a.svg", bytes),
                ],
                r#"<ui-card on="true"></ui-card>"#,
            );
            fixture.edit("specs/card.component.html", &component("card", after));
            let result = relocated(&fixture, "", r#"<ui-card on="true"></ui-card>"#);
            assert_eq!(result.counts.moved, moves, "{bytes}: {before}");
        }
    }
}

#[test]
fn a_frame_that_another_component_loads_stays_equal_when_its_stylesheet_renames_an_image() {
    let page = r#"<link rel="stylesheet" href="x.css"><p>Text</p>"#;
    for (image, moves) in [("one", 1), ("two", 0)] {
        let fixture = base(
            &[
                (
                    "specs/hero.component.html",
                    &component("hero", &frame("old/f.html")),
                ),
                (
                    "specs/card.component.html",
                    &component("card", "<ui-hero on=\"true\"></ui-hero>"),
                ),
                ("old/f.html", page),
                ("old/x.css", "p{background:url(a.svg)}"),
                ("old/a.svg", "one"),
                ("new/f.html", page),
                ("new/x.css", "p{background:url(b.svg)}"),
                ("new/b.svg", image),
            ],
            r#"<ui-card on="true"></ui-card>"#,
        );
        fixture.edit(
            "specs/card.component.html",
            &component("card", &frame("new/f.html")),
        );
        let result = relocated(&fixture, "", r#"<ui-card on="true"></ui-card>"#);
        assert_eq!(result.counts.moved, moves, "{image}");
    }
}

#[test]
fn a_rule_of_one_component_never_matches_in_the_same_inner_frame_of_another() {
    let component = |name: &str, declaration: &str, folder: &str| {
        format!(
            "---\ntitle: {name}\n{declaration}element: ui-{name}\npropSchema: {{type: object, additionalProperties: false, properties: {{}}}}\n---\n{}",
            frame(&format!("{folder}/{name}.html"))
        )
    };
    let outer = |name: &str| format!("<p>{name}</p><iframe src=\"inner/f.html\"></iframe>");
    let [card, hero] = ["card", "hero"].map(outer);
    let inner = r#"<link rel="stylesheet" href="x.css"><p>T</p>"#;
    let view = "<ui-card></ui-card><ui-hero></ui-hero>";
    let fixture = base(
        &[
            ("specs/card.component.html", &component("card", "", "old")),
            ("specs/hero.component.html", &component("hero", "", "old")),
            ("old/card.html", &card),
            ("old/hero.html", &hero),
            ("old/inner/f.html", inner),
            ("old/inner/x.css", "p{color:red}"),
            ("left/card.html", &card),
            ("left/inner/f.html", inner),
            ("left/inner/x.css", "p{color:blue}"),
            ("right/hero.html", &hero),
            ("right/inner/f.html", inner),
            ("right/inner/x.css", "p{color:red}"),
        ],
        view,
    );
    fixture.remove("specs/card.component.html");
    fixture.edit(
        "specs/tile.component.html",
        &component("card", "movedFrom: card\n", "left"),
    );
    fixture.edit("specs/hero.component.html", &component("hero", "", "right"));
    let result = relocated(&fixture, "movedFrom: old\n", view);
    let owners: Vec<_> = entry(&result, "new").views[0]
        .rules
        .iter()
        .map(|rule| (rule.stylesheet.as_str(), &rule.owner))
        .collect();
    let tile = EvidenceOwner::Component {
        path: "tile".into(),
    };
    assert_eq!(owners, [("static/left/inner/x.css", &tile)]);
}
