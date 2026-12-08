//! A head-only pass opens its stage inside the render and keeps the idle sidecars.

use std::path::Path;
use std::sync::{Arc, Mutex};

use crate::static_build::{Request, StaticBuild};

use super::mocks::mocks;
use super::support::{Case, config, options};

#[test]
fn a_head_only_pass_stages_inside_the_render_and_assembles_without_releasing_sidecars() {
    for (unavailable, expected) in [
        (
            true,
            [
                "fingerprint",
                "render",
                "protect",
                "stage",
                "rendered",
                "warnings",
                "changes",
                "assemble-unavailable",
                "verify",
                "signals",
                "cancelled",
                "stop",
                "install",
            ]
            .as_slice(),
        ),
        (
            false,
            [
                "fingerprint",
                "render",
                "protect",
                "stage",
                "rendered",
                "warnings",
                "assemble-disabled",
                "verify",
                "signals",
                "cancelled",
                "stop",
                "install",
            ]
            .as_slice(),
        ),
    ] {
        let events = Arc::new(Mutex::new(Vec::new()));
        let (builder, mut transaction) = mocks(
            Case {
                ready: true,
                head_only_pass: true,
                unavailable,
                ..Default::default()
            },
            events.clone(),
        );
        let config = config();
        let mut options = options();
        options.no_changes = !unavailable;
        let outcome = builder
            .build(
                Request {
                    cwd: Path::new("/repo"),
                    config: &config,
                    options: &options,
                    viewer: vec![],
                    repository: Path::new("/repo"),
                    publication: None,
                },
                &mut transaction,
            )
            .map(|_| ())
            .map_err(|error| error.to_string());
        assert_eq!(
            (outcome, events.lock().unwrap().as_slice()),
            (Ok(()), expected),
            "unavailable base = {unavailable}"
        );
    }
}
