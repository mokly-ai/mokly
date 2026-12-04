//! The corpus for owner region pairing.

use mokly_model::element_map::ElementRegionKind::{Instance, Root, Slot};
use mokly_model::element_map::{ElementPlace, ElementRegion};

use crate::fixtures::{map_with_regions, row};
use crate::{ElementMatch, align};

#[test]
fn absent_owner_is_missing_and_empty_paired_owner_is_changed() {
    let card_key = "a".repeat(64);
    let empty_key = "b".repeat(64);
    let earlier = map_with_regions(
        vec![
            ElementRegion(Instance, Some(card_key.clone()), None),
            ElementRegion(Instance, Some(empty_key.clone()), None),
            ElementRegion(Instance, Some("c".repeat(64)), None),
        ],
        &[
            row("p").region(0),
            row("h1"),
            row("div").region(1),
            row("cite").region(2),
        ],
    );
    let later = map_with_regions(
        vec![
            ElementRegion(Slot, Some(card_key), None),
            ElementRegion(Instance, Some(empty_key), Some(ElementPlace(None, 2))),
            ElementRegion(Instance, Some("d".repeat(64)), None),
        ],
        &[row("p").region(0), row("h1"), row("cite").region(2)],
    );
    assert_eq!(
        align(&earlier, &later).unwrap(),
        [
            ElementMatch::Missing,
            ElementMatch::Present { element: 1 },
            ElementMatch::Changed,
            ElementMatch::Missing,
        ]
    );
}

#[test]
fn repeated_slots_pair_by_region_order_after_region_numbers_shift() {
    let content_key = "e".repeat(64);
    let earlier = map_with_regions(
        vec![
            ElementRegion(Slot, Some(content_key.clone()), None),
            ElementRegion(Slot, Some(content_key.clone()), None),
        ],
        &[row("span").region(0), row("span").region(1)],
    );
    let later = map_with_regions(
        vec![
            ElementRegion(Root, None, None),
            ElementRegion(Slot, Some(content_key.clone()), None),
            ElementRegion(Slot, Some(content_key.clone()), None),
            ElementRegion(Slot, Some(content_key), None),
        ],
        &[
            row("div").region(0),
            row("span").region(1),
            row("span").region(2),
            row("span").region(3),
        ],
    );
    assert_eq!(
        align(&earlier, &later).unwrap(),
        [
            ElementMatch::Present { element: 1 },
            ElementMatch::Present { element: 2 },
        ]
    );
}
