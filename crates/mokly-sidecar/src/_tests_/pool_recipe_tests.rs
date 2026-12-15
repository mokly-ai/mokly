//! Release retention, fixed seeding, byte eviction, and stop clearing.

use std::panic::{AssertUnwindSafe, catch_unwind};
use std::sync::Arc;

use crate::fixture_leases::FixtureLeases;
use crate::methods::{BundleCapture, Call, CssModules, Describe};
use crate::pool::SidecarPool;

use super::recipe_support::{Fixture, envelope_size, envelope_size_with_capture};

#[test]
fn a_bundle_reports_a_prior_description_only_on_the_replying_worker() {
    let fixture = Fixture::new(usize::MAX);
    let described = {
        let _leases = FixtureLeases::only(&fixture.pool, 0);
        let original = fixture.bundle("entry.ts", "g");
        assert!(!original.already_described);
        fixture
            .pool
            .request(Call::CssModules(CssModules {
                generation: original.generation.clone(),
                class_maps: Default::default(),
                named_exports: None,
                folder_graphs: Default::default(),
            }))
            .unwrap();
        fixture
            .pool
            .request(Call::Describe(Describe {
                generation: original.generation.clone(),
                storybook_entries: Default::default(),
            }))
            .unwrap();
        let described = fixture.bundle("entry.ts", "g");
        assert_eq!(described.generation, original.generation);
        assert_ne!(described.epoch, original.epoch);
        assert!(described.already_described);
        described
    };
    let _leases = FixtureLeases::only(&fixture.pool, 1);
    let fresh = fixture.bundle("entry.ts", "g");
    assert_eq!(fresh.generation, described.generation);
    assert!(!fresh.already_described);
}

#[test]
fn seed_restores_the_highest_live_epoch_on_each_fresh_worker() {
    let fixture = Fixture::new(usize::MAX);
    {
        let _leases = FixtureLeases::only(&fixture.pool, 0);
        fixture.bundle("entry.ts", "a-old");
        fixture.bundle("entry.ts", "z-new");
    }
    for slot in 1..4 {
        assert_eq!(fixture.probe("entry.ts", "probe", slot), ["z-new"]);
    }
}

#[test]
fn a_live_seed_stays_usable_when_its_final_lease_ends_during_restore() {
    let fixture = Arc::new(Fixture::new(usize::MAX));
    fixture.release("entry.ts", "stored");
    let live = fixture.bundle("entry.ts", "live");
    let owner = Arc::downgrade(&fixture);
    *fixture.before_restore.lock().unwrap() = Some(Box::new(move || {
        owner
            .upgrade()
            .unwrap()
            .pool
            .release_generation(&live.generation, live.epoch);
    }));
    let restored = catch_unwind(AssertUnwindSafe(|| fixture.probe("entry.ts", "probe", 2)));
    assert_eq!(restored.ok(), Some(vec!["stored".into(), "live".into()]));
}

#[test]
fn the_bound_evicts_the_least_recently_seeded_recipe() {
    let fixture = Fixture::new(2 * envelope_size("a.ts", "a0"));
    fixture.release("a.ts", "a0");
    fixture.release("b.ts", "b0");
    assert_eq!(fixture.probe("a.ts", "probe-a", 0), ["a0"]);
    fixture.release("c.ts", "c0");
    assert_eq!(fixture.probe("a.ts", "probe-a", 0), ["a0"]);
    assert_eq!(fixture.probe("b.ts", "probe-b", 0), Vec::<String>::new());
    assert_eq!(fixture.probe("c.ts", "probe-c", 0), ["c0"]);
}

#[test]
fn the_last_release_replaces_equal_settings_and_reuse_makes_the_recipe_live() {
    let fixture = Fixture::new(usize::MAX);
    fixture.release("entry.ts", "a0");
    fixture.release("entry.ts", "a1");
    assert_eq!(fixture.retained(), 1);
    assert_eq!(fixture.probe("entry.ts", "probe", 0), ["a1"]);
    let reused = fixture.bundle("entry.ts", "a1");
    assert_eq!(fixture.retained(), 0);
    fixture
        .pool
        .release_generation(&reused.generation, reused.epoch);
    fixture.pool.synchronize_releases();
    assert_eq!(fixture.retained(), 1);
}

#[test]
fn the_serialized_envelope_fits_exactly_and_an_oversized_recipe_is_not_retained() {
    let fixture = Fixture::new(envelope_size("a.ts", "a0"));
    fixture.release("a.ts", "a0");
    assert_eq!(fixture.probe("a.ts", "probe-a", 0), ["a0"]);
    fixture.release("larger-entry.ts", "b0");
    assert_eq!(
        fixture.probe("larger-entry.ts", "probe-b", 0),
        Vec::<String>::new()
    );
    assert_eq!(fixture.probe("a.ts", "probe-a", 0), ["a0"]);
}

#[test]
fn every_pool_stop_clears_retained_recipes_and_late_releases_keep_it_empty() {
    for stop in [
        SidecarPool::shutdown,
        SidecarPool::abort,
        SidecarPool::cancel_requests,
    ] {
        let fixture = Fixture::new(usize::MAX);
        fixture.release("entry.ts", "a0");
        let live = fixture.bundle("other.ts", "b0");
        assert_eq!(fixture.retained(), 1);
        stop(&fixture.pool).unwrap();
        assert_eq!(fixture.retained(), 0);
        fixture
            .pool
            .release_generation(&live.generation, live.epoch);
        assert_eq!(fixture.retained(), 0);
    }
}

#[test]
fn released_serve_edits_seed_only_edit_requests_and_keep_the_existing_byte_bound() {
    let capture = BundleCapture::ServeEdit;
    let fixture = Fixture::new(envelope_size_with_capture("a.ts", "a0", capture));
    let first = fixture.bundle_with_capture("a.ts", "a0", capture);
    fixture
        .pool
        .release_generation(&first.generation, first.epoch);
    fixture.pool.synchronize_releases();
    assert_eq!(fixture.retained(), 1);
    assert_eq!(fixture.probe("a.ts", "full", 1), Vec::<String>::new());
    assert_eq!(
        fixture.probe_with_capture("a.ts", "edit", 2, capture),
        ["a0"]
    );
    let second = fixture.bundle_with_capture("b.ts", "b0", capture);
    fixture
        .pool
        .release_generation(&second.generation, second.epoch);
    fixture.pool.synchronize_releases();
    assert_eq!(fixture.retained(), 1);
    assert_eq!(
        fixture.probe_with_capture("a.ts", "probe-a", 3, capture),
        Vec::<String>::new()
    );
    assert_eq!(
        fixture.probe_with_capture("b.ts", "probe-b", 0, capture),
        ["b0"]
    );
}

#[test]
fn captured_live_seeds_take_priority_over_newer_live_and_released_edit_seeds() {
    let fixture = Fixture::new(usize::MAX);
    fixture.bundle("entry.ts", "captured");
    let older = fixture.bundle_with_capture("entry.ts", "older-edit", BundleCapture::ServeEdit);
    let edit = {
        let _leases = FixtureLeases::only(&fixture.pool, 1);
        fixture.bundle_with_capture("entry.ts", "edit", BundleCapture::ServeEdit)
    };
    assert_eq!(
        fixture.probe_with_capture("entry.ts", "probe", 2, BundleCapture::ServeEdit),
        ["captured", "edit"]
    );
    fixture
        .pool
        .release_generation(&older.generation, older.epoch);
    fixture
        .pool
        .release_generation(&edit.generation, edit.epoch);
    fixture.pool.synchronize_releases();
    assert_eq!(
        fixture.probe_with_capture("entry.ts", "next", 3, BundleCapture::ServeEdit),
        ["captured", "edit"]
    );
}
