//! The sidecar records an absent lookup directory with no names. The stamp reads it the same way.

use std::collections::{BTreeMap, BTreeSet};
use std::io::{self, ErrorKind};
use std::path::Path;
use std::sync::Arc;

use mokly_source_interface::error::SourceError;
use mokly_source_interface::tree::SourceTreeMock;
use unimock::{MockFn, Unimock, matching};

use crate::input_stamp::InputStamp;

#[test]
fn an_absent_directory_matches_no_names_and_a_failed_read_or_a_link_does_not() {
    let stamp = InputStamp {
        memberships: BTreeMap::from([("/repo/absent".into(), Some(BTreeSet::new()))]),
        ..InputStamp::default()
    };
    for (kind, matches) in [
        (ErrorKind::NotFound, true),
        (ErrorKind::NotADirectory, false),
        (ErrorKind::PermissionDenied, false),
    ] {
        let tree = Unimock::new(
            SourceTreeMock::children
                .some_call(matching!((path) if *path == Path::new("/repo/absent")))
                .answers_arc(Arc::new(move |_, path: &Path| {
                    Err(SourceError::Io {
                        operation: "list directory",
                        path: path.into(),
                        source: io::Error::from(kind),
                    })
                })),
        );
        assert_eq!(stamp.matches(&tree), matches, "{kind:?}");
    }
}
