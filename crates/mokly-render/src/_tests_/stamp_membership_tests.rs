//! The sidecar records no names for a path that holds no directory. The stamp reads it the same
//! way.

use std::collections::{BTreeMap, BTreeSet};
use std::io::{self, ErrorKind};
use std::path::Path;
use std::sync::Arc;

use mokly_source_interface::error::SourceError;
use mokly_source_interface::tree::{FileKind, Node, SourceTreeMock};
use unimock::{MockFn, Unimock, matching};

use super::InputStamp;

#[test]
fn a_path_without_a_directory_matches_no_names_and_a_failed_read_or_a_link_does_not() {
    let stamp = InputStamp {
        memberships: BTreeMap::from([("/repo/absent".into(), Some(BTreeSet::new()))]),
        ..InputStamp::default()
    };
    for (failure, node, matches) in [
        (ErrorKind::NotFound, None, true),
        (ErrorKind::NotADirectory, None, true),
        (ErrorKind::NotADirectory, Some(FileKind::File), true),
        (ErrorKind::NotADirectory, Some(FileKind::Directory), false),
        (ErrorKind::PermissionDenied, None, false),
    ] {
        let tree = Unimock::new((
            SourceTreeMock::children
                .some_call(matching!((path) if *path == Path::new("/repo/absent")))
                .answers_arc(Arc::new(move |_, path: &Path| {
                    Err(SourceError::Io {
                        operation: "list directory",
                        path: path.into(),
                        source: io::Error::from(failure),
                    })
                })),
            SourceTreeMock::project.stub(|each| {
                each.call(matching!(_))
                    .answers_arc(Arc::new(move |_, path: &Path| {
                        Ok(node.map(|kind| Node {
                            identity: path.into(),
                            kind,
                            lexical_kind: FileKind::Symlink,
                        }))
                    }));
            }),
        ))
        .no_verify_in_drop();
        assert_eq!(stamp.matches(&tree), matches, "{failure:?} {node:?}");
    }
}
