//! A base proves the repository files that a render loaded.

use std::path::Path;
use std::sync::Arc;

use mokly_html::fragment::Fragment;
use mokly_source_interface::error::SourceError;
use mokly_source_interface::tree::{FileKind, Node, SourceTreeMock};
use unimock::{MockFn, Unimock, matching};

use super::{BaseFiles, LoadProof};
use crate::cache::Artifact;

type Files = &'static [(&'static str, &'static str)];

/// The sources of a base with these files and digests.
pub(crate) fn files(files: Files) -> Arc<BaseFiles> {
    base(files, None)
}

pub(crate) fn base(files: Files, number: Option<u64>) -> Arc<BaseFiles> {
    let tree = Unimock::new((
        SourceTreeMock::project
            .each_call(matching!(_))
            .answers(&|_, path| {
                Ok(Some(Node {
                    identity: path.into(),
                    lexical_kind: FileKind::File,
                    kind: FileKind::File,
                }))
            }),
        SourceTreeMock::digest
            .each_call(matching!(_))
            .answers_arc(Arc::new(move |_, path| {
                files
                    .iter()
                    .find(|(name, _)| path == Path::new("/repo").join(name))
                    .map(|(_, digest)| (*digest).into())
                    .ok_or_else(|| SourceError::Unavailable {
                        path: path.into(),
                        message: String::new(),
                    })
            })),
    ))
    .no_verify_in_drop();
    Arc::new(BaseFiles::new(Arc::new(tree), "/repo".into(), number))
}

fn fragment(loads: &[(&str, &str)]) -> Artifact {
    Artifact {
        bytes: Vec::new(),
        document: None,
        fragment: Some(Fragment {
            repository_loads: crate::cache_handle::repository_load_tests::loads(loads),
            ..Default::default()
        }),
        content_type: String::new(),
    }
}

#[test]
fn a_render_without_a_repository_file_needs_no_read() {
    assert_eq!(files(&[]).prove(&fragment(&[])), LoadProof::Equal);
}

#[test]
fn one_absent_file_outweighs_equal_and_other_files() {
    let base = files(&[("equal.js", "1"), ("other.js", "2")]);
    for (loads, proof) in [
        (&[("equal.js", "1")][..], LoadProof::Equal),
        (&[("equal.js", "1"), ("other.js", "1")], LoadProof::Changed),
        (&[("other.js", "1"), ("equal.js", "1")], LoadProof::Changed),
        (&[("absent.js", "1"), ("equal.js", "1")], LoadProof::Absent),
        (&[("other.js", "1"), ("absent.js", "1")], LoadProof::Absent),
    ] {
        assert_eq!(base.prove(&fragment(loads)), proof, "{loads:?}");
    }
}
