//! The corpus that sets the score weights, minimum, and lead.

use mokly_model::element_map::{ElementRegion, ElementRegionKind};

use crate::ElementMatch;
use crate::alignment::align_with_budget;
use crate::fixtures::{align, checked, map, map_with_regions, row};
use crate::work::Work;

#[test]
fn a_score_of_45_with_a_lead_of_15_qualifies() {
    let earlier = map(&[row("button").class("primary").text("Before")]);
    let later = map(&[
        row("button").class("other").text("Other"),
        row("button").class("primary").text("After"),
    ]);
    assert_eq!(
        align(&earlier, &later).unwrap(),
        [ElementMatch::Matched {
            element: 1,
            score: 45
        }]
    );
}

#[test]
fn a_tag_and_parent_below_the_minimum_leave_the_row_changed() {
    let earlier = map(&[row("main"), row("a").parent(0).text("Before")]);
    let later = map(&[row("main"), row("a").parent(0).text("After")]);
    assert_eq!(
        align(&earlier, &later).unwrap(),
        [ElementMatch::Present { element: 0 }, ElementMatch::Changed]
    );
}

#[test]
fn a_parent_breaks_a_tie_by_less_than_the_required_lead() {
    let earlier = map(&[
        row("main"),
        row("aside"),
        row("button").parent(1).class("action").text("Old"),
    ]);
    let later = map(&[
        row("main"),
        row("button").parent(0).class("action").text("Other"),
        row("aside"),
        row("button").parent(2).class("action").text("New"),
    ]);
    assert_eq!(
        align(&earlier, &later).unwrap(),
        [
            ElementMatch::Present { element: 0 },
            ElementMatch::Present { element: 2 },
            ElementMatch::Changed,
        ]
    );
}

#[test]
fn duplicate_ids_support_a_guess_with_a_certain_parent_in_another_owner() {
    let slot = ElementRegion(ElementRegionKind::Slot, Some("e".repeat(64)), None);
    let earlier = map_with_regions(
        vec![slot.clone()],
        &[
            row("main"),
            row("button").id("action").region(0).parent(0).text("Old"),
            row("p").id("action").region(0).parent(0).text("Caption"),
        ],
    );
    let later = map_with_regions(
        vec![slot],
        &[
            row("header"),
            row("main"),
            row("button").id("action").region(0).parent(1).text("New"),
        ],
    );
    assert_eq!(
        align(&earlier, &later).unwrap(),
        [
            ElementMatch::Present { element: 1 },
            ElementMatch::Matched {
                element: 2,
                score: 65
            },
            ElementMatch::Changed,
        ]
    );
}

#[test]
fn ids_on_anchored_rows_still_make_duplicate_ids_ambiguous() {
    let earlier = map(&[
        row("h1"),
        row("li").id("action").text("Same"),
        row("li").id("action").text("Old"),
    ]);
    let later = map(&[
        row("h1"),
        row("li").id("action").text("Same"),
        row("button").id("action").text("New"),
    ]);
    assert_eq!(
        align(&earlier, &later).unwrap(),
        [
            ElementMatch::Present { element: 0 },
            ElementMatch::Present { element: 1 },
            ElementMatch::Changed,
        ]
    );
}

#[test]
fn digests_on_anchored_rows_still_make_duplicate_text_a_guess() {
    let earlier = map(&[
        row("li").class("fixed").text("Same"),
        row("li").class("old").text("Same"),
    ]);
    let later = map(&[
        row("li").class("fixed").text("Same"),
        row("li").class("new").text("Same"),
    ]);
    assert_eq!(
        align(&earlier, &later).unwrap(),
        [
            ElementMatch::Present { element: 0 },
            ElementMatch::Matched {
                element: 1,
                score: 50
            },
        ]
    );
}

#[test]
fn a_later_row_claimed_by_two_guesses_leaves_both_changed() {
    let earlier = map(&[
        row("button").class("shared").text("First"),
        row("button").class("shared").text("Second"),
    ]);
    let later = map(&[
        row("button").class("shared").text("Third"),
        row("button").class("other").text("Fourth"),
    ]);
    assert_eq!(
        align(&earlier, &later).unwrap(),
        [ElementMatch::Changed, ElementMatch::Changed]
    );
}

#[test]
fn a_claim_that_leads_all_other_qualifying_claims_gets_the_guess() {
    let earlier = map(&[
        row("button").text("Same"),
        row("button").id("old").class("shared").text("Same"),
        row("button").class("shared").text("Third"),
    ]);
    let later = map(&[
        row("button").id("new").class("shared").text("Same"),
        row("button").class("other").text("Other"),
    ]);
    // The three claims score 50, 65, and 45 for row 0. Each scores 30 for row 1.
    assert_eq!(
        align(&earlier, &later).unwrap(),
        [
            ElementMatch::Changed,
            ElementMatch::Matched {
                element: 0,
                score: 65
            },
            ElementMatch::Changed,
        ]
    );
}

#[test]
fn a_short_lead_between_qualifying_claims_leaves_both_changed() {
    let earlier = map(&[
        row("button").class("fixed").text("Same"),
        row("button").text("Same"),
        row("button").class("action").text("Third"),
    ]);
    let later = map(&[
        row("button").class("fixed").text("Same"),
        row("button").class("action").text("Same"),
        row("button").class("other").text("Other"),
    ]);
    // The claims score 50 and 45 for row 1. Each scores 30 for row 2.
    assert_eq!(
        align(&earlier, &later).unwrap(),
        [
            ElementMatch::Present { element: 0 },
            ElementMatch::Changed,
            ElementMatch::Changed,
        ]
    );
}

#[test]
fn equal_local_names_in_different_namespaces_do_not_score() {
    let earlier = map(&[row("a").namespace(1).class("link").text("Before")]);
    let later = map(&[row("a").class("link").text("After")]);
    assert_eq!(align(&earlier, &later).unwrap(), [ElementMatch::Changed]);
}

#[test]
fn quadrupling_tied_candidates_keeps_score_evaluations_near_linear() {
    let [(small, small_scores), (large, large_scores)] = [32, 128].map(|size| {
        let earlier = map(&(0..size)
            .map(|_| row("li").class("item").text("Pending"))
            .collect::<Vec<_>>());
        let later = map(&(0..size)
            .map(|_| row("li").class("item").text("Complete"))
            .collect::<Vec<_>>());
        let mut work = Work::with_limit(u64::MAX);
        let earlier = checked(&earlier, &mut work.memory);
        let later = checked(&later, &mut work.memory);
        let matches = align_with_budget(&earlier, &later, &mut work).unwrap();
        assert_eq!(matches, vec![ElementMatch::Changed; size]);
        (work.spent(), work.scores)
    });
    assert!(small_scores > 0);
    assert!(
        large_scores * 2 <= small_scores * 9,
        "score counts grew from {small_scores} to {large_scores}"
    );
    assert!(small > 0);
    assert!(
        large * 2 <= small * 9,
        "work units grew from {small} to {large}"
    );
}
