//! A move to another depth keeps the documents of its `<iframe srcdoc>` values.

use super::engine_support::entry;
use super::moved_screen::base;

/// A `srcdoc` value at the place of `root`, with an image in it and one more level inside it.
fn page(root: &str, image: &str) -> String {
    format!(
        "<iframe srcdoc='<img src=\"{root}{image}\"><iframe srcdoc=\"<img src={root}{image}>\"></iframe>'></iframe>"
    )
}

#[test]
fn a_move_to_another_depth_pairs_an_unchanged_srcdoc_document_as_identical_content() {
    let fixture = base(
        &[("a.svg", "one"), ("b.svg", "two")],
        &page("../../", "a.svg"),
    );
    for (image, moved) in [("a.svg", true), ("b.svg", false)] {
        fixture.edit(
            "specs/nested/new.screen.html",
            &format!("---\ntitle: Screen\n---\n{}", page("../../../", image)),
        );
        let result = fixture.compare().unwrap();
        assert_eq!(result.counts.moved, usize::from(moved), "{image}");
        assert_eq!(
            entry(&result, "nested/new").previous_path.as_deref(),
            moved.then_some("old"),
            "{image}"
        );
        assert_eq!(
            entry(&result, "nested/new").reasons.is_empty(),
            moved,
            "{image}"
        );
    }
}

#[test]
fn a_move_keeps_a_srcdoc_value_whose_equal_text_names_two_loaded_files() {
    let page = |root: &str| {
        format!(
            "<img src='{root}a.svg'><img src='{root}static/a.svg'>\
             <iframe srcdoc=\"<img src='../../../static/a.svg' alt='Same'>\"></iframe>"
        )
    };
    let fixture = base(
        &[("a.svg", "one"), ("static/a.svg", "two")],
        &page("../../"),
    );
    fixture.edit(
        "specs/nested/new.screen.html",
        &format!("---\ntitle: Screen\n---\n{}", page("../../../")),
    );
    let result = fixture.compare().unwrap();
    assert_eq!(result.counts.moved, 1);
    assert!(entry(&result, "nested/new").reasons.is_empty());
}
