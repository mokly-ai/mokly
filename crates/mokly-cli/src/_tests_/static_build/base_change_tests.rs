//! A changed file of the base copy costs the comparison and never the head.

use std::sync::Arc;

use mokly_compare::error::Error;
use mokly_graph::error::GraphError;
use mokly_static::error;
use mokly_static::fingerprint::InputTreeMock;
use unimock::{MockFn, Unimock, matching};

use crate::build::{BuildChanges, CatalogueBuild};
use crate::cancellation::BuildCancellation;
use crate::redaction::Redactor;

use super::ready_tests::changes;
use super::support::{config, options};

#[test]
fn a_changed_base_file_makes_changes_unavailable_and_keeps_the_head() {
    for compared in [true, false] {
        let changed = || error::Error::BaseChanged {
            path: "data/value.txt".into(),
        };
        let verify = InputTreeMock::verify.next_call(matching!()).returns(Ok(()));
        let (inputs, comparison) = if compared {
            let BuildChanges::Ready(result) = changes() else {
                unreachable!()
            };
            (
                Unimock::new((
                    InputTreeMock::verify_base
                        .next_call(matching!())
                        .returns(Err(changed())),
                    verify,
                )),
                Arc::into_inner(result).ok_or(Error::UnsupportedManager),
            )
        } else {
            (
                Unimock::new(verify),
                Err(Error::Base {
                    commit: "a".repeat(40),
                    scripts_off: false,
                    source: Box::new(Error::Graph {
                        source: GraphError::base_changed("data/value.txt".into()),
                    }),
                }),
            )
        };
        let service = CatalogueBuild {
            inputs: Some(Arc::new(inputs)),
            cancellation: Arc::new(BuildCancellation::new(Arc::new(Unimock::new(())))),
            changes: Arc::new(Unimock::new(())),
            graphs: Arc::new(Unimock::new(())),
            config: Arc::new(Unimock::new(())),
            catalogue: Arc::new(Unimock::new(())),
        };
        let mut options = options();
        options.no_changes = false;
        let changes = service
            .settle_changes(&config(), &options, comparison, &mut Vec::new())
            .unwrap();
        let BuildChanges::Unavailable {
            base_commit,
            reason,
            diagnostics,
            ..
        } = changes
        else {
            panic!("Changes must be unavailable");
        };
        assert_eq!(base_commit, "a".repeat(40));
        assert_eq!(reason.as_str(), "base file changed during the build");
        assert_eq!(
            Redactor::default().redact(&diagnostics[0].message),
            "Base file changed during the build: data/value.txt. If the setup of the base does not write this file, delete the Mokly cache folder and build again."
        );
    }
}
