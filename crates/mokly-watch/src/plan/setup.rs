//! Initialize source roots, exact configuration inputs, and watch rules.

use std::collections::{BTreeMap, BTreeSet, HashMap, HashSet};
use std::path::{Path, PathBuf};
use std::time::Duration;

use mokly_catalogue::config_types::ResolvedConfig;
use mokly_catalogue::globs::{self, GlobSyntax};
use mokly_css::dependencies::DirectoryDependency;

use crate::error::Result;
use crate::event::Action;
use crate::pattern;

use super::{Plan, links, strengthen};

impl Plan {
    /// Compile one plan before modules run, then extend it with their inventories.
    pub fn new(
        config: &ResolvedConfig,
        sources: &[String],
        directories: &[DirectoryDependency],
        resources: &BTreeSet<String>,
    ) -> Result<Self> {
        let mut plan = Self {
            repository: config.repo_root.clone(),
            debounce: Duration::try_from_secs_f64(
                config
                    .input
                    .watch
                    .as_ref()
                    .and_then(|watch| watch.debounce_ms)
                    .unwrap_or(75.0)
                    .max(0.0)
                    / 1000.0,
            )
            .unwrap_or(Duration::from_secs(86_400))
            .min(Duration::from_secs(86_400)),
            blocked: BTreeSet::new(),
            exact: HashMap::new(),
            ancestors: HashMap::new(),
            root_index: HashSet::new(),
            resolution_directories: BTreeMap::new(),
            template_folders: BTreeMap::new(),
            template_ways: BTreeMap::new(),
            way_places: BTreeSet::new(),
            waypoints: HashSet::new(),
            movable: HashMap::new(),
            links: BTreeMap::new(),
            linked_roots: BTreeSet::new(),
            linked_moves: HashMap::new(),
            open_roots: BTreeSet::new(),
            roots: BTreeSet::new(),
            dependency_roots: BTreeMap::new(),
            source_roots: Vec::new(),
            directories: Vec::new(),
            rules: Vec::new(),
            output: config.repo_root.join("mokly-static"),
        };
        for root in &config.roots {
            if root.pending_storybook() {
                continue;
            }
            let globs = globs::for_root(root)?;
            for path in [&root.directory, &root.identity] {
                plan.root(path, Action::Rebuild);
                plan.source_roots
                    .push((path.clone(), globs.clone(), root.from_storybook_main()));
            }
        }
        for path in config
            .authored_inputs
            .iter()
            .cloned()
            .chain(sources.iter().map(|path| config.repo_root.join(path)))
        {
            plan.required(path, Action::Rebuild);
        }
        plan.required(config.file.clone(), Action::Config);
        for path in config.storybook_inputs().keys() {
            plan.required(config.repo_root.join(path), Action::Config);
        }
        for directory in directories {
            plan.directory(directory)?;
        }
        for root in &plan.roots {
            index(&mut plan.root_index, &mut plan.waypoints, root);
        }
        for rule in config
            .input
            .watch
            .as_ref()
            .and_then(|watch| watch.rules.as_ref())
            .into_iter()
            .flatten()
        {
            for (path, action) in links::paths(rule) {
                let root = pattern::rule_root(&config.repo_root, path);
                if !plan.denied(&root, true) {
                    plan.root(&root, action);
                }
            }
            plan.rules.push((
                rule.action,
                pattern::compile(&rule.paths, GlobSyntax::Posix)?,
            ));
        }
        plan.resources(resources);
        Ok(plan)
    }

    /// The folder of each source root, as written and behind its links.
    pub fn source_folders(&self) -> BTreeSet<PathBuf> {
        let folders = self.source_roots.iter();
        folders.map(|(folder, ..)| folder.clone()).collect()
    }

    /// Watch the files of a reported PostCSS directory that match its pattern.
    pub fn directory(&mut self, directory: &DirectoryDependency) -> Result<()> {
        let glob = std::slice::from_ref(&directory.glob);
        let globs = pattern::compile(glob, GlobSyntax::Postcss)?;
        let path = self.repository.join(&directory.path);
        self.open_root(&path);
        self.directories.push((path, globs));
        Ok(())
    }

    /// Watch a PostCSS directory, also one that an outer root leaves out.
    pub(super) fn open_root(&mut self, path: &Path) {
        self.root(path, Action::Rebuild);
        index(&mut self.root_index, &mut self.waypoints, path);
        self.open_roots.insert(path.to_owned());
    }

    pub(super) fn root(&mut self, path: &Path, action: Action) {
        self.roots.insert(path.to_owned());
        strengthen(&mut self.movable, path.ancestors(), action);
    }
}

/// Let the denied names count from `root`, and keep the way to it.
fn index(roots: &mut HashSet<PathBuf>, waypoints: &mut HashSet<PathBuf>, root: &Path) {
    roots.insert(root.to_owned());
    waypoints.extend(root.ancestors().map(Path::to_owned));
}
