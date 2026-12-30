//! Real source-side move evidence covers declarations, logical references, and resources.

use mokly_compare::lookup::{Destination, Lookup};
use mokly_model::axes::EntryKind;
use mokly_model::review::EntryChangeReason;
use mokly_model::review_affected::ReviewSide;

mod engine_support;

use engine_support::{Fixture, entry};

#[path = "move_engine_tests/copy_tests.rs"]
mod copy_tests;
#[path = "move_engine_tests/declared_style_tests.rs"]
mod declared_style_tests;
#[path = "move_engine_tests/declared_tests.rs"]
mod declared_tests;
#[path = "move_engine_tests/frame_tests.rs"]
mod frame_tests;
#[path = "move_engine_tests/instance_tests.rs"]
mod instance_tests;
#[path = "move_engine_tests/load_tests.rs"]
mod load_tests;
#[path = "move_engine_tests/moved_hint_tests.rs"]
mod moved_hint_tests;
#[path = "move_engine_tests/moved_screen.rs"]
mod moved_screen;
#[path = "move_engine_tests/owner_tests.rs"]
mod owner_tests;
#[path = "move_engine_tests/seed_tests.rs"]
mod seed_tests;
#[path = "move_engine_tests/srcdoc_tests.rs"]
mod srcdoc_tests;
#[path = "move_engine_tests/style_tests.rs"]
mod style_tests;
#[path = "move_engine_tests/unreadable_tests.rs"]
mod unreadable_tests;

#[test]
fn declared_edited_moves_and_case_only_names_keep_the_correct_sides() {
    let fixture = Fixture::new(&[("specs/Old.screen.html", "---\ntitle: Old\n---\n<p>Old</p>")]);
    fixture.relocate("specs/Old.screen.html", "specs/new.screen.html");
    fixture.edit(
        "specs/new.screen.html",
        "---\ntitle: New\nmovedFrom: Old\n---\n<p>Edited</p>",
    );
    let result = fixture.compare().unwrap();
    let moved = entry(&result, "new");
    assert_eq!(moved.before.as_ref().unwrap().path, "Old");
    assert_eq!(moved.after.as_ref().unwrap().title, "New");
    assert_eq!(moved.previous_path.as_deref(), Some("Old"));
    assert!(moved.reasons.contains(&EntryChangeReason::Material));
    fixture.remove("specs/new.screen.html");
    fixture.edit("specs/old.screen.html", "---\ntitle: Old\n---\n<p>Old</p>");
    let result = fixture.compare().unwrap();
    assert!(result.pairing.moves.is_empty());
    assert_eq!(entry(&result, "old").before.as_ref().unwrap().path, "Old");
    assert!(
        entry(&result, "old")
            .reasons
            .contains(&EntryChangeReason::Metadata)
    );
    let lookup = Lookup::new(
        &result.after.catalogue().model,
        Some(&result.before.catalogue().model),
        &result.snapshot.removed_entries,
        &result.pairing.moves,
    );
    assert_eq!(lookup.counterpart(EntryKind::Screen, "old"), Some("Old"));
    assert_eq!(lookup.previous(EntryKind::Screen, "old"), None);
    assert!(
        lookup
            .reference(ReviewSide::Before, EntryKind::Document, "Old")
            .is_none()
    );
}

#[test]
fn parent_moves_claim_same_slug_variants_and_preserve_removed_parent_titles() {
    let fixture = Fixture::new(&[(
        "specs/card.component.html",
        "---\ntitle: Card\nelement: ui-card\npropSchema: {type: object, additionalProperties: false, properties: {}}\nvariants: [{slug: one, title: One, props: {}}, {slug: two, title: Two, props: {}}]\n---\n<article>Card</article>",
    )]);
    fixture.remove("specs/card.component.html");
    fixture.edit("specs/new-card.component.html", "---\ntitle: Card\nelement: ui-card\nmovedFrom: card\npropSchema: {type: object, additionalProperties: false, properties: {}}\nvariants: [{slug: one, title: One, props: {}}]\n---\n<article>Card</article>");
    let result = fixture.compare().unwrap();
    assert_eq!(result.counts.moved, 2);
    assert_eq!(
        entry(&result, "new-card/one").previous_path.as_deref(),
        Some("card/one")
    );
    assert_eq!(
        result.snapshot.removed_entries[0].parent_title.as_deref(),
        Some("Card")
    );
    let lookup = Lookup::new(
        &result.after.catalogue().model,
        Some(&result.before.catalogue().model),
        &result.snapshot.removed_entries,
        &result.pairing.moves,
    );
    assert!(
        matches!(lookup.reference(ReviewSide::Before, EntryKind::Component, "card"), Some(Destination::Current(entry)) if entry.metadata.path == "new-card")
    );
    assert!(
        lookup
            .reference(ReviewSide::After, EntryKind::Component, "card")
            .is_none()
    );
}

#[test]
fn moving_link_targets_is_normalized_before_later_identical_content_passes() {
    let fixture = Fixture::new(&[
        (
            "specs/target.screen.html",
            "---\ntitle: Target\n---\n<p>Target</p>",
        ),
        (
            "specs/source.screen.html",
            "---\ntitle: Source\n---\n<a href=\"mock:target\">Target</a>",
        ),
    ]);
    fixture.relocate("specs/target.screen.html", "specs/new-target.screen.html");
    fixture.remove("specs/source.screen.html");
    fixture.edit(
        "specs/new-source.screen.html",
        "---\ntitle: Source\n---\n<a href=\"mock:new-target\">Target</a>",
    );
    let result = fixture.compare().unwrap();
    assert_eq!(result.counts.moved, 2);
    assert!(entry(&result, "new-source").reasons.is_empty());
}

#[test]
fn relocated_image_references_require_paired_byte_proof() {
    let fixture = Fixture::new(&[
        (
            "specs/old.screen.html",
            "---\ntitle: Image\n---\n<img src=\"../../old.svg\">",
        ),
        ("old.svg", "same bytes"),
    ]);
    fixture.remove("specs/old.screen.html");
    fixture.remove("old.svg");
    fixture.edit("new.svg", "same bytes");
    fixture.edit(
        "specs/new.screen.html",
        "---\ntitle: Image\n---\n<img src=\"../../new.svg\">",
    );
    let result = fixture.compare().unwrap();
    assert_eq!(result.counts.moved, 1);
    assert!(entry(&result, "new").reasons.is_empty());
    fixture.edit("new.svg", "different bytes");
    fixture.edit(
        "specs/new.screen.html",
        "---\ntitle: Image\nmovedFrom: old\n---\n<img src=\"../../new.svg\">",
    );
    let result = fixture.compare().unwrap();
    assert!(entry(&result, "new").reasons.iter().any(|reason| matches!(reason, EntryChangeReason::Dependency { path } if path == "static/new.svg")));
}

#[test]
fn a_moved_screen_reads_the_files_of_an_ignore_region_only_when_one_side_lacks_it() {
    for shared in ["", "<mokly-ignore id=\"both\">Clock</mokly-ignore>"] {
        let screen = |id: &str, image: &str| {
            format!(
                "---\ntitle: Image\n---\n<link rel=\"preload\" href=\"../../{image}\"><mokly-ignore id=\"{id}\"><img src=\"../../{image}\"></mokly-ignore>{shared}<p>Text</p>"
            )
        };
        let fixture = Fixture::new(&[
            ("specs/old.screen.html", &screen("old", "old.svg")),
            ("old.svg", "same bytes"),
        ]);
        fixture.remove("specs/old.screen.html");
        for (id, image, bytes, moved) in [
            ("old", "old.svg", "same bytes", 1),
            ("old", "old.svg", "different bytes", 1),
            ("new", "old.svg", "same bytes", 1),
            ("new", "new.svg", "same bytes", 1),
            ("new", "old.svg", "different bytes", 0),
        ] {
            fixture.edit("new.svg", "same bytes");
            fixture.edit(image, bytes);
            fixture.edit("specs/new.screen.html", &screen(id, image));
            let result = fixture.compare().unwrap();
            let case = format!("{id}: {image}: {bytes}: {shared}");
            assert_eq!(result.counts.moved, moved, "{case}");
        }
    }
}

#[test]
fn an_identical_move_pairs_when_a_region_no_longer_repeats_a_stylesheet_link() {
    let link = r#"<link rel="stylesheet" href="../../theme.css">"#;
    let screen = |repeated: &str| format!("---\ntitle: Home\n---\n{link}{repeated}<p>Text</p>");
    let fixture = Fixture::new(&[
        (
            "specs/old.screen.html",
            &screen(&format!("<mokly-ignore id=\"a\">{link}</mokly-ignore>")),
        ),
        ("theme.css", "@import \"theme.css\";"),
    ]);
    fixture.remove("specs/old.screen.html");
    fixture.edit("specs/new.screen.html", &screen(link));
    let result = fixture.compare().unwrap();
    assert_eq!(result.counts.moved, 1);
    assert!(entry(&result, "new").reasons.is_empty());
}

#[test]
fn pure_moved_references_do_not_propagate_screen_reasons_into_a_flow() {
    let fixture = Fixture::new(&[
        (
            "specs/old.screen.html",
            "---\ntitle: Screen\nuseCasePaths: [tour]\n---\n<p>Screen</p>",
        ),
        (
            "specs/tour.use-case.yaml",
            "title: Tour\nsteps: [{screenPath: old}]\n",
        ),
    ]);
    fixture.remove("specs/old.screen.html");
    fixture.edit(
        "specs/new.screen.html",
        "---\ntitle: Screen\nuseCasePaths: [tour]\n---\n<p>Screen</p>",
    );
    fixture.edit(
        "specs/tour.use-case.yaml",
        "title: Tour\nsteps: [{screenPath: new}]\n",
    );
    let result = fixture.compare().unwrap();
    assert_eq!(result.snapshot.changed_entries, ["new"]);
    assert!(!entry(&result, "tour").included);
    assert!(entry(&result, "new").reasons.is_empty());
}

#[test]
fn an_unmatched_variant_declaration_stays_blocked_when_its_parent_pairs() {
    let fixture = Fixture::new(&[(
        "specs/old.component.html",
        "---\ntitle: Card\nelement: ui-card\npropSchema: {type: object, additionalProperties: false, properties: {}}\nvariants: [{slug: one, title: One, props: {}}]\n---\n<p>Card</p>",
    )]);
    fixture.remove("specs/old.component.html");
    fixture.edit("specs/new.component.html", "---\ntitle: Card\nelement: ui-card\nmovedFrom: old\npropSchema: {type: object, additionalProperties: false, properties: {}}\nvariants: [{slug: one, title: One, props: {}, movedFrom: absent}]\n---\n<p>Card</p>");
    let result = fixture.compare().unwrap();
    assert_eq!(result.counts.moved, 1);
    assert!(entry(&result, "new/one").previous_path.is_none());
    assert_eq!(
        result.snapshot.removed_entries[0].entry.metadata().path,
        "old/one"
    );
    assert_eq!(
        result.pairing.diagnostics,
        ["new/one: movedFrom absent matched no removed base entry of kind component"]
    );
}
