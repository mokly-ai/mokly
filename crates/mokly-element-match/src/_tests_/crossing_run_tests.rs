//! Anchor selection and identity reservations when runs change order.

use crate::fixtures::{map, row};
use crate::{ElementMatch, align};

#[test]
fn a_moved_image_leaves_an_unchanged_list_present() {
    let earlier = map(&[
        row("img"),
        row("li").text("A"),
        row("li").text("A"),
        row("p").text("x"),
    ]);
    let later = map(&[
        row("li").text("A"),
        row("li").text("A"),
        row("p").text("x"),
        row("img"),
    ]);
    assert_eq!(
        align(&earlier, &later).unwrap(),
        [
            ElementMatch::Moved { element: 3 },
            ElementMatch::Present { element: 0 },
            ElementMatch::Present { element: 1 },
            ElementMatch::Present { element: 2 },
        ]
    );
}

#[test]
fn an_ordered_chain_of_headings_anchors_the_repeated_cards_between_them() {
    let earlier = map(&[
        row("main"),
        row("img").class("hero"),
        row("div").class("card"),
        row("h3").text("A"),
        row("div").class("card"),
        row("h3").text("B"),
    ]);
    let later = map(&[
        row("main"),
        row("div").class("card"),
        row("h3").text("A"),
        row("div").class("card"),
        row("h3").text("B"),
        row("img").class("hero"),
    ]);
    assert_eq!(
        align(&earlier, &later).unwrap(),
        [
            ElementMatch::Present { element: 0 },
            ElementMatch::Moved { element: 5 },
            ElementMatch::Present { element: 1 },
            ElementMatch::Present { element: 2 },
            ElementMatch::Present { element: 3 },
            ElementMatch::Present { element: 4 },
        ]
    );
}

#[test]
fn a_mover_without_its_own_identity_leaves_the_longer_unidentified_run_present() {
    let earlier = map(&[
        row("div").class("x"),
        row("li").text("A"),
        row("li").text("A"),
        row("p").text("x"),
        row("div").class("y"),
    ]);
    let later = map(&[
        row("li").text("A"),
        row("li").text("A"),
        row("p").text("x"),
        row("div").class("x"),
        row("div").class("y"),
    ]);
    assert_eq!(
        align(&earlier, &later).unwrap(),
        [
            ElementMatch::Matched {
                element: 3,
                score: 45
            },
            ElementMatch::Present { element: 0 },
            ElementMatch::Present { element: 1 },
            ElementMatch::Present { element: 2 },
            ElementMatch::Present { element: 4 },
        ]
    );
}

#[test]
fn repeated_rows_anchor_ahead_of_a_longer_chain_with_its_own_identities() {
    let earlier = map(&[
        row("h2").text("X"),
        row("p").text("Y"),
        row("p").text("Z"),
        row("li").text("A"),
        row("li").text("A"),
    ]);
    let later = map(&[
        row("li").text("A"),
        row("li").text("A"),
        row("h2").text("X"),
        row("p").text("Y"),
        row("p").text("Z"),
    ]);
    assert_eq!(
        align(&earlier, &later).unwrap(),
        [
            ElementMatch::Moved { element: 2 },
            ElementMatch::Moved { element: 3 },
            ElementMatch::Moved { element: 4 },
            ElementMatch::Present { element: 0 },
            ElementMatch::Present { element: 1 },
        ]
    );
}

#[test]
fn a_bracket_leaves_its_later_row_available_for_a_unique_textless_move() {
    let earlier = map(&[
        row("img").class("a"),
        row("header"),
        row("li").text("A"),
        row("li").text("A"),
        row("p").text("y"),
        row("footer"),
    ]);
    let later = map(&[
        row("header"),
        row("li").text("A"),
        row("li").text("A"),
        row("img").class("a"),
        row("footer"),
    ]);
    assert_eq!(
        align(&earlier, &later).unwrap(),
        [
            ElementMatch::Moved { element: 3 },
            ElementMatch::Present { element: 0 },
            ElementMatch::Present { element: 1 },
            ElementMatch::Present { element: 2 },
            ElementMatch::Changed,
            ElementMatch::Present { element: 4 },
        ]
    );
}

#[test]
fn equally_weighted_crossing_runs_leave_both_repeated_groups_changed() {
    let earlier = map(&[
        row("li").text("B"),
        row("li").text("B"),
        row("li").text("A"),
        row("li").text("A"),
    ]);
    let later = map(&[
        row("li").text("A"),
        row("li").text("A"),
        row("li").text("B"),
        row("li").text("B"),
    ]);
    assert_eq!(align(&earlier, &later).unwrap(), [ElementMatch::Changed; 4]);
}

#[test]
fn an_anchored_textless_duplicate_prevents_a_certain_move() {
    let earlier = map(&[row("img"), row("header"), row("img"), row("footer")]);
    let later = map(&[row("img"), row("header"), row("footer"), row("img")]);
    assert_eq!(
        align(&earlier, &later).unwrap(),
        [
            ElementMatch::Present { element: 0 },
            ElementMatch::Present { element: 1 },
            ElementMatch::Changed,
            ElementMatch::Present { element: 2 },
        ]
    );
}
