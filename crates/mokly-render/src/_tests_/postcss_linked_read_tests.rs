//! A base read of a repository file of the installation selects that file by its own path.

use std::collections::BTreeMap;
use std::path::Path;

use mokly_sidecar::methods::ModuleResolution;
use mokly_sidecar::postcss_evidence::{self, Evidence, Read};
use mokly_source_interface::tree::{FileKind, Node, SourceTreeMock};
use unimock::{MockFn, Unimock, matching};

use crate::postcss_inventory::Inventory;
use crate::postcss_read_inventory::collect;
use crate::side::SideInputs;
use crate::source_paths::linked_input;

#[test]
fn a_base_read_of_a_repository_file_keeps_the_path_and_the_root_of_the_read() {
    let side = SideInputs {
        source_root: "/base".into(),
        repository_roots: vec!["/head".into(), "/install".into()],
        dependency_roots: vec!["/install/node_modules".into()],
        dependency_aliases: BTreeMap::new(),
        vite_inputs: None,
        configuration_directory: String::new(),
        module_resolution: ModuleResolution::default(),
        context: "base".into(),
    };
    let tree = Unimock::new((
        SourceTreeMock::project
            .each_call(matching!(_))
            .answers(&|_, path| {
                let linked = [
                    (
                        "/head/node_modules/ui/unidentified.txt",
                        "/head/packages/ui/unidentified.txt",
                    ),
                    (
                        "/head/node_modules/far/unidentified.txt",
                        "/outside/unidentified.txt",
                    ),
                ];
                let target = linked.iter().find(|(link, _)| path == Path::new(link));
                Ok(Some(Node {
                    identity: target.map_or(path, |(_, file)| Path::new(file)).into(),
                    lexical_kind: FileKind::File,
                    kind: FileKind::File,
                }))
            }),
        SourceTreeMock::digest
            .each_call(matching!(_))
            .answers(&|_, _| Ok("late".into())),
    ));
    let read = |path: &str, canonical: Option<&str>| Read::WholeFile {
        path: path.into(),
        digest: "observed".into(),
        identity: canonical.map(|canonical| postcss_evidence::FileIdentity {
            object: "object".into(),
            canonical: Some(canonical.into()),
        }),
    };
    let unverified = |path: &str| Read::WholeFile {
        path: path.into(),
        digest: "observed".into(),
        identity: Some(postcss_evidence::FileIdentity {
            object: "object".into(),
            canonical: None,
        }),
    };
    let evidence = Evidence {
        reads: vec![
            read(
                "/install/node_modules/ui/linked.txt",
                Some("/install/packages/ui/linked.txt"),
            ),
            read(
                "/install/packages/ui/resolved.txt",
                Some("/install/packages/ui/resolved.txt"),
            ),
            read("/install/node_modules/ui/unidentified.txt", None),
            read("/head/packages/ui/unidentified.txt", None),
            read("/install/node_modules/plain/data.txt", None),
            read("/install/node_modules/far/unidentified.txt", None),
            read("/head/packages/ui/opaque.txt", Some("/outside/opaque.txt")),
            unverified("/head/packages/ui/other.txt"),
            read("/outside/link.txt", Some("/head/packages/ui/outside.txt")),
            read("/outside/opaque.txt", Some("/outside/opaque.txt")),
            read("/outside/unidentified.txt", None),
        ],
        ..Default::default()
    };
    let inventory = Inventory {
        inputs: BTreeMap::new(),
        plugin_inputs: BTreeMap::new(),
        directories: Vec::new(),
    };
    let root = Path::new("/head");
    let result = collect(
        &tree,
        root,
        &side,
        &inventory,
        &evidence,
        &Default::default(),
    );
    let paths: Vec<_> = result
        .inputs
        .keys()
        .map(|name| linked_input(&side.repository_roots, root, &root.join(name)).ok_or(name))
        .collect();
    assert_eq!(
        paths,
        [
            Ok("/head/packages/ui/outside.txt".into()),
            Ok("/head/packages/ui/unidentified.txt".into()),
            Ok("/install/node_modules/ui/linked.txt".into()),
            Ok("/install/node_modules/ui/unidentified.txt".into()),
            Ok("/install/packages/ui/resolved.txt".into()),
            Err(&"node_modules/plain/data.txt".to_owned()),
        ]
    );
}
