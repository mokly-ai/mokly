//! Evidence for one changed row between two anchors.

use mokly_model::element_map::ElementMapV1;

use crate::fixtures::{FixtureRow, map, row};
use crate::{ElementMatch, align};

fn bracketed(middle: FixtureRow) -> ElementMapV1 {
    map(&[row("header"), middle, row("footer")])
}

#[test]
fn a_replacement_with_a_different_tag_stays_changed() {
    for (label, earlier, later) in [
        ("plain", row("img"), row("video")),
        (
            "equal class",
            row("img").class("hero"),
            row("video").class("hero"),
        ),
    ] {
        assert_eq!(
            align(&bracketed(earlier), &bracketed(later))[1],
            ElementMatch::Changed,
            "{label}"
        );
    }
}

#[test]
fn a_bracketed_tag_edit_that_keeps_its_own_text_is_present_changed() {
    for (earlier, later, text) in [("div", "button", "Save"), ("h2", "h3", "Pricing")] {
        assert_eq!(
            align(
                &bracketed(row(earlier).text(text)),
                &bracketed(row(later).text(text))
            )[1],
            ElementMatch::PresentChanged { element: 1 },
            "{earlier} to {later}"
        );
    }
}

#[test]
fn a_bracketed_wrapper_with_an_anchored_child_is_present_changed() {
    let earlier = map(&[
        row("header"),
        row("div").class("card"),
        row("p").parent(1),
        row("footer"),
    ]);
    let later = map(&[
        row("header"),
        row("section").class("card"),
        row("p").parent(1),
        row("footer"),
    ]);
    assert_eq!(
        align(&earlier, &later),
        [
            ElementMatch::Present { element: 0 },
            ElementMatch::PresentChanged { element: 1 },
            ElementMatch::Present { element: 2 },
            ElementMatch::Present { element: 3 },
        ]
    );
}

#[test]
fn a_bracketed_tag_edit_reserved_by_unique_id_is_present_changed() {
    let earlier = bracketed(row("img").id("hero"));
    let later = bracketed(row("video").id("hero"));
    assert_eq!(
        align(&earlier, &later)[1],
        ElementMatch::PresentChanged { element: 1 }
    );
}

#[test]
fn a_namespace_change_stays_changed_even_when_the_own_text_agrees() {
    let earlier = bracketed(row("a").text("Help"));
    let later = bracketed(row("a").namespace(1).text("Help"));
    assert_eq!(align(&earlier, &later)[1], ElementMatch::Changed);
}

#[test]
fn an_unknown_tag_between_anchors_stays_changed() {
    let mut earlier = bracketed(row("img"));
    earlier.rows[1].0 = earlier.strings.len();
    let later = bracketed(row("img"));
    assert_eq!(align(&earlier, &later)[1], ElementMatch::Changed);
}
