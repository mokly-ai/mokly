//! Serial class maps reuse closure compilations within an attempt's byte limit.

use std::sync::{Arc, Mutex};

use crate::dependency_usage::UsedDependencies;
use crate::stylesheet_class_maps::ClassMapCompiler;
use crate::stylesheet_store::StylesheetCache;

use super::support::{attempt, compiled, inner, roots, tree, watch};

#[test]
fn serial_class_maps_recompile_closures_that_exceed_the_byte_limit() {
    let roots = roots(2);
    let compiles = Arc::new(Mutex::new(Vec::new()));
    let recorded = compiles.clone();
    let events = Arc::new(Mutex::new(Vec::new()));
    let shared = Arc::new(Mutex::new(StylesheetCache::new(12 * 1024)));
    let compiler = attempt(
        inner(
            Arc::new(move |root, _| {
                recorded.lock().unwrap().push(root.path.clone());
                Ok(compiled(root))
            }),
            Arc::new(UsedDependencies::default()),
            watch(events.clone()),
            true,
        ),
        tree(events),
        &shared,
    );
    for root in &roots {
        compiler.closure_bundle(root).unwrap();
    }
    compiler.class_maps(&roots, 1).unwrap();

    let kept = compiler.closure_compilations.lock().unwrap();
    assert_eq!(
        kept.len(),
        0,
        "the serial pass releases the kept compilation"
    );
    assert_eq!(
        kept.retained_bytes(),
        0,
        "the serial pass releases the byte charge"
    );
    assert_eq!(
        *compiles.lock().unwrap(),
        ["r0.css", "r1.css", "r1.css"],
        "the serial pass only recompiles the closure that exceeded the byte limit"
    );
}
