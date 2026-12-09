//! In-memory source tree for HTML catalogue tests.

use std::collections::BTreeMap;
use std::path::PathBuf;
use std::sync::Arc;

use mokly_source_interface::tree::{Child, FileKind, Node, SourceTree, SourceTreeMock};
use unimock::{MockFn, Unimock, matching};

/// Mock path projection, directory listing, and file reads over the fixture files.
pub(super) fn mock_source_tree(files: BTreeMap<PathBuf, String>) -> Arc<dyn SourceTree> {
    let files = Arc::new(files);
    let projection = files.clone();
    let children = files.clone();
    let reads = files;
    Arc::new(Unimock::new((
        SourceTreeMock::project
            .each_call(matching!(_))
            .answers_arc(Arc::new(move |_, path| {
                let kind = if projection.contains_key(path) {
                    Some(FileKind::File)
                } else if projection.keys().any(|file| file.starts_with(path)) {
                    Some(FileKind::Directory)
                } else {
                    None
                };
                Ok(kind.map(|kind| Node {
                    identity: path.into(),
                    lexical_kind: kind,
                    kind,
                }))
            })),
        SourceTreeMock::children
            .each_call(matching!(_))
            .answers_arc(Arc::new(move |_, path| {
                let mut found = BTreeMap::new();
                for file in children.keys() {
                    if let Ok(relative) = file.strip_prefix(path) {
                        let mut parts = relative.components();
                        if let Some(name) = parts.next() {
                            let kind = if parts.next().is_some() {
                                FileKind::Directory
                            } else {
                                FileKind::File
                            };
                            found.insert(name.as_os_str().to_str().unwrap().to_owned(), kind);
                        }
                    }
                }
                Ok(found
                    .into_iter()
                    .map(|(name, kind)| Child { name, kind })
                    .collect())
            })),
        SourceTreeMock::non_native_paths
            .each_call(matching!(_))
            .answers(&|_, _| Ok(Vec::new())),
        SourceTreeMock::read
            .each_call(matching!(_))
            .answers_arc(Arc::new(move |_, path| Ok(reads[path].as_bytes().to_vec()))),
    )))
}
