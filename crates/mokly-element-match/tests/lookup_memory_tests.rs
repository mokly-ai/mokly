//! Check actual allocations and admission for one element lookup.

use std::mem::size_of;

use mokly_element_match::{
    AlignError, CheckedElementMap, LOOKUP_MEMORY_BUDGET, LookupBudget, ReadError, align, read,
};
use mokly_model::element_map::ElementRow;
use mokly_model::element_map_memory::{BudgetHashMap, BudgetTree, BudgetVec, MemoryLimit};

#[path = "lookup_memory/allocation_counter.rs"]
mod allocation_counter;
#[path = "lookup_memory/fixtures.rs"]
mod fixtures;

use allocation_counter::{CountingAllocator, Counts, observe, sample};
use fixtures::{EMPTY, ONE_ROW, cases, scratch_input};

#[global_allocator]
static ALLOCATOR: CountingAllocator = CountingAllocator;

const _: fn() = || {
    fn send_sync<T: Send + Sync>() {}
    fn send<T: Send>() {}
    send_sync::<CheckedElementMap>();
    send::<LookupBudget>();
};

#[test]
fn lookup_reservations_bound_requested_allocations_and_refuse_before_growth() {
    for fixture in cases() {
        let mut budget = LookupBudget::new();
        let stats = budget.stats();
        let base = stats.live_bytes();
        let ((earlier, later, matches, maps_live), heap) = observe(|| {
            let earlier = read(&fixture.earlier, &mut budget).unwrap();
            let later = read(&fixture.later, &mut budget).unwrap();
            let maps_live = stats.live_bytes();
            let matches = align(&earlier, &later, budget).unwrap();
            (earlier, later, matches, maps_live)
        });
        covers(fixture.name, heap, stats.peak_bytes() - base);
        assert_eq!(matches.len(), fixture.len, "{}", fixture.name);
        assert_eq!(
            matches.get(fixture.probe).copied(),
            fixture.expected,
            "{}",
            fixture.name
        );
        assert_eq!(stats.live_bytes(), maps_live);
        assert_eq!(earlier.as_map().count, fixture.len);
        assert!(maps_live > base);
        drop(earlier);
        assert!((base + 1..maps_live).contains(&stats.live_bytes()));
        drop(later);
        assert_eq!(stats.live_bytes(), base);
    }
    decoder_scratch();
    read_and_align_denials();
    different_budgets();
    table_allocations();
}

fn decoder_scratch() {
    let input = scratch_input();
    let mut budget = LookupBudget::new();
    let stats = budget.stats();
    let base = stats.live_bytes();
    let (result, heap) = observe(|| read(&input, &mut budget));
    let map = result.unwrap();
    assert_eq!(map.as_map().schema_version, 1);
    assert_eq!(map.as_map().count, 0);
    assert_eq!(map.as_map().strings[0], "x".repeat(16_384));
    covers("long decoder scratch", heap, stats.peak_bytes() - base);
}

fn read_and_align_denials() {
    let mut budget = LookupBudget::new();
    let stats = budget.stats();
    let base = stats.live_bytes();
    {
        let _limit = budget.reserve(LOOKUP_MEMORY_BUDGET - base).unwrap();
        let (result, heap) = observe(|| read(ONE_ROW, &mut budget));
        assert!(matches!(
            result,
            Err(ReadError::TooLarge {
                boundary: "element map"
            })
        ));
        assert_eq!(heap.requests, 0);
    }
    {
        // Leave enough space for the decoder and first string, but not four rows.
        let _limit = budget
            .reserve(LOOKUP_MEMORY_BUDGET - base - 131_800)
            .unwrap();
        let (result, heap) = observe(|| read(ONE_ROW, &mut budget));
        assert!(matches!(
            result,
            Err(ReadError::TooLarge {
                boundary: "element map"
            })
        ));
        assert!(
            (4 * size_of::<String>()..4 * size_of::<ElementRow>()).contains(&heap.largest),
            "{heap:?}"
        );
        assert_eq!(stats.live_bytes(), LOOKUP_MEMORY_BUDGET - 131_800);
    }
    assert_eq!(stats.live_bytes(), base);
    let earlier = read(ONE_ROW, &mut budget).unwrap();
    let later = read(ONE_ROW, &mut budget).unwrap();
    let maps_live = stats.live_bytes();
    let limit = budget.reserve(LOOKUP_MEMORY_BUDGET - maps_live).unwrap();
    let (result, heap) = observe(|| align(&earlier, &later, budget));
    assert_eq!(result, Err(AlignError::TooLarge));
    assert_eq!(heap.requests, 0);
    drop(limit);
    assert_eq!(stats.live_bytes(), maps_live);
}

fn different_budgets() {
    let mut old_budget = LookupBudget::new();
    let mut new_budget = LookupBudget::new();
    let earlier = read(EMPTY, &mut old_budget).unwrap();
    let later = read(EMPTY, &mut new_budget).unwrap();
    assert_eq!(
        align(&earlier, &later, old_budget),
        Err(AlignError::BudgetMismatch)
    );
    assert_eq!(
        align(&earlier, &later, new_budget),
        Err(AlignError::BudgetMismatch)
    );
}

fn table_allocations() {
    let budget = LookupBudget::new();
    let stats = budget.stats();
    let base = stats.live_bytes();
    let (mut vector, heap) = observe(|| {
        let mut vector = BudgetVec::<u64, 8>::new(&budget);
        vector.extend(0..8).unwrap();
        vector
    });
    covers("vector growth", heap, stats.peak_bytes() - base);
    assert_eq!(stats.live_bytes() - base, 80);
    {
        let _limit = budget
            .reserve(LOOKUP_MEMORY_BUDGET - stats.live_bytes())
            .unwrap();
        let (result, heap) = observe(|| vector.push(8));
        assert_eq!(result, Err(MemoryLimit));
        assert_eq!(heap.requests, 0);
        assert_eq!(&*vector, &[0, 1, 2, 3, 4, 5, 6, 7]);
    }
    let mut values = vector.into_iter();
    assert_eq!(values.next(), Some(0));
    assert_eq!(stats.live_bytes() - base, 80);
    drop(values);
    assert_eq!(stats.live_bytes(), base);

    let keys: Vec<_> = (0..128).map(|key| key.to_string()).collect();
    let (table, heap) = observe(|| {
        let mut table = BudgetHashMap::with_capacity(&budget, keys.len()).unwrap();
        for (id, key) in (0..).zip(&keys) {
            assert_eq!(*table.get_or_insert_with(key, || id).unwrap(), id);
        }
        table
    });
    covers("hash reservation", heap, stats.live_bytes() - base);
    drop(table);
    assert_eq!(stats.live_bytes(), base);

    let (tree, heap) = observe(|| {
        let mut tree = BudgetTree::<u64, u64, 8, 8>::new(&budget);
        for key in 0..1024 {
            tree.insert(key, key + 1).unwrap();
            assert!(
                stats.live_bytes() - base >= sample().live as u64,
                "key {key}"
            );
        }
        tree
    });
    assert_eq!(tree.get(&1023), Some(&1024));
    let tree_live = stats.live_bytes();
    covers("ordered tree splits", heap, tree_live - base);
    let mut entries = tree.into_entries();
    assert_eq!(entries.next(), Some((0, 1)));
    assert_eq!(stats.live_bytes(), tree_live);
    drop(entries);
    assert_eq!(stats.live_bytes(), base);
}

fn covers(name: &str, heap: Counts, counted: u64) {
    assert!(heap.peak > 0, "{name} made no observed allocation");
    assert!(
        heap.peak as u64 <= counted,
        "{name}: {heap:?}, charge {counted}"
    );
}
