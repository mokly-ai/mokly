//! The bundles of a marked runtime and of its base ask the sidecar to end its esbuild service,
//! and the bundles of Serve never do.

use std::sync::{Arc, Mutex};

use mokly_catalogue::definition_provider::DefinitionProvider;
use mokly_sidecar::methods::Call;

use crate::runtime::Runtime;

use super::bundle_preparation_support::{base, config, head, serve_head};

/// A head runtime as build and publish mark it.
fn one_shot_head(calls: Arc<Mutex<Vec<Call>>>) -> Runtime {
    let mut runtime = head(calls);
    runtime.end_service = true;
    runtime
}

/// The `end_service` value of each `bundle` request that one description by the runtime from
/// `runtime` sends.
fn end_service(runtime: impl FnOnce(Arc<Mutex<Vec<Call>>>) -> Runtime) -> Vec<bool> {
    let calls = Arc::new(Mutex::new(Vec::new()));
    runtime(calls.clone())
        .describe(&config(false), &[])
        .unwrap();
    calls
        .lock()
        .unwrap()
        .iter()
        .filter_map(|call| match call {
            Call::Bundle(request) => Some(request.end_service),
            _ => None,
        })
        .collect()
}

#[test]
fn a_one_shot_head_and_its_base_ask_to_end_the_esbuild_service_and_serve_never_does() {
    assert_eq!(
        [
            end_service(one_shot_head),
            end_service(|calls| base(&one_shot_head(calls))),
            end_service(serve_head),
            end_service(|calls| base(&serve_head(calls))),
        ],
        [[true], [true], [false], [false]],
        "end_service of the bundles of a one-shot head, its base, a Serve head, and its base"
    );
}
