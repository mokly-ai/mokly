//! Real Git and render-graph composition for comparison integration fixtures.

use std::fs;
use std::path::Path;
use std::process::Command;
use std::sync::Arc;

use unimock::Unimock;

use mokly_catalogue::config::{ConfigLoader, Loader};
use mokly_catalogue::config_types::ResolvedConfig;
use mokly_catalogue::discovery::Discoverer;
use mokly_catalogue::preparation::{Builder, CatalogueBuilder, PreparedCatalogue};
use mokly_catalogue::working_tree::WorkingTree;
use mokly_compare::comparison::Engine;
use mokly_compare::comparison_types::{Comparison, ComparisonRequest, ComparisonResult};
use mokly_compare::error::{Error, Result};
use mokly_compare::git_tree::GitTree;
use mokly_compare::move_types::MoveDetector;
use mokly_compare::moves::Detector;
use mokly_compare::sources::GitSources;
use mokly_css::compiler::Compiler;
use mokly_css::parsed_cache::{MemoryParsedCss, ParsedCssCache};
use mokly_css::resolver::SourceResolver;
use mokly_css::types::IdentityProcessor;
use mokly_git::command::Runner;
use mokly_git::control::{SystemClock, Token};
use mokly_git::disk::SystemDisk;
use mokly_git::identity::ObjectId;
use mokly_git::repository::{GitRepositories, Repositories};
use mokly_git::system::SystemRunner;
use mokly_git::tree::Limits;
use mokly_graph::cache::{MemoryCache, RenderCache};
use mokly_graph::cache_handle::RenderCacheHandle;
use mokly_graph::graph::Graph;
use mokly_graph::source_snapshot::SourceSnapshot;
use mokly_graph::types::{RenderGeneration, RenderGraph};
use mokly_graph::workers::{RenderWorkers, ThreadWorkers};
use mokly_html::composition::HtmlComposer;
use mokly_html::fragment::DeferredFragments;
use mokly_model::review::ReviewEntry;
use mokly_platform::processes::SystemProcessGroups;
use mokly_source_interface::tree::SourceTree;
use tempfile::TempDir;

pub struct Fixture {
    pub directory: TempDir,
    pub commit: ObjectId,
    cache: Arc<dyn RenderCache>,
    workers: Arc<dyn RenderWorkers>,
}

impl Fixture {
    pub fn new(files: &[(&str, &str)]) -> Self {
        Self::with_workers(files, 1)
    }

    pub fn with_workers(files: &[(&str, &str)], count: usize) -> Self {
        let directory = TempDir::new().unwrap();
        write(directory.path(), "mokly.config.json", "{}");
        for (path, text) in files {
            write(directory.path(), path, text);
        }
        git(directory.path(), &["init", "--initial-branch=fixture-base"]);
        // Git for Windows sets `core.autocrlf=true` for the whole system, and base
        // extraction applies checkout conversion. Pin identity conversion, so the
        // base reads the bytes of the working files on every host.
        git(directory.path(), &["config", "core.autocrlf", "false"]);
        git(directory.path(), &["add", "."]);
        git(
            directory.path(),
            &[
                "-c",
                "user.name=Fixture",
                "-c",
                "user.email=fixture@example.test",
                "commit",
                "-m",
                "fixture base",
            ],
        );
        let commit = ObjectId::parse(
            String::from_utf8(git(directory.path(), &["rev-parse", "HEAD"]))
                .unwrap()
                .trim(),
        )
        .unwrap();
        Self {
            directory,
            commit,
            cache: Arc::new(MemoryCache::new(4 * 1024 * 1024, 0)),
            workers: Arc::new(ThreadWorkers::new(count).unwrap()),
        }
    }

    pub fn edit(&self, path: &str, text: &str) {
        write(self.directory.path(), path, text);
    }
    pub fn remove(&self, path: &str) {
        fs::remove_file(self.directory.path().join(path)).unwrap();
    }
    pub fn relocate(&self, before: &str, after: &str) {
        let destination = self.directory.path().join(after);
        fs::create_dir_all(destination.parent().unwrap()).unwrap();
        fs::rename(self.directory.path().join(before), destination).unwrap();
    }

    pub fn base_tree(&self, runner: Arc<dyn Runner>, source_bytes: usize) -> Arc<dyn SourceTree> {
        let repositories: &dyn Repositories = &GitRepositories {
            runner,
            disk: Arc::new(SystemDisk),
        };
        let repository = repositories.open(self.directory.path()).unwrap();
        Arc::new(GitTree::new(
            self.directory.path().into(),
            Arc::new(GitSources::new(
                repository,
                self.commit.clone(),
                Limits::default(),
            )),
            source_bytes,
        ))
    }

    pub fn compare(&self) -> Result<ComparisonResult> {
        self.compare_with(
            Arc::new(Detector),
            Arc::new(MemoryParsedCss::new(1024 * 1024)),
        )
    }

    pub fn compare_with(
        &self,
        moves: Arc<dyn MoveDetector>,
        css: Arc<dyn ParsedCssCache>,
    ) -> Result<ComparisonResult> {
        self.compare_io(moves, css, runner(), 48 * 1024 * 1024)
    }

    pub fn compare_io(
        &self,
        moves: Arc<dyn MoveDetector>,
        css: Arc<dyn ParsedCssCache>,
        runner: Arc<dyn Runner>,
        source_bytes: usize,
    ) -> Result<ComparisonResult> {
        let base_tree = self.base_tree(runner, source_bytes);
        let before = prepare(
            self.directory.path(),
            base_tree,
            self.cache.clone(),
            self.workers.clone(),
        )?;
        let after = prepare(
            self.directory.path(),
            Arc::new(WorkingTree),
            self.cache.clone(),
            self.workers.clone(),
        )?;
        let engine: &dyn Comparison = &Engine { moves, css };
        let before = engine.capture_base(before)?;
        engine.compare_prepared(
            &ComparisonRequest {
                base_ref: "fixture-base".into(),
                base_commit: self.commit.to_string(),
                catalogue_identity: "a".repeat(64),
            },
            before,
            after,
        )
    }
}

pub fn prepare(
    root: &Path,
    tree: Arc<dyn SourceTree>,
    cache: Arc<dyn RenderCache>,
    workers: Arc<dyn RenderWorkers>,
) -> Result<Arc<dyn RenderGeneration>> {
    let (graph, config, catalogue) = prepared_graph(root, tree, cache, workers)?;
    graph
        .prepare(config, catalogue, None)
        .map_err(|source| Error::Graph { source })
}

pub fn prepared_graph(
    root: &Path,
    tree: Arc<dyn SourceTree>,
    cache: Arc<dyn RenderCache>,
    workers: Arc<dyn RenderWorkers>,
) -> Result<(Graph, ResolvedConfig, PreparedCatalogue)> {
    let tree: Arc<dyn SourceTree> = Arc::new(SourceSnapshot::new(tree));
    let config = Loader { tree: tree.clone() }
        .load(root, None)
        .map_err(|source| Error::Catalogue { source })?;
    let catalogue = Builder {
        tree: tree.clone(),
        discovery: Arc::new(Discoverer { tree: tree.clone() }),
        definitions: Arc::new(Unimock::new(())),
    }
    .prepare(&config, None)
    .map_err(|source| Error::Catalogue { source })?;
    let graph = Graph {
        inputs: Default::default(),
        tree: tree.clone(),
        composer: Arc::new(HtmlComposer {
            fragments: Arc::new(DeferredFragments),
        }),
        stylesheets: Arc::new(Compiler {
            tree: tree.clone(),
            repo_root: config.repo_root.clone(),
            resolution: Default::default(),
            resolver: Arc::new(SourceResolver {
                tree,
                repo_root: config.repo_root.clone(),
                settings: Default::default(),
            }),
            processor: Arc::new(IdentityProcessor),
        }),
        cache: RenderCacheHandle::new(cache),
        workers,
        version: "fixture".into(),
    };
    Ok((graph, config, catalogue))
}

pub fn entry<'a>(result: &'a ComparisonResult, path: &str) -> &'a ReviewEntry {
    result
        .review
        .entries
        .iter()
        .chain(
            result
                .review
                .entries
                .iter()
                .flat_map(|entry| entry.variants.iter().flatten()),
        )
        .find(|entry| entry.path == path)
        .unwrap_or_else(|| panic!("missing {path}"))
}

fn write(root: &Path, path: &str, text: &str) {
    let path = root.join(path);
    fs::create_dir_all(path.parent().unwrap()).unwrap();
    fs::write(path, text).unwrap();
}

fn git(root: &Path, args: &[&str]) -> Vec<u8> {
    let output = Command::new("git")
        .current_dir(root)
        .args(args)
        .env("GIT_CONFIG_NOSYSTEM", "1")
        .env(
            "GIT_CONFIG_GLOBAL",
            if cfg!(windows) { "NUL" } else { "/dev/null" },
        )
        .output()
        .unwrap();
    assert!(
        output.status.success(),
        "{args:?}: {}",
        String::from_utf8_lossy(&output.stderr)
    );
    output.stdout
}

pub fn runner() -> Arc<dyn Runner> {
    Arc::new(SystemRunner {
        groups: Arc::new(SystemProcessGroups),
        clock: Arc::new(SystemClock::default()),
        cancellation: Arc::new(Token::default()),
    })
}
