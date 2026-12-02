//! The corpus for owner region pairing.

use mokly_model::element_map::ElementRegionKind::{Instance, Root, Slot};
use mokly_model::element_map::{ElementRegion, ElementRegionKind};

use crate::fixtures::{map_with_regions, row};
use crate::{ElementMatch, align};

#[test]
fn absent_owner_is_missing_and_empty_paired_owner_is_changed() {
    let earlier = map_with_regions(
        vec![
            ElementRegion(Instance, Some("card".into()), 0),
            ElementRegion(Instance, Some("empty".into()), 0),
            ElementRegion(Instance, Some("gone".into()), 0),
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
            ElementRegion(Slot, Some("card".into()), 0),
            ElementRegion(Instance, Some("empty".into()), 0),
            ElementRegion(Instance, Some("other".into()), 0),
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
fn repeated_slots_pair_by_placement_after_region_numbers_shift() {
    let earlier = map_with_regions(
        vec![
            ElementRegion(Slot, Some("content".into()), 0),
            ElementRegion(Slot, Some("content".into()), 1),
        ],
        &[row("span").region(0), row("span").region(1)],
    );
    let later = map_with_regions(
        vec![
            ElementRegion(Root, None, 0),
            ElementRegion(Slot, Some("content".into()), 0),
            ElementRegion(Slot, Some("content".into()), 1),
            ElementRegion(Slot, Some("content".into()), 2),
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

#[test]
fn duplicate_region_keys_do_not_select_a_placement() {
    let slot = ElementRegion(ElementRegionKind::Slot, Some("content".into()), 0);
    let earlier = map_with_regions(
        vec![slot.clone(), slot.clone()],
        &[row("span").region(0), row("span").region(1)],
    );
    let later = map_with_regions(vec![slot], &[row("span").region(0)]);
    assert_eq!(
        align(&earlier, &later).unwrap(),
        [ElementMatch::Missing, ElementMatch::Missing]
    );
}
