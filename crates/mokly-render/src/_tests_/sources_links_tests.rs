//! The links of a commit lead where they lead in a working tree.

use std::fs;
use std::path::{Path, PathBuf};
use std::sync::Arc;

use mokly_catalogue::working_tree::WorkingTree;
use mokly_source_interface::error::Result;
use mokly_source_interface::tree::{Child, LINK_LIMIT, Node, SourceTree};
use tempfile::TempDir;
use unimock::Unimock;

use crate::sources::SideTree;

/// The files of a commit. As in a Git tree, no projection follows a link.
struct Commit;

impl SourceTree for Commit {
    fn project(&self, path: &Path) -> Result<Option<Node>> {
        let folder = path.parent().unwrap();
        if dunce::canonicalize(folder).ok().as_deref() != Some(folder) {
            return Ok(None);
        }
        let Ok(metadata) = fs::symlink_metadata(path) else {
            return Ok(None);
        };
        let children = WorkingTree.children(folder)?;
        let name = path.file_name().unwrap().to_string_lossy();
        let child = children.into_iter().find(|child| child.name == name);
        Ok(child.map(|child| {
            assert_eq!(
                metadata.is_symlink(),
                child.kind == mokly_source_interface::tree::FileKind::Symlink
            );
            Node {
                identity: path.into(),
                lexical_kind: child.kind,
                kind: child.kind,
            }
        }))
    }
    fn link(&self, path: &Path) -> Result<Option<PathBuf>> {
        WorkingTree.link(path)
    }
    fn children(&self, path: &Path) -> Result<Vec<Child>> {
        WorkingTree.children(path)
    }
    fn non_native_paths(&self, path: &Path) -> Result<Vec<String>> {
        WorkingTree.non_native_paths(path)
    }
    fn read(&self, path: &Path) -> Result<Vec<u8>> {
        WorkingTree.read(path)
    }
}

struct Repository {
    _directory: TempDir,
    root: PathBuf,
}

impl Repository {
    fn new() -> Self {
        let directory = tempfile::tempdir().unwrap();
        let root = dunce::canonicalize(directory.path()).unwrap().join("repo");
        fs::create_dir(&root).unwrap();
        let repository = Self {
            _directory: directory,
            root,
        };
        for file in [
            "libs/tokens/x.css",
            "node_modules/theme/x.css",
            "../outside/x.css",
        ] {
            let file = repository.root.join(file);
            fs::create_dir_all(file.parent().unwrap()).unwrap();
            fs::write(file, "").unwrap();
        }
        repository
    }

    fn link(&self, name: &str, target: &str) {
        let link = self.root.join(name);
        fs::create_dir_all(link.parent().unwrap()).unwrap();
        #[cfg(unix)]
        std::os::unix::fs::symlink(target, link).unwrap();
        #[cfg(windows)]
        {
            let target = target.replace('/', "\\");
            if target.ends_with(".css") {
                std::os::windows::fs::symlink_file(target, link).unwrap();
            } else {
                std::os::windows::fs::symlink_dir(target, link).unwrap();
            }
        }
    }

    /// Links that lead one to the next, and at last to `libs/tokens`.
    fn chain(&self, name: &str, length: usize) {
        for index in 1..length {
            self.link(&format!("{name}{index}"), &format!("{name}{}", index + 1));
        }
        self.link(&format!("{name}{length}"), "libs/tokens");
    }

    fn side(&self, pinned: bool) -> SideTree {
        SideTree {
            _base: None,
            sources: if pinned {
                Arc::new(Commit)
            } else {
                Arc::new(WorkingTree)
            },
            dependencies: Arc::new(WorkingTree),
            usage: Arc::new(Unimock::new(())),
            aliases: Default::default(),
            root: self.root.clone(),
            dependency_roots: vec![self.root.join("node_modules")],
            repository_roots: vec![self.root.clone()],
            pinned,
        }
    }

    /// The physical path on both sides, from the repository root.
    fn physical(&self, path: &str) -> [Result<Option<PathBuf>>; 2] {
        [false, true].map(|pinned| {
            let real = self.side(pinned).physical(&self.root.join(path))?;
            Ok(real.map(|real| {
                real.strip_prefix(&self.root)
                    .map(PathBuf::from)
                    .unwrap_or(real)
            }))
        })
    }
}

#[test]
fn a_committed_link_leads_where_it_leads_in_the_working_tree() {
    let repository = Repository::new();
    repository.link("links/tokens", "../libs/tokens");
    repository.link("packages/tokens", "../links/tokens");
    repository.link("packages/turn", "tokens/../tokens");
    repository.link("packages/x.css", "../libs/tokens/x.css");
    repository.link("packages/theme", "../node_modules/theme");
    repository.link("node_modules/tokens", "../packages/tokens");
    repository.link(
        "packages/absolute",
        repository.root.join("links/tokens").to_str().unwrap(),
    );
    repository.chain("chain", LINK_LIMIT);
    for (path, real) in [
        ("packages/tokens/x.css", Some("libs/tokens/x.css")),
        ("packages/turn/x.css", Some("libs/tokens/x.css")),
        ("packages/absolute/x.css", Some("libs/tokens/x.css")),
        ("packages/x.css", Some("libs/tokens/x.css")),
        ("packages/theme/x.css", Some("node_modules/theme/x.css")),
        ("node_modules/tokens/x.css", Some("libs/tokens/x.css")),
        ("chain1/x.css", Some("libs/tokens/x.css")),
        ("packages/tokens/absent.css", None),
    ] {
        let real = real.map(PathBuf::from);
        for side in repository.physical(path) {
            assert_eq!(side.unwrap(), real, "{path}");
        }
    }
}

#[test]
fn a_loop_and_a_chain_above_the_limit_fail_as_in_the_working_tree() {
    let repository = Repository::new();
    repository.link("ping", "pong");
    repository.link("pong", "ping");
    repository.chain("chain", LINK_LIMIT + 1);
    for path in ["ping/x.css", "chain1/x.css"] {
        for side in repository.physical(path) {
            assert!(side.unwrap_err().is_symlink_error(), "{path}");
        }
    }
}

#[test]
fn a_committed_link_out_of_the_repository_gives_no_file() {
    let repository = Repository::new();
    repository.link("packages/outside", "../../outside");
    let [_, base] = repository.physical("packages/outside/x.css");
    assert_eq!(base.unwrap(), None);
}
