//! The corpus for anchored runs, bracketed changes, and unique moves.

use crate::fixtures::{map, row};
use crate::{ElementMatch, align};

#[test]
fn inserted_distinct_rows_keep_unambiguous_repeated_rows_present() {
    let earlier = map(&[
        row("header").source_line(2),
        row("li").text("Item"),
        row("li").text("Item"),
        row("footer"),
    ]);
    let later = map(&[
        row("aside"),
        row("header").source_line(37),
        row("li").text("Item"),
        row("dt"),
        row("li").text("Item"),
        row("footer"),
    ]);
    assert_eq!(
        align(&earlier, &later),
        [
            ElementMatch::Present { element: 1 },
            ElementMatch::Present { element: 2 },
            ElementMatch::Present { element: 4 },
            ElementMatch::Present { element: 5 },
        ]
    );
}

#[test]
fn inserting_an_indistinguishable_row_leaves_that_reference_changed() {
    let earlier = map(&[row("header"), row("li").text("Same"), row("footer")]);
    let later = map(&[
        row("header"),
        row("li").text("Same"),
        row("li").text("Same"),
        row("footer"),
    ]);
    assert_eq!(
        align(&earlier, &later),
        [
            ElementMatch::Present { element: 0 },
            ElementMatch::Changed,
            ElementMatch::Present { element: 3 },
        ]
    );
}

#[test]
fn swapped_sibling_text_follows_ids_before_digests() {
    let earlier = map(&[
        row("header"),
        row("li").id("left").text("First"),
        row("li").id("right").text("Second"),
        row("footer"),
    ]);
    let later = map(&[
        row("header"),
        row("li").id("left").text("Second"),
        row("li").id("right").text("First"),
        row("footer"),
    ]);
    assert_eq!(
        align(&earlier, &later),
        [
            ElementMatch::Present { element: 0 },
            ElementMatch::Moved { element: 1 },
            ElementMatch::Moved { element: 2 },
            ElementMatch::Present { element: 3 },
        ]
    );
}

#[test]
fn one_class_change_between_anchors_is_present_changed() {
    let earlier = map(&[row("header"), row("button").class("old"), row("footer")]);
    let later = map(&[row("header"), row("button").class("new"), row("footer")]);
    assert_eq!(
        align(&earlier, &later),
        [
            ElementMatch::Present { element: 0 },
            ElementMatch::PresentChanged { element: 1 },
            ElementMatch::Present { element: 2 },
        ]
    );
}

#[test]
fn a_restyled_element_moving_past_a_run_follows_its_unique_text() {
    let earlier = map(&[
        row("p").class("old").text("Save"),
        row("header"),
        row("footer"),
    ]);
    let later = map(&[
        row("header"),
        row("footer"),
        row("p").class("new").text("Save"),
    ]);
    assert_eq!(
        align(&earlier, &later),
        [
            ElementMatch::Moved { element: 2 },
            ElementMatch::Present { element: 0 },
            ElementMatch::Present { element: 1 },
        ]
    );
}

#[test]
fn crossing_runs_use_unique_identity_without_anchoring_either() {
    let earlier = map(&[
        row("header"),
        row("li").id("one"),
        row("li").id("two"),
        row("footer"),
    ]);
    let later = map(&[
        row("header"),
        row("li").id("two"),
        row("li").id("one"),
        row("footer"),
    ]);
    assert_eq!(
        align(&earlier, &later),
        [
            ElementMatch::Present { element: 0 },
            ElementMatch::Moved { element: 2 },
            ElementMatch::Moved { element: 1 },
            ElementMatch::Present { element: 3 },
        ]
    );
}

#[test]
fn an_id_match_leaves_its_target_unavailable_to_a_text_match() {
    let earlier = map(&[row("li").id("action").text("Old"), row("li").text("Save")]);
    let later = map(&[row("li").id("action").text("Save")]);
    assert_eq!(
        align(&earlier, &later),
        [ElementMatch::Moved { element: 0 }, ElementMatch::Changed]
    );
}

#[test]
fn a_bracket_does_not_override_a_unique_id_pointing_elsewhere() {
    let earlier = map(&[
        row("i").id("moved"),
        row("header"),
        row("footer").id("other").class("old"),
        row("hr"),
    ]);
    let later = map(&[
        row("header"),
        row("b").id("moved"),
        row("hr"),
        row("footer").id("other").class("new"),
    ]);
    assert_eq!(
        align(&earlier, &later),
        [
            ElementMatch::Moved { element: 1 },
            ElementMatch::Present { element: 0 },
            ElementMatch::Moved { element: 3 },
            ElementMatch::Present { element: 2 },
        ]
    );
}
