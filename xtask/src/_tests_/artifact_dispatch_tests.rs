//! Artifact commands do not select a verification executor.

use std::path::Path;
use std::sync::Arc;

use unimock::{MockFn, Unimock, matching};

use crate::application::{Application, Xtask};
use crate::artifacts::{
    BuildFixtureNativeMock, BuildNativeMock, CheckGeneratedTypesMock, GenerateTypesMock,
};
use crate::cli::Command;
use crate::remote::gate::Gate;

#[test]
fn application_dispatches_native_build_and_type_generation() {
    let artifacts = Arc::new(Unimock::new((
        BuildNativeMock.next_call(matching!()).returns(Ok(())),
        BuildFixtureNativeMock
            .next_call(matching!((directory) if *directory == Path::new("/private")))
            .returns(Ok(())),
        GenerateTypesMock.next_call(matching!()).returns(Ok(())),
        CheckGeneratedTypesMock
            .next_call(matching!())
            .returns(Ok(())),
    )));
    let unused = Arc::new(Unimock::new(()));
    let application = Application {
        policy: Arc::new(Unimock::new(())),
        artifacts,
        gate: Gate::with_mocks(
            unused.clone(),
            unused.clone(),
            unused.clone(),
            unused.clone(),
            unused.clone(),
        ),
        check_runner: unused.clone(),
        rust_file_length_auditor: unused,
        workspace: "/fixture".into(),
    };
    application
        .run(Command::BuildNative {
            fixture_target: None,
        })
        .unwrap();
    application
        .run(Command::BuildNative {
            fixture_target: Some("/private".into()),
        })
        .unwrap();
    application.run(Command::GenerateTypes).unwrap();
    application.run(Command::CheckGeneratedTypes).unwrap();
}
