//! Work counts for interleaved anchors and string interning.

use mokly_model::element_map::{
    ElementMapV1, ElementRow, FNV1A_OFFSET_BASIS, extend_tag_checksum, tag_digest,
};
use mokly_model::element_map_memory::MemoryLimit;
use mokly_model::versions::ELEMENT_MAP;

use crate::alignment::align_with_budget;
use crate::fixtures::checked;
use crate::work::Work;
use crate::{AlignError, ElementMatch, LOOKUP_MEMORY_BUDGET, LookupBudget};

#[test]
fn the_default_budget_accepts_its_limit_and_refuses_one_more_unit() {
    assert_eq!(LOOKUP_MEMORY_BUDGET, 1_073_741_824);
    let work = Work::new(LookupBudget::new());
    let stats = work.memory.stats();
    let baseline = stats.live_bytes();
    {
        let _lease = work
            .memory
            .reserve(LOOKUP_MEMORY_BUDGET - baseline)
            .unwrap();
        assert_eq!(stats.live_bytes(), LOOKUP_MEMORY_BUDGET);
        assert!(matches!(work.memory.reserve(1), Err(MemoryLimit)));
        assert_eq!(stats.live_bytes(), LOOKUP_MEMORY_BUDGET);
    }
    assert_eq!(stats.live_bytes(), baseline);
    assert_eq!(stats.peak_bytes(), LOOKUP_MEMORY_BUDGET);

    let mut work = Work::new(LookupBudget::new());
    assert_eq!(work.charge(536_870_912), Ok(()));
    assert_eq!(work.charge(1), Err(AlignError::TooLarge));
}

#[test]
fn doubling_an_interleaved_chain_quadruples_alignment_work() {
    let [small, large] = [256, 512].map(|size| {
        let (earlier, later) = interleaved_chain(size);
        let mut work = Work::with_limit(u64::MAX);
        let earlier = checked(&earlier, &mut work.memory);
        let later = checked(&later, &mut work.memory);
        let matches = align_with_budget(&earlier, &later, &mut work).unwrap();
        assert_eq!(matches.len(), earlier.as_map().count);
        assert_eq!(matches[0], ElementMatch::Present { element: 0 });
        assert_eq!(matches.last(), Some(&ElementMatch::Changed));
        work.spent()
    });
    assert!(small > 0);
    assert!(
        (small * 7..=small * 9).contains(&(large * 2)),
        "work units grew from {small} to {large}"
    );
}

#[test]
fn an_interleaved_chain_over_budget_returns_too_large() {
    let (earlier, later) = interleaved_chain(32);
    let mut work = Work::with_limit(u64::MAX);
    let old = checked(&earlier, &mut work.memory);
    let new = checked(&later, &mut work.memory);
    align_with_budget(&old, &new, &mut work).unwrap();
    let mut short = Work::with_limit(work.spent().saturating_sub(1));
    let old = checked(&earlier, &mut short.memory);
    let new = checked(&later, &mut short.memory);
    assert_eq!(
        align_with_budget(&old, &new, &mut short),
        Err(AlignError::TooLarge)
    );
}

#[test]
fn a_class_shared_by_many_rows_costs_its_bytes_once_per_table() {
    let [short, long] = [1, 4097].map(|len| {
        let rows = vec![ElementRow(0, 0, None, None, None, Some(1), None, 1); 128];
        let map = typed_map(rows, vec!["div".to_owned(), "x".repeat(len)]);
        let mut work = Work::with_limit(u64::MAX);
        let earlier = checked(&map, &mut work.memory);
        let later = checked(&map, &mut work.memory);
        let matches = align_with_budget(&earlier, &later, &mut work).unwrap();
        assert_eq!(matches[127], ElementMatch::Present { element: 127 });
        work.spent()
    });
    assert_eq!(long - short, 2 * 4096);
}

#[test]
fn distinct_short_strings_charge_their_bytes_and_input_slots() {
    let [empty, populated] = [0, 64].map(|size| {
        let strings = (0..size).map(|index| format!("{index:02}")).collect();
        let map = typed_map(vec![], strings);
        let mut work = Work::with_limit(u64::MAX);
        let earlier = checked(&map, &mut work.memory);
        let later = checked(&map, &mut work.memory);
        assert_eq!(align_with_budget(&earlier, &later, &mut work), Ok(vec![]));
        work.spent()
    });
    assert_eq!(populated - empty, 2 * 64 * (2 + 32));
}

fn interleaved_chain(size: u32) -> (ElementMapV1, ElementMapV1) {
    let record = |digest| ElementRow(0, 0, None, None, None, None, None, digest);
    let mut common = vec![record(1), record(size + 1)];
    for index in 2..=size {
        common.extend([record(index), record(index - 1)]);
    }
    let mut earlier = common.clone();
    earlier.extend([record(size), record(size + 2)]);
    common.push(record(size + 3));
    (
        typed_map(earlier, vec!["div".to_owned()]),
        typed_map(common, vec!["div".to_owned()]),
    )
}

fn typed_map(rows: Vec<ElementRow>, strings: Vec<String>) -> ElementMapV1 {
    let digests: Vec<_> = strings.iter().map(|tag| tag_digest(tag)).collect();
    let tag_checksum = rows
        .iter()
        .map(|row| digests[row.0])
        .fold(FNV1A_OFFSET_BASIS, extend_tag_checksum);
    ElementMapV1 {
        schema_version: ELEMENT_MAP,
        count: rows.len(),
        tag_checksum,
        strings,
        regions: vec![],
        rows,
    }
}
