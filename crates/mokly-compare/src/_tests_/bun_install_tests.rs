//! A Bun install runs in its root and removes its private cache afterwards.

use std::collections::BTreeMap;
use std::path::Path;
use std::sync::Arc;
use std::time::Duration;

use mokly_git::control::ClockMock;
use mokly_git::identity::RepoPath;
use mokly_sidecar::methods::ModuleResolution;
use unimock::{MockFn, Unimock, matching};

use crate::cache_types::{Builder, StorageMock};
use crate::commands::CommandsMock;
use crate::comparison_steps::{Step, StepsMock};
use crate::dependencies::DependencyTiers;
use crate::dependency_types::Request;
use crate::inputs::Inputs;
use crate::install::Install;
use crate::manager_plan;

#[test]
fn a_bun_install_runs_in_its_root_and_removes_its_private_cache() {
    let base = Inputs {
        files: [
            ("app/package.json", "{}"),
            ("app/bun.lock", r#"{"lockfileVersion": 1, "packages": {}}"#),
        ]
        .into_iter()
        .map(|(path, bytes)| (RepoPath::parse(path).unwrap(), bytes.as_bytes().to_vec()))
        .collect(),
        objects: BTreeMap::new(),
    };
    let mut root = manager_plan::roots(&base, &["app".into()])
        .unwrap()
        .remove(0);
    root.version = "1.2.0".into();
    let request = Request {
        base,
        head: Inputs::default(),
        source_root: "/base".into(),
        unmapped_directories: vec![],
        used_directories: Vec::new(),
        install_scripts: false,
        source_identity: "commit".into(),
        head_root: "/repo".into(),
        configuration: RepoPath::parse("mokly.config.json").unwrap(),
        resolution: ModuleResolution::default(),
    };
    let owner = DependencyTiers {
        steps: Arc::new(Unimock::new(
            StepsMock::step.next_call(matching!(Step::Installing)).returns(()),
        )),
        cache: Arc::new(Unimock::new(())),
        storage: Arc::new(Unimock::new((
            StorageMock::copy
                .next_call(matching!(_, _, 1000))
                .returns(Ok(())),
            StorageMock::remove
                .next_call(matching!((path) if *path == Path::new("/install/app/.bun-cache")))
                .returns(Ok(())),
        ))),
        commands: Arc::new(Unimock::new(
            CommandsMock::run
                .next_call(matching!((command) if command.program == "bun" && command.directory == Path::new("/install/app") && command.cache.is_none()))
                .returns(Ok(vec![])),
        )),
        clock: Arc::new(Unimock::new(
            ClockMock::now
                .next_call(matching!())
                .returns(Duration::ZERO),
        )),
        timeout: Duration::from_secs(100),
        install_bytes: 1000,
    };
    let builder: &dyn Builder = &Install {
        request: &request,
        owner: &owner,
        roots: vec![root],
        deadline: Duration::from_secs(100),
        node: None,
    };
    builder.build(Path::new("/install")).unwrap();
}
