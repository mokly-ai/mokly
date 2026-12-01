//! The corpus for owner region pairing and incomplete row references.

use mokly_model::element_map::ElementRegionKind::{Instance, Root, Slot};
use mokly_model::element_map::{ElementRegion, ElementRegionKind, ElementSource};

use crate::fixtures::{map, map_with_regions, row};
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
        align(&earlier, &later),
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
        align(&earlier, &later),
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
        align(&earlier, &later),
        [ElementMatch::Missing, ElementMatch::Missing]
    );
}

#[test]
fn invalid_references_and_forward_parents_supply_no_evidence() {
    let mut earlier = map(&[
        row("section"),
        row("span"),
        row("button").class("accent").text("Old"),
        row("main"),
    ]);
    let mut later = map(&[
        row("section"),
        row("span"),
        row("button").class("accent").text("New"),
        row("main"),
    ]);
    earlier.count = usize::MAX;
    earlier.tag_checksum = 0;
    earlier.rows[0].2 = Some(0);
    earlier.rows[0].3 = Some(usize::MAX);
    earlier.rows[0].4 = Some(usize::MAX);
    earlier.rows[0].5 = Some(usize::MAX);
    earlier.rows[0].6 = Some(ElementSource(usize::MAX, 0, 0));
    earlier.rows[1].0 = usize::MAX;
    earlier.rows[1].2 = Some(usize::MAX);
    later.rows[1].0 = usize::MAX;
    earlier.rows[2].2 = Some(3);
    later.rows[2].2 = Some(3);
    assert_eq!(
        align(&earlier, &later),
        [
            ElementMatch::Present { element: 0 },
            ElementMatch::Changed,
            ElementMatch::Matched {
                element: 2,
                score: 45
            },
            ElementMatch::Present { element: 3 },
        ]
    );
}
