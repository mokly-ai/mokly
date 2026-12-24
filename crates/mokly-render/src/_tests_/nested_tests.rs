//! An inlining plugin cannot bypass a renderer exclusion through an intermediate file.

use std::collections::BTreeSet;
use std::path::Path;

use mokly_css::delivery_record::DeliveryRecord;
use mokly_css::resolver::ImportResolverMock;
use mokly_sidecar::methods::ModuleResolution;
use mokly_sidecar::results::{Dependency, DependencyKind};
use mokly_source_interface::tree::{FileKind, Node, SourceTreeMock};
use unimock::{MockFn, Unimock, matching};

use crate::error::RenderError;
use crate::postcss_nested::{Input, validate};
use crate::side::SideInputs;

/// The record of an earlier root that delivered one plain stylesheet.
fn delivered(file: &str) -> DeliveryRecord {
    DeliveryRecord {
        files: BTreeSet::from([file.into()]),
        ..Default::default()
    }
}

#[test]
fn nested_exclusions_fail_before_a_missing_plugin_dependency() {
    let mock = Unimock::new((
        SourceTreeMock::physical
            .each_call(matching!(_))
            .answers(&|_, path| Ok(Some(path.into()))),
        ImportResolverMock::resolve
            .next_call(matching!("styles/entry.css", "./middle.css"))
            .returns(Ok("styles/middle.css".into())),
        SourceTreeMock::project
            .next_call(matching!(_))
            .returns(Ok(Some(Node {
                identity: "/repo/styles/middle.css".into(),
                lexical_kind: FileKind::File,
                kind: FileKind::File,
            }))),
        SourceTreeMock::read
            .next_call(matching!(_))
            .returns(Ok(b"@import '../renderer.css';".to_vec())),
        ImportResolverMock::resolve
            .next_call(matching!("styles/middle.css", "../renderer.css"))
            .returns(Ok("renderer.css".into())),
    ));
    let dependencies = ["/repo/missing", "/repo/renderer.css"].map(|path| Dependency {
        source: None,
        kind: DependencyKind::File,
        path: path.into(),
        plugin: Some("inliner".into()),
        glob: None,
    });
    let side = SideInputs {
        dependency_aliases: Default::default(),
        vite_inputs: None,
        source_root: "/repo".into(),
        repository_roots: vec!["/repo".into()],
        module_resolution: ModuleResolution::default(),
        configuration_directory: String::new(),
        context: "test".into(),
        dependency_roots: Vec::new(),
    };
    let error = validate(&Input {
        tree: &mock,
        sources: &mock,
        resolver: &mock,
        root: Path::new("/repo"),
        side: &side,
        path: "styles/entry.css",
        source: "@import './middle.css';",
        excluded: &delivered("renderer.css"),
        dependencies: &dependencies,
    })
    .unwrap_err();
    assert!(
        matches!(error, RenderError::NestedImport { intermediate, plugin, .. } if intermediate == "styles/middle.css" && plugin == "inliner")
    );
}

#[test]
fn package_exclusions_use_selected_logical_names_before_repository_names() {
    for (physical, logical) in [
        ("/repo/app/node_modules/pkg/x.css", "node_modules/pkg/x.css"),
        (
            "/repo/node_modules/pkg/x.css",
            "node_modules/.mokly-roots/1/pkg/x.css",
        ),
    ] {
        let target = logical.to_owned();
        let mock = Unimock::new((
            SourceTreeMock::physical
                .each_call(matching!(_))
                .answers(&|_, path| Ok(Some(path.into()))),
            ImportResolverMock::resolve
                .next_call(matching!("entry.css", "./middle.css"))
                .returns(Ok("middle.css".into())),
            SourceTreeMock::project
                .next_call(matching!(_))
                .returns(Ok(Some(Node {
                    identity: "/repo/middle.css".into(),
                    kind: FileKind::File,
                    lexical_kind: FileKind::File,
                }))),
            SourceTreeMock::read
                .next_call(matching!(_))
                .returns(Ok(b"@import 'pkg/x.css';".to_vec())),
            ImportResolverMock::resolve
                .next_call(matching!("middle.css", "pkg/x.css"))
                .returns(Ok(target)),
        ));
        let side = SideInputs {
            source_root: "/repo".into(),
            repository_roots: vec!["/repo".into()],
            configuration_directory: "app".into(),
            dependency_roots: vec!["/repo/app/node_modules".into(), "/repo/node_modules".into()],
            dependency_aliases: Default::default(),
            vite_inputs: None,
            module_resolution: ModuleResolution::default(),
            context: "test".into(),
        };
        let dependencies = [Dependency {
            source: None,
            kind: DependencyKind::File,
            path: physical.into(),
            plugin: Some("inliner".into()),
            glob: None,
        }];
        let error = validate(&Input {
            tree: &mock,
            sources: &mock,
            resolver: &mock,
            root: Path::new("/repo"),
            side: &side,
            path: "entry.css",
            source: "@import './middle.css';",
            excluded: &delivered(logical),
            dependencies: &dependencies,
        })
        .unwrap_err();
        assert!(
            matches!(error, RenderError::NestedImport { excluded, intermediate, .. } if excluded == logical && intermediate == "middle.css")
        );
    }
}

#[test]
fn a_nested_import_through_a_package_link_reaches_the_delivered_real_file() {
    let mock = Unimock::new((
        SourceTreeMock::physical
            .each_call(matching!(_))
            .answers(&|_, path| {
                let linked = path.strip_prefix("/repo/node_modules/theme");
                Ok(Some(linked.map_or(path.into(), |file| {
                    Path::new("/repo/packages/theme").join(file)
                })))
            }),
        ImportResolverMock::resolve
            .next_call(matching!("entry.css", "./middle.css"))
            .returns(Ok("middle.css".into())),
        SourceTreeMock::project
            .next_call(matching!(_))
            .returns(Ok(Some(Node {
                identity: "/repo/middle.css".into(),
                kind: FileKind::File,
                lexical_kind: FileKind::File,
            }))),
        SourceTreeMock::read
            .next_call(matching!(_))
            .returns(Ok(b"@import 'theme/x.css';".to_vec())),
        ImportResolverMock::resolve
            .next_call(matching!("middle.css", "theme/x.css"))
            .returns(Ok("node_modules/theme/x.css".into())),
    ));
    let side = SideInputs {
        source_root: "/repo".into(),
        repository_roots: vec!["/repo".into()],
        configuration_directory: String::new(),
        dependency_roots: Vec::new(),
        dependency_aliases: Default::default(),
        vite_inputs: None,
        module_resolution: ModuleResolution::default(),
        context: "test".into(),
    };
    let error = validate(&Input {
        tree: &mock,
        sources: &mock,
        resolver: &mock,
        root: Path::new("/repo"),
        side: &side,
        path: "entry.css",
        source: "@import './middle.css';",
        excluded: &delivered("packages/theme/x.css"),
        dependencies: &[Dependency {
            source: None,
            kind: DependencyKind::File,
            path: "/repo/packages/theme/x.css".into(),
            plugin: Some("inliner".into()),
            glob: None,
        }],
    })
    .unwrap_err();
    assert!(
        matches!(error, RenderError::NestedImport { intermediate, .. } if intermediate == "middle.css")
    );
}
