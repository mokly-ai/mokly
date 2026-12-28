//! A changed image of a moved view names its suppliers, and proves only its own instance.

use mokly_model::evidence::EvidenceOwner;

use super::engine_support::{Fixture, entry};
use super::moved_screen::{base, frame, relocated};

const IMAGES: &str = r#"<img src="a.svg"><img src="b.svg">"#;

/// A component that loads the frame of `folder` where a view turns it on.
fn card(declaration: &str, folder: &str) -> String {
    format!(
        "---\ntitle: Card\n{declaration}element: ui-card\npropSchema: {{type: object, additionalProperties: false, required: [on], properties: {{on: {{type: boolean}}, note: {{type: string}}}}}}\nprops: {{on: false}}\n---\n<div mokly-if=\"$on\">{}</div>",
        frame(&format!("{folder}/frame.html"))
    )
}

/// Both commits hold the files. The base commit holds the card and a screen with the body `before`.
fn fixture(before: &str) -> Fixture {
    base(
        &[
            ("specs/card.component.html", &card("", "old")),
            ("old/frame.html", IMAGES),
            ("old/a.svg", "one"),
            ("old/b.svg", "two"),
            ("new/frame.html", IMAGES),
            ("new/a.svg", "three"),
            ("new/b.svg", "four"),
        ],
        before,
    )
}

#[test]
fn a_changed_image_of_one_shared_frame_names_the_entry_and_the_moved_component() {
    let page = |folder: &str| {
        format!(
            "{}<ui-card on=\"true\"></ui-card>",
            frame(&format!("{folder}/frame.html"))
        )
    };
    let fixture = fixture(&page("old"));
    fixture.remove("specs/card.component.html");
    fixture.edit(
        "specs/tile.component.html",
        &card("movedFrom: card\n", "new"),
    );
    let result = relocated(&fixture, "movedFrom: old\n", &page("new"));
    let resources: Vec<_> = entry(&result, "new").views[0]
        .resources
        .iter()
        .map(|resource| {
            let owner = match &resource.owner {
                EvidenceOwner::Entry => "entry",
                EvidenceOwner::Component { path } => path,
            };
            (resource.path.as_str(), owner)
        })
        .collect();
    assert_eq!(
        resources,
        [
            ("static/new/a.svg", "tile"),
            ("static/new/a.svg", "entry"),
            ("static/new/b.svg", "tile"),
            ("static/new/b.svg", "entry"),
        ]
    );
}

#[test]
fn a_changed_image_proves_a_component_change_only_in_one_instance_of_both_views() {
    let cards = |on: [&str; 2]| {
        format!(
            "<ui-card on=\"{}\"></ui-card><ui-card on=\"{}\"></ui-card>",
            on[0], on[1]
        )
    };
    for (case, before, after, affected) in [
        (
            "the second instance stays on",
            ["false", "true"],
            ["true", "true"],
            &["card"][..],
        ),
        (
            "the first instance stays on",
            ["true", "true"],
            ["true", "false"],
            &["card"],
        ),
        (
            "the instance that is on has another note",
            ["false", "true\" note=\"before"],
            ["false", "true\" note=\"after"],
            &[],
        ),
        (
            "another instance is on",
            ["true", "false"],
            ["false", "true"],
            &[],
        ),
    ] {
        let fixture = fixture(&cards(before));
        fixture.edit("specs/card.component.html", &card("", "new"));
        let result = relocated(&fixture, "movedFrom: old\n", &cards(after));
        let resources: Vec<_> = entry(&result, "new").views[0]
            .resources
            .iter()
            .map(|resource| resource.path.as_str())
            .collect();
        assert_eq!(
            resources,
            ["static/new/a.svg", "static/new/b.svg"],
            "{case}"
        );
        let changed: Vec<_> = result
            .review
            .affected
            .iter()
            .map(|affected| affected.changed_component_id.as_str())
            .collect();
        assert_eq!(changed, affected, "{case}");
    }
}
