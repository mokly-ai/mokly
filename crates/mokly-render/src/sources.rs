//! Map logical dependency graph names to the selected installation for this side.

use std::collections::{BTreeMap, BTreeSet};
use std::path::{Path, PathBuf};
use std::sync::Arc;

use mokly_catalogue::config_types::ResolvedConfig;
use mokly_compare::ancestor_roots::dependency_directory;
use mokly_source_interface::error::Result;
use mokly_source_interface::read_evidence::ReadBaseline;
use mokly_source_interface::stream::SourceStream;
use mokly_source_interface::tree::{Child, Node, SourceTree};

use crate::dependency_usage::DependencyUsage;
use crate::runtime::Runtime;
use crate::side::{BaseSide, SideInputs, dependency_roots};
use crate::source_paths::{self, INSTALLED_INPUT_PREFIX};
use crate::sources_links::Place;

/// Dependency paths retain logical names while source bytes use their own tree.
#[derive(Clone)]
pub(crate) struct SideTree {
    pub(crate) _base: Option<Arc<BaseSide>>,
    pub(crate) sources: Arc<dyn SourceTree>,
    pub(crate) dependencies: Arc<dyn SourceTree>,
    pub(crate) usage: Arc<dyn DependencyUsage>,
    pub(crate) aliases: BTreeMap<String, String>,
    pub(crate) root: PathBuf,
    pub(crate) dependency_roots: Vec<PathBuf>,
    pub(crate) repository_roots: Vec<PathBuf>,
    /// Whether the sources are a commit. Each committed link then has its target from the
    /// commit, because the disk holds the links of another version.
    pub(crate) pinned: bool,
}

pub(crate) enum SourceOrigin {
    Repository,
    Dependency,
}

impl SideTree {
    /// The folder that holds the installations of importer directories by their
    /// repository-relative paths.
    pub(crate) fn installation(&self) -> &Path {
        self._base
            .as_ref()
            .and_then(|base| base.dependencies.node_modules.parent())
            .unwrap_or(&self.root)
    }

    pub(crate) fn mapped(&self, path: &Path) -> Option<(PathBuf, PathBuf, PathBuf)> {
        let relative = path.strip_prefix(&self.root).ok()?;
        let text = relative.to_string_lossy().replace('\\', "/");
        let text = text.strip_prefix(INSTALLED_INPUT_PREFIX).unwrap_or(&text);
        if !text.starts_with("node_modules/") && text != "node_modules" {
            let directory = dependency_directory(text)?;
            let root = self.installation();
            return Some((root.join(directory), root.join(text), relative.to_owned()));
        }
        let rest = if text == "node_modules" {
            ""
        } else {
            text.strip_prefix("node_modules/")?
        };
        let (index, rest) = if let Some(rest) = rest.strip_prefix(".mokly-roots/") {
            let (index, rest) = rest.split_once('/').unwrap_or((rest, ""));
            (index.parse::<usize>().ok()?, rest)
        } else {
            (0, rest)
        };
        if !rest.is_empty() && rest.split('/').any(|part| matches!(part, "" | "." | "..")) {
            return None;
        }
        let root = self.dependency_roots.get(index)?;
        Some((root.clone(), root.join(rest), relative.to_owned()))
    }

    pub(crate) fn source(&self, path: &Path) -> Result<Option<(PathBuf, Node)>> {
        if let Some(source) = source_paths::repository_input(&self.root, path) {
            return Ok(self.sources.project(&source)?.map(|node| (source, node)));
        }
        if self._base.is_none() {
            return Ok(None);
        }
        let Ok(relative) = path.strip_prefix(&self.root) else {
            return Ok(None);
        };
        source_paths::source_node(
            self.sources.as_ref(),
            &self.root,
            &self.aliases,
            &relative.to_string_lossy().replace('\\', "/"),
        )
    }

    pub(crate) fn selected(&self, path: &Path) -> Result<(&dyn SourceTree, PathBuf, SourceOrigin)> {
        if let Some(source) = source_paths::repository_input(&self.root, path) {
            return Ok((self.sources.as_ref(), source, SourceOrigin::Repository));
        }
        if let Some(file) = self.linked(path) {
            return Ok((self.dependencies.as_ref(), file, SourceOrigin::Dependency));
        }
        if let Some(source) = self.tracked(path)? {
            return Ok((self.sources.as_ref(), source, SourceOrigin::Repository));
        }
        let place = match self.mapped(path) {
            Some((_, physical, _)) => self.installed(path, &physical)?,
            None => Place::Source(path.into()),
        };
        Ok(match place {
            Place::Source(source) => (self.sources.as_ref(), source, SourceOrigin::Repository),
            Place::Installed(file) => (self.dependencies.as_ref(), file, SourceOrigin::Dependency),
        })
    }

    fn record(&self, path: &Path) {
        if path.extension().is_some_and(|extension| extension == "css")
            && let Ok(relative) = path.strip_prefix(&self.root)
        {
            self.usage.record(
                &self.aliases,
                &relative.to_string_lossy().replace('\\', "/"),
            );
        }
    }
}

impl SourceTree for SideTree {
    fn file_object(&self, path: &Path) -> Result<Option<String>> {
        self.read_identity(path)
    }
    fn observe_input(&self, path: &Path, baseline: &ReadBaseline) -> Result<()> {
        self.record_observations(path, &BTreeSet::from([baseline.clone()]))
    }
    fn observe_inputs(&self, path: &Path, baselines: &BTreeSet<ReadBaseline>) -> Result<()> {
        self.record_observations(path, baselines)
    }
    fn prefetch(&self, paths: &[PathBuf]) -> Result<()> {
        let mut sources = Vec::new();
        let mut dependencies = Vec::new();
        for path in paths {
            if let Some(source) = self.tracked(path)? {
                sources.push(source);
            } else if let Some((_, physical, _)) = self.mapped(path) {
                match self.installed(path, &physical)? {
                    Place::Source(source) => sources.push(source),
                    Place::Installed(file) => dependencies.push(file),
                }
            } else {
                sources.push(path.clone());
            }
        }
        if !sources.is_empty() {
            self.sources.prefetch(&sources)?;
        }
        if !dependencies.is_empty() {
            self.dependencies.prefetch(&dependencies)?;
        }
        Ok(())
    }
    fn hint_projections(&self, paths: &[PathBuf]) {
        self.hint_sources(paths);
    }
    fn open_stream(&self, path: &Path) -> Result<Box<dyn SourceStream>> {
        let (tree, physical, _) = self.selected(path)?;
        let source = tree
            .project(&physical)?
            .map_or(physical, |node| node.identity);
        tree.open_stream(&source)
    }
    fn digest_unretained(&self, path: &Path) -> Result<String> {
        let (tree, physical, _) = self.selected(path)?;
        let source = tree
            .project(&physical)?
            .map_or(physical, |node| node.identity);
        tree.digest_unretained(&source)
    }
    fn digest(&self, path: &Path) -> Result<String> {
        let (tree, physical, _) = self.selected(path)?;
        let hash = tree.digest(&physical)?;
        self.record(path);
        Ok(hash)
    }
    fn read_public(&self, path: &Path) -> Result<Vec<u8>> {
        let (tree, physical, _) = self.selected(path)?;
        let bytes = tree.read_public(&physical)?;
        self.record(path);
        Ok(bytes)
    }
    fn read_shared(&self, path: &Path) -> Result<Arc<[u8]>> {
        let (tree, physical, _) = self.selected(path)?;
        let bytes = tree.read_shared(&physical)?;
        self.record(path);
        Ok(bytes)
    }
    fn project(&self, path: &Path) -> Result<Option<Node>> {
        if let Some(file) = self.linked(path) {
            return self.linked_node(&file, path);
        }
        if let Some((_, mut node)) = self.source(path)?
            && !self.led(&node)
        {
            node.identity = path.into();
            return Ok(Some(node));
        }
        if path == self.root.join("node_modules/.mokly-roots")
            || path == self.root.join("node_modules") && self.dependency_roots.len() > 1
        {
            return Ok(Some(Node {
                identity: path.into(),
                lexical_kind: mokly_source_interface::tree::FileKind::Directory,
                kind: mokly_source_interface::tree::FileKind::Directory,
            }));
        }
        let Some((root, physical, relative)) = self.mapped(path) else {
            return self.repository_node(path);
        };
        let place = match self.installed(path, &physical) {
            Err(error) if error.is_vanished() => return Ok(None),
            place => place?,
        };
        let (node, file) = match &place {
            Place::Source(source) => (self.sources.project(source)?, self.installed_path(source)),
            Place::Installed(file) => {
                let node = self.dependencies.project(file)?;
                let file = node.as_ref().map(|node| node.identity.clone());
                (node, file)
            }
        };
        let Some(mut node) = node else {
            return Ok(None);
        };
        // A repository file keeps its own path.
        let Some(file) = file else {
            return Ok(Some(node));
        };
        let Some(root) = self.dependencies.project(&root)? else {
            return Ok(None);
        };
        if !file.starts_with(&root.identity)
            && !self
                .dependency_roots
                .iter()
                .any(|root| file.starts_with(root))
        {
            return Ok(None);
        }
        node.identity = self.root.join(relative);
        Ok(Some(node))
    }
    /// The target of a link of the sources. The other lookups here follow it themselves.
    fn link(&self, path: &Path) -> Result<Option<PathBuf>> {
        self.sources.link(path)
    }
    fn physical(&self, path: &Path) -> Result<Option<PathBuf>> {
        self.physical_file(path)
    }
    /// The folder in the source tree itself, because the sidecar finds a Storybook folder
    /// without the dependency roots.
    fn directory(&self, path: &Path) -> Result<Option<PathBuf>> {
        self.sources.directory(path)
    }
    fn children(&self, path: &Path) -> Result<Vec<Child>> {
        let (tree, physical, _) = self.selected(path)?;
        tree.children(&physical)
    }
    fn non_native_paths(&self, path: &Path) -> Result<Vec<String>> {
        let (tree, physical, _) = self.selected(path)?;
        tree.non_native_paths(&physical)
    }
    fn read(&self, path: &Path) -> Result<Vec<u8>> {
        let (tree, physical, _) = self.selected(path)?;
        let bytes = tree.read(&physical)?;
        self.record(path);
        Ok(bytes)
    }
}

pub(crate) fn reader(
    runtime: &Runtime,
    config: &ResolvedConfig,
    side: &SideInputs,
) -> Arc<SideTree> {
    Arc::new(SideTree {
        _base: runtime.base.clone(),
        usage: runtime.dependency_usage.clone(),
        aliases: side.dependency_aliases.clone(),
        sources: runtime.tree.clone(),
        dependencies: runtime.dependency_tree.clone(),
        root: config.repo_root.clone(),
        dependency_roots: dependency_roots(side),
        repository_roots: side.repository_roots.clone(),
        pinned: runtime.head_styles.is_some(),
    })
}

#[cfg(test)]
#[path = "_tests_/source_evidence_tests.rs"]
mod source_evidence_tests;
