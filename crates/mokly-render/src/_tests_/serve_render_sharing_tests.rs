//! Serve render sharing keeps base output away from head reads.

use std::sync::Arc;

use mokly_catalogue::render_sources::RenderMethod;
use mokly_graph::cache::RenderCache;
use unimock::Unimock;

#[path = "serve_render_sharing_support.rs"]
mod serve_render_sharing_support;

use serve_render_sharing_support::{Harness, PAGE_ROUTE, StoreDouble};

/// A plain base handle writes an early document under the key that the head reads.
#[test]
fn early_base_document_render_does_not_supply_a_later_head_request() {
    let harness = Harness::new(Arc::new(Unimock::new(())));
    let head = harness.generation(&harness.head, RenderMethod::Page, "head-generation");
    let base = harness.generation(&harness.base, RenderMethod::Page, "base-generation");

    let early = base
        .prefetch_comparison()
        .unwrap()
        .expect("the uncached base page starts an early render");
    harness.wait_for_base_render();
    drop(early);
    let document = head.render(PAGE_ROUTE).unwrap();

    assert_eq!(
        std::str::from_utf8(&document.bytes).unwrap(),
        "<!doctype html><html><head></head><body>head document</body></html>"
    );
    assert_eq!(harness.render_counts(), (1, 1));
}

/// A plain base handle writes component fragments where a later head render looks.
#[test]
fn base_first_component_fragment_does_not_supply_a_later_head_render() {
    let harness = Harness::new(Arc::new(Unimock::new(())));
    let head = harness.generation(&harness.head, RenderMethod::Component, "head-generation");
    let base = harness.generation(&harness.base, RenderMethod::Component, "base-generation");
    let route = base
        .plans()
        .keys()
        .find(|route| route.starts_with("chip/"))
        .unwrap();

    let base_document = base.render(route).unwrap();
    let head_document = head.render(route).unwrap();

    assert_eq!(
        std::str::from_utf8(&base_document.bytes).unwrap(),
        "<!doctype html><html style=\"color-scheme: light\"><head><meta charset=\"utf-8\"><meta name=\"viewport\" content=\"width=device-width, initial-scale=1\"><title>chip</title></head><body>base fragment</body></html>"
    );
    assert_eq!(
        std::str::from_utf8(&head_document.bytes).unwrap(),
        "<!doctype html><html style=\"color-scheme: light\"><head><meta charset=\"utf-8\"><meta name=\"viewport\" content=\"width=device-width, initial-scale=1\"><title>chip</title></head><body>head fragment</body></html>"
    );
    assert_eq!(harness.render_counts(), (1, 1));
}

/// A Serve base runtime must select the separated base cache entries.
#[test]
fn serve_base_runtime_reads_head_entries_and_keeps_own_entries_apart() {
    let head_first = Harness::new(Arc::new(Unimock::new(())));
    let head_generation =
        head_first.generation(&head_first.head, RenderMethod::Page, "head-generation");
    let base_generation =
        head_first.generation(&head_first.base, RenderMethod::Page, "base-generation");
    let route = base_generation.plans().keys().next().unwrap();
    let head_document = head_generation.render(route).unwrap();
    let base_document = base_generation.render(route).unwrap();

    assert_eq!(
        std::str::from_utf8(&base_document.bytes).unwrap(),
        std::str::from_utf8(&head_document.bytes).unwrap()
    );
    assert_eq!(head_first.render_counts(), (1, 0));

    let harness = Harness::new(Arc::new(Unimock::new(())));
    let base = harness.generation(&harness.base, RenderMethod::Page, "base-generation");
    let route = base.plans().keys().next().unwrap();
    let key = base.plans()[route].key.clone();

    let base_document = base.render(route).unwrap();

    assert_eq!(
        std::str::from_utf8(&base_document.bytes).unwrap(),
        "<!doctype html><html><head></head><body>base document</body></html>"
    );
    let cached = harness
        .cache
        .get(&key)
        .map(|value| std::str::from_utf8(&value.bytes).unwrap().to_owned());
    assert_eq!(cached, None);
}

/// A shared store key lets a base document survive restart as a head document.
#[test]
fn a_stored_base_document_does_not_supply_a_head_after_restart() {
    let store = Arc::new(StoreDouble::default());
    let first = Harness::new(store.clone());
    let base = first.generation(&first.base, RenderMethod::Page, "base-generation");
    let base_document = base.render(PAGE_ROUTE).unwrap();
    store.flush(&first.cache);
    assert_eq!(
        std::str::from_utf8(&base_document.bytes).unwrap(),
        "<!doctype html><html><head></head><body>base document</body></html>"
    );

    let restarted = Harness::new(store.clone());
    let head = restarted.generation(&restarted.head, RenderMethod::Page, "head-generation");
    let head_document = head.render(PAGE_ROUTE).unwrap();

    assert_eq!(
        std::str::from_utf8(&head_document.bytes).unwrap(),
        "<!doctype html><html><head></head><body>head document</body></html>"
    );
    assert_eq!(restarted.render_counts(), (1, 0));
}

/// A base without a read of its own store key renders again after a restart.
#[test]
fn a_base_document_reads_its_own_store_entry_after_restart() {
    let store = Arc::new(StoreDouble::default());
    let first = Harness::new(store.clone());
    let base = first.generation(&first.base, RenderMethod::Page, "base-generation");
    base.render(PAGE_ROUTE).unwrap();
    store.flush(&first.cache);
    store.reset_loads();

    let restarted = Harness::new(store.clone());
    let base = restarted.generation(&restarted.base, RenderMethod::Page, "base-generation");
    let document = base.render(PAGE_ROUTE).unwrap();

    assert_eq!(
        std::str::from_utf8(&document.bytes).unwrap(),
        "<!doctype html><html><head></head><body>base document</body></html>"
    );
    assert_eq!(restarted.render_counts(), (0, 0));
    assert_eq!(store.load_count(), 1);
}

/// A base without a probe of the head store key reads its own stored render instead.
#[test]
fn a_base_cache_miss_prefers_a_stored_head_document_over_its_own_entry() {
    let store = Arc::new(StoreDouble::default());
    let first = Harness::new(store.clone());
    let base = first.generation(&first.base, RenderMethod::Page, "base-generation");
    base.render(PAGE_ROUTE).unwrap();
    store.flush(&first.cache);

    let second = Harness::new(store.clone());
    let head = second.generation(&second.head, RenderMethod::Page, "head-generation");
    head.render(PAGE_ROUTE).unwrap();
    store.flush(&second.cache);
    store.reset_loads();

    let restarted = Harness::new(store.clone());
    let base = restarted.generation(&restarted.base, RenderMethod::Page, "base-generation");
    let document = base.render(PAGE_ROUTE).unwrap();

    assert_eq!(
        std::str::from_utf8(&document.bytes).unwrap(),
        "<!doctype html><html><head></head><body>head document</body></html>"
    );
    assert_eq!(restarted.render_counts(), (0, 0));
    assert_eq!(store.load_count(), 1);
}
