//! Follow links that lead between the commit of a base side and its installation.

use std::ffi::OsString;
use std::io;
use std::iter;
use std::path::{Component, Path, PathBuf};

use mokly_compare::ancestor_roots;
use mokly_source_interface::error::{Result, SourceError};
use mokly_source_interface::tree::{FileKind, LINK_LIMIT, Node, SourceTree};

use crate::source_paths::{self, INSTALLED_INPUT_PREFIX};
use crate::sources::SideTree;

/// The tree that holds a path, with the path in that tree.
pub(crate) enum Place {
    Source(PathBuf),
    Installed(PathBuf),
}

impl SideTree {
    /// Whether a node is a link of a commit, which its tree does not follow.
    pub(crate) fn led(&self, node: &Node) -> bool {
        self.pinned && node.kind == FileKind::Symlink
    }

    /// The tracked source of a logical dependency name, but no link.
    pub(crate) fn tracked(&self, path: &Path) -> Result<Option<PathBuf>> {
        let source = self.source(path)?;
        Ok(source
            .filter(|(_, node)| !self.led(node))
            .map(|(source, _)| source))
    }

    /// Whether the links of a commit, not only those on disk, decide where a logical path
    /// leads. A reserved name of the installation addresses the disk.
    pub(crate) fn committed(&self, logical: &Path) -> bool {
        self.pinned && !logical.starts_with(self.root.join(INSTALLED_INPUT_PREFIX))
    }

    /// The node of a repository path. As in the working tree, a path below a linked folder names
    /// the file in the real folder. No reader takes a file through such a path.
    pub(crate) fn repository_node(&self, path: &Path) -> Result<Option<Node>> {
        let node = self.sources.project(path)?;
        if node.is_some() || !self.pinned {
            return Ok(node);
        }
        match self.physical_file(path)? {
            Some(real) if real != path => self.project(&real),
            _ => Ok(None),
        }
    }

    /// Where the installed path of a logical one leads. A path that stays in the installation
    /// keeps its links.
    pub(crate) fn installed(&self, logical: &Path, path: &Path) -> Result<Place> {
        let node = self.dependencies.project(path);
        if !self.committed(logical) {
            let source = node?.and_then(|node| self.source_alias(&node.identity));
            return Ok(source.map_or_else(|| Place::Installed(path.into()), Place::Source));
        }
        let place = self.place(path)?;
        if let (Place::Installed(file), Ok(Some(node))) = (&place, &node)
            && (node.identity == *file
                || self
                    .dependencies
                    .project(file)?
                    .is_some_and(|real| real.identity == node.identity))
        {
            return Ok(Place::Installed(path.into()));
        }
        Ok(place)
    }

    /// Follow the links of a path as in a checkout of the commit. Each committed link has its
    /// target from the commit, and a link of the installation has its target from the disk.
    pub(crate) fn place(&self, path: &Path) -> Result<Place> {
        let (mut reached, mut steps) = self.start(path)?;
        let mut links = 0;
        // An installed link leads to the installed copy, also when the commit has the file.
        let mut copies = false;
        loop {
            let place = self.holder(&reached, copies)?;
            let (tree, file) = match &place {
                Place::Source(file) => (&self.sources, file),
                Place::Installed(file) => (&self.dependencies, file),
            };
            let target = tree.link(file)?;
            // The next step starts from the folder that takes the place of the reached one.
            reached.clone_from(file);
            if let Some(target) = target {
                copies = matches!(place, Place::Installed(_));
                links += 1;
                if links > LINK_LIMIT {
                    return Err(SourceError::link_loop("follow link", path));
                }
                if target.is_absolute() {
                    let rest = steps;
                    (reached, steps) = self.start(&target)?;
                    steps.splice(0..0, rest);
                } else {
                    reached.pop();
                    steps.extend(self::steps(&target));
                }
            } else if steps.is_empty() {
                return Ok(place);
            } else if steps.last().is_some_and(|step| step == "..")
                && tree
                    .project(file)?
                    .is_none_or(|node| node.kind != FileKind::Directory)
            {
                return Err(SourceError::Io {
                    operation: "follow link",
                    path: path.into(),
                    source: io::ErrorKind::NotADirectory.into(),
                });
            }
            while steps.pop_if(|step| step == "..").is_some() {
                reached.pop();
            }
            reached.extend(steps.pop());
        }
    }

    /// The folders that hold the repository of this side.
    fn repositories(&self) -> impl Iterator<Item = &Path> {
        iter::once(&self.root)
            .chain(&self.repository_roots)
            .map(PathBuf::as_path)
    }

    /// The nearest root above an absolute path, and the steps from it. A root is a real folder,
    /// so no link above it counts.
    fn start(&self, path: &Path) -> Result<(PathBuf, Vec<OsString>)> {
        let roots = || {
            let installations = self.dependency_roots.iter().map(PathBuf::as_path);
            installations
                .chain([self.installation()])
                .chain(self.repositories())
        };
        let nearest = roots()
            .filter(|root| path.starts_with(root))
            .max_by_key(|root| root.components().count());
        if let Some(root) = nearest {
            let below = path.strip_prefix(root).unwrap_or(path);
            return Ok((root.into(), steps(below)));
        }
        // Windows has more than one name for a folder.
        #[cfg(windows)]
        for above in path.ancestors() {
            if let Some(node) = self.dependencies.project(above)?
                && roots().any(|root| root == node.identity)
            {
                let below = path.strip_prefix(above).unwrap_or(Path::new(""));
                return Ok((node.identity, steps(below)));
            }
        }
        let volume = path.ancestors().last().unwrap_or(path);
        Ok((volume.into(), steps(path)))
    }

    /// The tree that holds a real path. A tracked entry comes before an installed one, but not
    /// before one of the `copies` in the installation.
    fn holder(&self, path: &Path, copies: bool) -> Result<Place> {
        let below = |root: &Path| {
            let below = path.strip_prefix(root).ok()?;
            Some(below.to_string_lossy().replace('\\', "/"))
        };
        let mut installations = self.dependency_roots.iter().enumerate();
        let name = installations.find_map(|(index, root)| {
            let below = below(root)?;
            Some(format!("{}/{below}", ancestor_roots::logical(index)))
        });
        let name = name.or_else(|| {
            let below = self.repositories().find_map(below)?;
            Some(source_paths::logical_source(&self.aliases, &below).unwrap_or(below))
        });
        let Some(name) = name else {
            return Ok(Place::Installed(path.into()));
        };
        let logical = self.root.join(name.trim_end_matches('/'));
        let Some((_, installed, _)) = self.mapped(&logical) else {
            return Ok(Place::Source(logical));
        };
        if copies || self.dependency_roots.contains(&installed) {
            return Ok(Place::Installed(installed));
        }
        let source = self.source(&logical)?;
        Ok(source.map_or(Place::Installed(installed), |(source, _)| {
            Place::Source(source)
        }))
    }
}

/// The steps of a path from its root, the first one last.
fn steps(path: &Path) -> Vec<OsString> {
    let steps = path.components().rev().filter_map(|step| match step {
        Component::Normal(_) | Component::ParentDir => Some(step.as_os_str().into()),
        _ => None,
    });
    steps.collect()
}

#[cfg(test)]
#[path = "_tests_/sources_links_tests.rs"]
mod sources_links_tests;
