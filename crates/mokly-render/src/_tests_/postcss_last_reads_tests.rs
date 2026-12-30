//! The check of the read files records their state, so that a save after it counts too.

use std::path::Path;
use std::sync::Arc;
use std::sync::atomic::{AtomicI64, Ordering};

use mokly_model::material::digest;
use mokly_sidecar::postcss_evidence::{Evidence, Read};
use mokly_source_interface::read_states::{FileState, FileStatesMock, ReadStates};
use mokly_source_interface::tree::{FileKind, Node, SourceTreeMock};
use unimock::{MockFn, Unimock, matching};

use super::LastReads;

/// The plugin read a file through a link. The failure names the link and the real file.
#[test]
fn a_save_after_the_check_counts_under_the_link_and_the_real_name() {
    let evidence = Evidence {
        reads: vec![Read::WholeFile {
            path: "/repo/link.txt".into(),
            digest: digest(b"old"),
            identity: None,
        }],
        ..Evidence::default()
    };
    let mut reads = LastReads::default();
    reads.add(&evidence, |path| {
        path.strip_prefix("/repo/").map(str::to_owned)
    });
    let sources = Unimock::new((
        SourceTreeMock::project
            .each_call(matching!(_))
            .answers(&|_, _| {
                Ok(Some(Node {
                    identity: "/repo/real.txt".into(),
                    kind: FileKind::File,
                    lexical_kind: FileKind::Symlink,
                }))
            }),
        SourceTreeMock::digest_unretained
            .each_call(matching!(_))
            .answers(&|_, _| Ok(digest(b"old"))),
    ));
    let modified = Arc::new(AtomicI64::new(1));
    let clock = modified.clone();
    let files = Unimock::new(
        FileStatesMock::state
            .each_call(matching!(_))
            .answers_arc(Arc::new(move |_, _| {
                let time = clock.load(Ordering::Relaxed);
                Ok(Some(FileState::new("1:1", 3, time.into())))
            })),
    );
    let states = ReadStates::new(Arc::new(files));

    let replaced = reads.replaced(Path::new("/repo"), &sources, &states);

    assert!(replaced.is_empty(), "{replaced:?}");
    for path in ["/repo/link.txt", "/repo/real.txt"] {
        assert!(!states.changed(Path::new(path)), "{path}");
    }
    modified.store(2, Ordering::Relaxed);
    for path in ["/repo/link.txt", "/repo/real.txt"] {
        assert!(states.changed(Path::new(path)), "{path}");
    }
}
