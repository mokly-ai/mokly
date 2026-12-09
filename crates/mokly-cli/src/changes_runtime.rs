//! Comparison uses the command's shared sidecar pool, cache, and cancellation graph.

use std::path::Path;
use std::sync::Arc;

use mokly_catalogue::config_types::ResolvedConfig;
use mokly_catalogue::diagnostic::Warning;
use mokly_cli::build::BuildError;
use mokly_cli::build_base_reports::BaseReports;
use mokly_cli::build_early::EarlyBase;
use mokly_cli::cancellation::Cancellation;
use mokly_cli::fixed;
use mokly_cli::grammar::Build;
use mokly_cli::output::{Mode, Style};
use mokly_cli::redaction::{Message, Redactor, SafeText};
use mokly_cli::render_counts::CountedComparison;
use mokly_cli::static_build::{Phase, Phases};
use mokly_compare::base_render::{
    BuildBase, Changes, ChangesService, GitSourceFactory, LateHead, WorkingBase, selected_base,
};
use mokly_compare::base_selection::{BaseLookup, GitBaseLookup, PinnedBase};
use mokly_compare::cache_types::Reporter;
use mokly_compare::comparison::Engine;
use mokly_compare::comparison_steps::{Step, Steps};
use mokly_compare::comparison_types::{Comparison, ComparisonResult};
use mokly_compare::error::Result;
use mokly_compare::extraction_snapshots::ProcessSnapshots;
use mokly_compare::locations::OnceReporter;
use mokly_compare::moves::Detector;
use mokly_css::parsed_cache::MemoryParsedCss;
use mokly_git::control::{self, SystemClock, Token};
use mokly_git::disk::SystemDisk;
use mokly_git::repository::{GitRepositories, Repositories};
use mokly_git::system::SystemRunner;
use mokly_git::tree::Limits;
use mokly_graph::types::RenderGeneration;
use mokly_platform::processes::SystemProcessGroups;
use mokly_static::fingerprint::InputTree;

use crate::base_dependencies::NativeDependencies;
use crate::changes_base::NativeBase;
use crate::changes_static::StaticBase;
use crate::render_runtime::Services;

pub(super) fn service(
    services: &Services,
    inputs: Arc<dyn InputTree>,
    cancellation: Arc<dyn Cancellation>,
    pinned: Option<Arc<PinnedBase>>,
    phases: Arc<dyn Phases>,
    install_scripts: Option<bool>,
    reports: Arc<BaseReports>,
) -> Arc<PhasedChanges> {
    let cancellation = reports.cancellation(cancellation);
    let phases = reports.phases(phases);
    let token: Arc<dyn control::Cancellation> = Arc::new(GitCancellation {
        command: cancellation.clone(),
        token: Token::default(),
    });
    let engine: Arc<dyn Comparison> = Arc::new(Engine {
        moves: Arc::new(Detector),
        css: Arc::new(MemoryParsedCss::new(64 * 1024 * 1024)),
    });
    let comparison = match &services.counts {
        Some(counts) => Arc::new(CountedComparison {
            inner: engine,
            counts: counts.clone(),
        }),
        None => engine,
    };
    let changes = Changes {
        lookup: Arc::new(GitBaseLookup {
            repositories: repositories(token.clone()),
        }),
        pinned,
        sources: Arc::new(GitSourceFactory {
            limits: Limits::default(),
            batch_bytes: 48 * 1024 * 1024,
            snapshots: Arc::new(ProcessSnapshots::default()),
        }),
        provider: Arc::new(NativeBase {
            validation: None,
            admission: Arc::new(StaticBase { inputs }),
            runtime: services.runtime.clone(),
            cancellation,
            freshness: None,
            dependencies: Arc::new(NativeDependencies {
                routing: None,
                cancellation: token,
                reporter: reports.reporter(services.reporter.clone()),
            }),
        }),
        comparison,
        steps: Arc::new(PhaseSteps(phases.clone())),
    };
    Arc::new(PhasedChanges {
        changes,
        phases,
        install_scripts,
        reports,
    })
}

pub(super) fn pin(
    config: &ResolvedConfig,
    options: &Build,
    cancellation: Arc<dyn Cancellation>,
) -> std::result::Result<Option<Arc<PinnedBase>>, BuildError> {
    if options.no_changes {
        return Ok(None);
    }
    let base = selected_base(config, options.common.base.as_deref()).to_owned();
    let token: Arc<dyn control::Cancellation> = Arc::new(GitCancellation {
        command: cancellation,
        token: Token::default(),
    });
    let lookup: &dyn BaseLookup = &GitBaseLookup {
        repositories: repositories(token),
    };
    match lookup.pin(&config.repo_root, &base) {
        Ok(pinned) => Ok(Some(pinned)),
        Err(mokly_compare::error::Error::Git { source }) => Err(BuildError::Git { base, source }),
        Err(source) => Err(BuildError::Comparison {
            base_ref: base,
            source: Box::new(source),
            warnings: Vec::new(),
        }),
    }
}

fn repositories(token: Arc<dyn control::Cancellation>) -> Arc<dyn Repositories> {
    Arc::new(GitRepositories {
        runner: Arc::new(SystemRunner {
            clock: Arc::new(SystemClock::default()),
            cancellation: token,
            groups: Arc::new(SystemProcessGroups),
        }),
        disk: Arc::new(SystemDisk),
    })
}

pub(super) struct PhasedChanges {
    changes: Changes,
    phases: Arc<dyn Phases>,
    install_scripts: Option<bool>,
    reports: Arc<BaseReports>,
}

impl EarlyBase for PhasedChanges {
    fn reports(&self) -> &BaseReports {
        &self.reports
    }

    fn prepare(
        &self,
        config: &ResolvedConfig,
        base: Option<&str>,
        head: &dyn LateHead,
        warnings: &mut Vec<Warning>,
    ) -> Result<BuildBase> {
        self.phases
            .start(Phase::Comparing(selected_base(config, base).into()));
        self.changes
            .prepare_for_build_late(config, base, self.install_scripts, head, warnings)
    }
}

impl ChangesService for PhasedChanges {
    fn prepare_build(
        &self,
        mut working: WorkingBase<'_>,
        warnings: &mut Vec<Warning>,
    ) -> Result<BuildBase> {
        self.phases.start(Phase::Comparing(
            selected_base(working.config, working.base).into(),
        ));
        working.install_scripts = self.install_scripts;
        self.changes.prepare_build(working, warnings)
    }

    fn capture_head(&self, head: Arc<dyn RenderGeneration>) -> Result<Arc<dyn RenderGeneration>> {
        self.changes.capture_head(head)
    }

    fn classify(
        &self,
        config: &ResolvedConfig,
        base: Option<&str>,
        head: Arc<dyn RenderGeneration>,
        _: Option<bool>,
        warnings: &mut Vec<Warning>,
    ) -> Result<ComparisonResult> {
        self.phases
            .start(Phase::Comparing(selected_base(config, base).into()));
        self.changes
            .classify(config, base, head, self.install_scripts, warnings)
    }
}

/// One-shot comparison steps relabel the running phase.
struct PhaseSteps(Arc<dyn Phases>);
impl Steps for PhaseSteps {
    fn step(&self, step: Step) {
        self.0.step(step);
    }
}

struct GitCancellation {
    command: Arc<dyn Cancellation>,
    token: Token,
}
impl control::Cancellation for GitCancellation {
    fn cancelled(&self) -> bool {
        if self.command.requested() {
            self.token.cancel();
        }
        self.token.cancelled()
    }
}

struct CacheReporter {
    phases: Arc<dyn Phases>,
    style: Style,
    redactor: Arc<Redactor>,
}

/// Share one announcement across JavaScript bundles and the base caches.
pub(super) fn reporter(
    phases: Arc<dyn Phases>,
    style: Style,
    redactor: Arc<Redactor>,
) -> Arc<dyn Reporter> {
    Arc::new(OnceReporter {
        announced: false.into(),
        reporter: Arc::new(CacheReporter {
            phases,
            style,
            redactor,
        }),
    })
}
impl Reporter for CacheReporter {
    fn opened(&self, directory: &Path) {
        self.phases
            .note(&cache_line(directory, &self.style, &self.redactor));
    }
}

/// Format the first comparison cache path identically for Serve and one-shot
/// commands. The words are fixed, and the directory is input without its
/// trailing line feeds, as the line always showed it.
pub(super) fn cache_line(directory: &Path, style: &Style, redactor: &Redactor) -> SafeText {
    let shown = directory.display().to_string();
    let shown = shown.trim_end_matches('\n');
    if style.mode == Mode::Plain {
        let line = Message::new()
            .fixed(fixed!("Mokly cache: "))
            .input(shown)
            .fixed(fixed!("\n"));
        return redactor.redact(&line);
    }
    let line = Message::new().fixed(fixed!("  cache ")).input(shown);
    let line = redactor.redact(&line).bounded(style.columns);
    if style.color {
        let mut dimmed = SafeText::from(fixed!("\x1b[2m"));
        dimmed.push(&line);
        dimmed.push_fixed(fixed!("\x1b[0m\n"));
        dimmed
    } else {
        line + &SafeText::from(fixed!("\n"))
    }
}

#[cfg(test)]
#[path = "_tests_/changes_cancellation_tests.rs"]
mod changes_cancellation_tests;

#[cfg(test)]
#[path = "_tests_/cache_reporter_tests.rs"]
mod cache_reporter_tests;
