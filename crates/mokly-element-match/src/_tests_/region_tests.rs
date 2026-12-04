//! The corpus for owner region pairing.

use mokly_model::element_map::ElementRegionKind::{Instance, Root, Slot};
use mokly_model::element_map::{ElementPlace, ElementRegion};

use crate::fixtures::{map_with_regions, row};
use crate::{ElementMatch, align};

#[test]
fn absent_owner_is_missing_and_empty_paired_owner_is_changed() {
    let earlier = map_with_regions(
        vec![
            ElementRegion(Instance, Some("card".into()), None),
            ElementRegion(Instance, Some("empty".into()), None),
            ElementRegion(Instance, Some("gone".into()), None),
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
            ElementRegion(Slot, Some("card".into()), None),
            ElementRegion(Instance, Some("empty".into()), Some(ElementPlace(None, 2))),
            ElementRegion(Instance, Some("other".into()), None),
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
    let earlier = map_with_regions(
        vec![
            ElementRegion(Slot, Some("content".into()), None),
            ElementRegion(Slot, Some("content".into()), None),
        ],
        &[row("span").region(0), row("span").region(1)],
    );
    let later = map_with_regions(
        vec![
            ElementRegion(Root, None, None),
            ElementRegion(Slot, Some("content".into()), None),
            ElementRegion(Slot, Some("content".into()), None),
            ElementRegion(Slot, Some("content".into()), None),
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
