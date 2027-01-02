//! Witnesses select the file that the read opened, not an equal name on another side.

use std::collections::{BTreeMap, BTreeSet};
use std::path::Path;
use std::sync::Arc;

use mokly_compare::cache_types::Lease;
use mokly_compare::dependency_types::{Resolved, Tier};
use mokly_source_interface::read_evidence::{FileIdentity, ReadBaseline};
use mokly_source_interface::tree::{FileKind, Node, SourceTree, SourceTreeMock};
use unimock::{MockFn, Unimock, matching};

use crate::dependency_usage::DependencyUsageMock;
use crate::side::BaseSide;
use crate::source_paths::{self, SOURCE_INPUT_PREFIX};
use crate::sources::SideTree;

#[test]
fn repository_witnesses_bypass_dependency_root_aliases() {
    let tree = SideTree {
        _base:None, root:"/repo".into(), dependency_roots:vec!["/repo/app/node_modules".into()],
        repository_roots:vec!["/repo".into()], aliases:BTreeMap::new(),
        sources:Arc::new(Unimock::new(SourceTreeMock::observe_inputs.next_call(matching!((path, _) if *path == Path::new("/repo/node_modules/workspace/tokens.txt"))).returns(Ok(())))),
        dependencies:Arc::new(Unimock::new(())),usage:Arc::new(Unimock::new(())),
        pinned: true,
    };
    tree.observe_input(
        &Path::new("/repo").join(format!(
            "{SOURCE_INPUT_PREFIX}node_modules/workspace/tokens.txt"
        )),
        &ReadBaseline::ObservedWholeFile("old".into()),
    )
    .unwrap();
}

#[test]
fn secondary_package_roots_keep_a_virtual_parent_without_a_primary_installation() {
    let tree = SideTree {
        _base: None,
        root: "/repo".into(),
        dependency_roots: vec!["/repo/node_modules".into(), "/repo/app/node_modules".into()],
        repository_roots: vec!["/repo".into()],
        aliases: BTreeMap::new(),
        sources: Arc::new(Unimock::new(())),
        dependencies: Arc::new(Unimock::new(())),
        usage: Arc::new(Unimock::new(())),
        pinned: false,
    };
    for path in ["/repo/node_modules", "/repo/node_modules/.mokly-roots"] {
        let node = tree.project(Path::new(path)).unwrap().unwrap();
        assert_eq!(node.kind, FileKind::Directory);
        assert_eq!(node.identity, Path::new(path));
    }
}

#[test]
fn a_base_witness_of_an_installed_link_is_observed_at_the_file_that_it_read() {
    let read = witness("/head/packages/ui/package.json", "installed-object");
    let expected = read.clone();
    let dependencies = Unimock::new(
        SourceTreeMock::observe_input
            .next_call(matching!(_, _))
            .answers_arc(Arc::new(move |_, path, baseline| {
                assert_eq!(path, Path::new("/head/packages/ui/package.json"));
                assert_eq!(baseline, &expected);
                Ok(())
            })),
    );
    observe_on_base(
        dependencies,
        linked_read("/head/packages/ui/package.json"),
        &source_input("packages/ui/package.json"),
        read,
    );
}

#[test]
fn a_base_read_through_a_link_is_recorded_at_the_path_of_the_read() {
    let file = Path::new("/head/node_modules/ui/data.txt");
    let whole = witness("/head/packages/ui/data.txt", "installed-object");
    let range = ReadBaseline::ObservedRange {
        offset: 0,
        length: 1,
        requested: Some(1),
        digest: "pinned".into(),
        identity: whole.identity().cloned(),
    };
    for read in [whole, range] {
        let dependencies = Unimock::new(
            SourceTreeMock::observe_inputs
                .next_call(
                    matching!((path, _) if *path == Path::new("/head/node_modules/ui/data.txt")),
                )
                .returns(Ok(())),
        );
        observe_on_base(
            dependencies,
            linked_read("/head/node_modules/ui/data.txt"),
            &source_paths::linked_name(&["/head".into()], file).unwrap(),
            read,
        );
    }
}

#[test]
fn a_base_witness_of_the_extracted_copy_keeps_the_pinned_comparison() {
    for (object, pinned) in [
        ("base-object", Some("pinned")),
        ("replaced-object", None::<&str>),
    ] {
        let dependencies = Unimock::new((
            SourceTreeMock::project
                .each_call(matching!(_))
                .answers(&|_, path| {
                    assert_eq!(path, Path::new("/base/packages/ui/package.json"));
                    Ok(Some(Node {
                        identity: path.into(),
                        lexical_kind: FileKind::File,
                        kind: FileKind::File,
                    }))
                }),
            SourceTreeMock::file_object
                .each_call(matching!(_))
                .answers(&|_, _| Ok(Some("base-object".into()))),
            SourceTreeMock::observe_pinned_input
                .next_call(matching!(_, _, _, _))
                .answers_arc(Arc::new(move |_, path, name, _, digest| {
                    assert_eq!(path, Path::new("/base/packages/ui/package.json"));
                    assert_eq!(name, Path::new("packages/ui/package.json"));
                    assert_eq!(digest, pinned);
                    Ok(())
                })),
        ));
        observe_on_base(
            dependencies,
            Unimock::new(()),
            &source_input("packages/ui/package.json"),
            witness("/base/packages/ui/package.json", object),
        );
    }
}

fn witness(canonical: &str, object: &str) -> ReadBaseline {
    ReadBaseline::ObservedFile {
        digest: "pinned".into(),
        identity: FileIdentity {
            object: object.into(),
            canonical: Some(canonical.into()),
        },
    }
}

fn source_input(name: &str) -> String {
    format!("{SOURCE_INPUT_PREFIX}{name}")
}

fn linked_read(file: &'static str) -> Unimock {
    Unimock::new(
        DependencyUsageMock::linked_read
            .next_call(
                matching!((path, read) if *path == Path::new(file) && read.digest() == "pinned"),
            )
            .returns(()),
    )
}

fn observe_on_base(dependencies: Unimock, usage: Unimock, name: &str, read: ReadBaseline) {
    let tree = SideTree {
        _base: Some(Arc::new(BaseSide {
            working_root: "/head".into(),
            sources: Arc::new(Lease {
                directory: "/base".into(),
                guard: Box::new(Unimock::new(())),
            }),
            dependencies: Resolved {
                tier: Tier::Working,
                node_modules: "/head/node_modules".into(),
                module_resolution: Default::default(),
                warning: None,
                lease: None,
                repository_roots: vec!["/head".into()],
            },
            cache_namespace: None,
            identity: "base".into(),
        })),
        root: "/head".into(),
        dependency_roots: vec!["/head/node_modules".into()],
        repository_roots: vec!["/head".into()],
        aliases: BTreeMap::new(),
        sources: Arc::new(
            Unimock::new(
                SourceTreeMock::digest
                    .each_call(matching!(_))
                    .answers(&|_, _| Ok("pinned".into())),
            )
            .no_verify_in_drop(),
        ),
        dependencies: Arc::new(dependencies),
        usage: Arc::new(usage),
        pinned: true,
    };
    let path = Path::new("/head").join(name);
    tree.observe_inputs(&path, &BTreeSet::from([read])).unwrap();
}
