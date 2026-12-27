//! The Git adapter gives the target of a link once, and none for another entry.

use std::collections::BTreeMap;
use std::path::{Path, PathBuf};
use std::sync::Arc;

use mokly_git::identity::{ObjectId, RepoPath};
use mokly_git::tree::{Entry, Mode};
use mokly_source_interface::tree::SourceTree;
use unimock::{MockFn, Unimock, matching};

use crate::git_tree::GitTree;
use crate::sources::{SourcesMock, TreeIndex};

#[test]
fn reads_each_link_target_once_and_gives_none_for_another_entry() {
    let entries = [
        ("libs", Mode::Directory),
        ("libs/x.css", Mode::File),
        ("tokens", Mode::Symlink),
        ("unusable", Mode::Symlink),
    ]
    .map(|(name, mode)| {
        let path = RepoPath::parse(name).unwrap();
        let entry = Entry {
            path: path.clone(),
            mode,
            size: 4,
            object: ObjectId::parse(&"a".repeat(40)).unwrap(),
        };
        (path, entry)
    });
    let index = Arc::new(TreeIndex {
        entries: BTreeMap::from(entries),
    });
    let sources = Unimock::new((
        SourcesMock::index
            .each_call(matching!())
            .answers_arc(Arc::new(move |_| Ok(index.clone()))),
        SourcesMock::read_link
            .next_call(matching!((path) if path.as_str() == "tokens"))
            .returns(Ok(b"libs/../libs".to_vec())),
        SourcesMock::read_link
            .next_call(matching!((path) if path.as_str() == "unusable"))
            .returns(Ok(b"li\0bs".to_vec())),
    ));
    let tree: &dyn SourceTree = &GitTree::new(PathBuf::from("/repo"), Arc::new(sources), 4096);
    let link = |path: &str| tree.link(&Path::new("/repo").join(path)).unwrap();
    for _ in 0..2 {
        assert_eq!(link("tokens"), Some(PathBuf::from("libs/../libs")));
        assert_eq!(link("unusable"), None);
    }
    for path in ["", "libs", "libs/x.css", "absent", "tokens/x.css"] {
        assert_eq!(link(path), None, "{path}");
    }
}
